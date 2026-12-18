import type { Problem } from '../content/types';
import type { AnswerRecord, Draft, Mode, Progress } from '../storage/progress';
import { latestReasoningReview } from '../storage/progress';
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
  return assessedStages(p, mode).every(s => !!d.values[s.id]?.trim() && !!d.units?.[s.id]);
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
