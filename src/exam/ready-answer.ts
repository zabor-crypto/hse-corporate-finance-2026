import type { Problem } from '../content/types';
import type { AnswerRecord, Draft, ExamSession, Mode, Progress } from '../storage/progress';
import { latestReasoningReview } from '../storage/progress';
import { parseNumeric } from '../engine/grading';
import { assessedStages, gradeAttempt } from '../engine/grading/attempt';
export type ReadyProblem = Problem & {answerFormat?: 'free-text'};
export const FREE_TEXT_PROTOCOL = 'ready-free-text-v1';
export function isFreeTextProblem(p: Problem): boolean {
  return (p as ReadyProblem).answerFormat === 'free-text';
}
export function readyAnswerComplete(p: Problem, d: Draft | undefined, mode: Mode = 'exam'): boolean {
  if (!d) return false;
  if (isFreeTextProblem(p)) return !!d.values.reasoning?.trim();
  if (p.options) return d.selected.length > 0;
  return assessedStages(p, mode).every(s => parseNumeric(d.values[s.id] ?? '') !== null && !!d.units?.[s.id]);
}

/** A workpad note or a unit on its own is still an unanswered question. */
export function hasReadyResponse(p: Problem, d: Draft | undefined, mode: Mode = "exam"): boolean {
  if (!d) return false;
  if (isFreeTextProblem(p)) return !!d.values.reasoning?.trim();
  if (p.options) return d.selected.length > 0;
  return assessedStages(p, mode).some(stage => !!d.values[stage.id]?.trim());
}
/** No text matching or semantic grading. score=0 is a schema1 carrier, never an objective mark. */
export function gradeReadyAnswer(p: Problem, d: Draft, mode: Mode, context?: AnswerRecord['assessmentContext']): AnswerRecord {
  if (!isFreeTextProblem(p)) return gradeAttempt(p, d, mode, context);
  if (p.type !== 'steps' || p.stages.length || !p.reasoning || p.reasoning.rubric.length < 2 || p.reasoning.rubric.length > 4)
    throw Error('Свободный ответ требует отдельной рубрики из 2–4 критериев без числовых полей.');
  return {id:crypto.randomUUID(),problemId:p.id,version:p.version,mode,timestamp:new Date().toISOString(),
    stageResults:[],userResponse:structuredClone(d),score:0,errorCodes:[],verificationStatus:p.reviewStatus,
    problemSnapshot:structuredClone(p),gradingProtocol:FREE_TEXT_PROTOCOL,unitsStatus:'NOT_APPLICABLE',
    reasoningStatus:d.values.reasoning?.trim()?'SUBMITTED_NOT_REVIEWED':'NOT_SUBMITTED',
    ...(context?{assessmentContext:context}:{})};
}
export function isFreeTextRecord(r: AnswerRecord): boolean {
  return (r.problemSnapshot as ReadyProblem)?.answerFormat === 'free-text';
}
export function readyObjectiveSummary(records: AnswerRecord[]) {
  const objective = records.filter(r => !isFreeTextRecord(r));
  const free = records.filter(isFreeTextRecord);
  return {score:objective.length ? objective.reduce((n,r)=>n+(r.objectiveScore??r.score),0)/objective.length : null,
    objectiveCount:objective.length,freeCount:free.length,
    submittedFreeCount:free.filter(r=>!!r.userResponse.values.reasoning?.trim()).length};
}

export function examSessionRecords(session: ExamSession, answers: readonly AnswerRecord[]) {
  const byId = new Map(answers.map(record => [record.id, record]));
  return session.problemIds.flatMap(problemId => {
    const record = byId.get(`${session.id}:${problemId}`);
    return record?.mode === "exam" && record.problemId === problemId &&
      record.version === session.versions[problemId] ? [record] : [];
  });
}

export function firstExamMistake(records: readonly AnswerRecord[]) {
  for (const record of records) {
    if (isFreeTextRecord(record)) continue;
    const stage = record.stageResults.find(item => !item.correct &&
      (item.id === "selection" ? record.userResponse.selected.length > 0 :
        !!record.userResponse.values[item.id]?.trim() && !!record.userResponse.units?.[item.id]));
    if (stage) return { record, stage };
  }
  return null;
}

export function courseCheckSummary(session: ExamSession, bank: readonly Problem[], answers: readonly AnswerRecord[]) {
  const records = new Map(examSessionRecords(session, answers).map(record => [record.problemId, record]));
  const current = new Map(bank.filter(p => p.version === session.versions[p.id]).map(p => [p.id, p]));
  const writtenIds = session.writtenProblemIds === undefined ? null : new Set(session.writtenProblemIds);
  let objectiveCount = 0;
  let objectiveEarned = 0;
  let submittedObjective = 0;
  let writtenCount = 0;
  let submittedWritten = 0;
  let filled = 0;
  let partial = 0;
  let unknown = 0;
  for (const id of session.problemIds) {
    const record = records.get(id);
    const saved = record?.problemSnapshot as Problem | undefined;
    const problem = current.get(id) ?? (saved?.id === id && saved.version === session.versions[id] &&
      Array.isArray(saved.stages) ? saved : undefined);
    const written = writtenIds?.has(id) ?? (problem ? isFreeTextProblem(problem) : undefined);
    if (written === undefined) unknown++;
    else if (written) writtenCount++;
    else objectiveCount++;
    if (!record || !problem || !hasReadyResponse(problem, record.userResponse)) continue;
    if (readyAnswerComplete(problem, record.userResponse)) filled++;
    else partial++;
    if (written) submittedWritten++;
    else {
      submittedObjective++;
      objectiveEarned += record.objectiveScore ?? record.score;
    }
  }
  const total = session.problemIds.length;
  return {
    total, filled, partial, skipped: total - filled - partial,
    objectiveCount: unknown ? null : objectiveCount,
    writtenCount: unknown ? null : writtenCount,
    objectiveEarned, submittedObjective, submittedWritten,
    score: !unknown && objectiveCount ? objectiveEarned / objectiveCount : null,
  };
}
export function freeReviewIndices(r: AnswerRecord, data: Progress): number[] {
  const count=(r.problemSnapshot as Problem).reasoning?.rubric.length??0;
  const review=latestReasoningReview(data,r.id);
  return [...new Set(review?.checkedIndices??[])].filter(i=>Number.isInteger(i)&&i>=0&&i<count).sort((a,b)=>a-b);
}
export function toggleFreeReview(data: Progress, r: AnswerRecord, index: number): Progress {
  const count=(r.problemSnapshot as Problem).reasoning?.rubric.length??0;
  if (!isFreeTextRecord(r)||!Number.isInteger(index)||index<0||index>=count) return data;
  const old=freeReviewIndices(r,data),checkedIndices=old.includes(index)?old.filter(i=>i!==index):[...old,index].sort((a,b)=>a-b);
  return {...data,reasoningReviews:[...(data.reasoningReviews??[]),{answerId:r.id,timestamp:new Date().toISOString(),checkedIndices}]};
}
