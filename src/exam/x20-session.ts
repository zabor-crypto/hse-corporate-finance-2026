import type { Problem } from "../content/types";
import type { AnswerRecord, Draft, ExamSession, Progress } from "../storage/progress";
import { blankProgress, validProgress } from "../storage/progress";
import { attemptContext } from "../engine/grading/attempt";
import { examSessionRecords, gradeReadyAnswer, hasReadyResponse, isFreeTextRecord, readyAnswerComplete } from "./ready-answer";
import { x20Paper, x20Snapshot } from "./x20-bank";

export type X20Paper = NonNullable<ReturnType<typeof x20Paper>>;
export const x20DraftKey = (session: ExamSession, id: string) => `exam:${session.id}:${id}@${session.versions[id]}`;

function archivedSession(archive: unknown): ExamSession | null {
  if (!archive || typeof archive !== "object") return null;
  const object = archive as {kind?: unknown; session?: unknown; snapshot?: {exam?: unknown}};
  const value = object.kind === "exam-session" ? object.session : object.kind === "import" ? object.snapshot?.exam : undefined;
  if (!value) return null;
  const candidate = { ...blankProgress(), exam: value };
  return validProgress(candidate) ? candidate.exam : null;
}

function archivedCandidates(data: Progress, paperId: string) {
  const preferred = new Map<string, { session: ExamSession; index: number; rank: number }>();
  for (let index = data.archives.length - 1; index >= 0; index--) {
    const archive = data.archives[index];
    const session = archivedSession(archive);
    if (!session || session.paper?.blueprint.id !== paperId) continue;
    const explicit = (archive as {kind?: unknown}).kind === "exam-session";
    const submitted = !!session.finishedAt && examSessionRecords(session, data.answers).length === session.problemIds.length;
    const rank = (submitted ? 2 : 0) + (explicit ? 1 : 0);
    const current = preferred.get(session.id);
    if (!current || rank > current.rank) preferred.set(session.id, { session, index, rank });
  }
  return preferred;
}

/** Imported active exams are also retained inside the established import archive. */
export function x20Sessions(data: Progress, paperId: string): ExamSession[] {
  const active = data.exam?.paper?.blueprint.id === paperId ? data.exam : null;
  const candidates = archivedCandidates(data, paperId);
  const archived = [...candidates.values()].map(entry => entry.session)
    .filter(session => session.id !== active?.id)
    .sort((a,b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  const completion = active && candidates.get(active.id);
  // Import merges immutable submitted records but can leave the old, unfinished
  // active session in place. Recover only a matching, completely evidenced result.
  const recovered = active && !active.finishedAt && completion && completion.rank >= 2 ? completion.session : active;
  return recovered ? [recovered, ...archived] : archived;
}

function archiveCurrent(data: Progress, archives = data.archives) {
  if (!data.exam) return archives;
  return [...archives, { kind: "exam-session", session: structuredClone(data.exam) }];
}

export function restoreX20Session(data: Progress, paperId: string, id: string): Progress {
  const candidate = archivedCandidates(data, paperId).get(id);
  if (data.exam?.id === id &&
      (data.exam.finishedAt || !candidate || candidate.rank < 2)) return data;
  if (!candidate) return data;
  const { session, index } = candidate;
  const archive = data.archives[index] as {kind?: unknown};
  // Import archives retain an audit snapshot, while a switched session is removed
  // from its previous slot when made active (same convention as Exam).
  const archives = archive.kind === "exam-session" ? data.archives.filter((_, n) => n !== index) : data.archives;
  return { ...data, exam: session, archives: archiveCurrent(data, archives) };
}

export function startX20Session(data: Progress, paper: X20Paper, id: string, startedAt: string): Progress {
  const snapshot = x20Snapshot(paper, Number(paper.id.slice(-2)), startedAt);
  return {
    ...data,
    archives: archiveCurrent(data),
    exam: {
      id, startedAt, paper: snapshot, problemIds: [...snapshot.problemIds],
      versions: { ...snapshot.versions }, questionIndex: 0,
      seenProblemIds: [...new Set([
        ...Object.keys(data.exposures ?? {}),
        ...data.answers.map(a => `${a.problemId}@${a.version}`),
      ])].filter(key => snapshot.problemIds.some(problemId => key.startsWith(`${problemId}@`))),
    },
  };
}

export function compatibleX20Session(session: ExamSession, paper: X20Paper) {
  return session.problemIds.length === paper.problems.length &&
    session.problemIds.every((id, i) => id === paper.problems[i].id &&
      session.versions[id] === paper.problems[i].version);
}

export function x20DraftFor(session: ExamSession, data: Progress, id: string): Draft | undefined {
  return data.drafts[x20DraftKey(session, id)];
}

export function x20ProgressCounts(session: ExamSession, paper: X20Paper, data: Progress) {
  const records = new Map(examSessionRecords(session, data.answers).map(record => [record.problemId, record]));
  let filled = 0, partial = 0;
  for (const id of session.problemIds) {
    const record = records.get(id);
    const current = paper.problems.find(problem => problem.id === id && session.versions[id] === problem.version);
    const p = record ? record.problemSnapshot as Problem : current;
    const draft = session.finishedAt ? record?.userResponse : x20DraftFor(session, data, id);
    if (p && readyAnswerComplete(p, draft)) filled++;
    else if ((p && hasReadyResponse(p, draft)) || (!p && draft && (draft.selected.length || Object.values(draft.values).some(v => v.trim())))) partial++;
  }
  return { filled, partial, skipped: session.problemIds.length - filled - partial };
}

/** Retain records for all 20 fixed questions, including blanks; never change the denominator. */
export function submitX20Session(data: Progress, paper: X20Paper, id: string, timestamp: string): Progress {
  const session = data.exam;
  if (!session || session.id !== id || session.finishedAt || !compatibleX20Session(session, paper)) return data;
  const results = paper.problems.map(p => {
    const draft = x20DraftFor(session, data, p.id) ?? { values: {}, selected: [] };
    const context = attemptContext(p, draft, "exam", data, session.seenProblemIds?.includes(`${p.id}@${p.version}`) ?? true);
    return { ...gradeReadyAnswer(p, draft, "exam", context), id: `${id}:${p.id}`, timestamp };
  });
  const known = new Set(data.answers.map(record => record.id));
  if (results.some(record => known.has(record.id))) return data;
  const firstMistake = results.findIndex(r => !isFreeTextRecord(r) && r.score < 1);
  return { ...data, answers: [...data.answers, ...results],
    exam: { ...session, finishedAt: timestamp, questionIndex: firstMistake === -1 ? 0 : firstMistake } };
}

export function x20Objective(records: readonly AnswerRecord[]) {
  return records.reduce((score, record) => {
    if (isFreeTextRecord(record)) {
      if (record.userResponse.values.reasoning?.trim()) score.written++;
      return score;
    }
    const mark = record.objectiveScore ?? record.score;
    if ((record.problemSnapshot as Problem).options) score.choice += mark;
    else score.numeric += mark;
    return score;
  }, { choice: 0, numeric: 0, written: 0 });
}
