export type Mode = "study" | "practice" | "exam";
export interface Draft {
  values: Record<string, string>;
  selected: string[];
  units?: Record<string, string>;
  workpad?: string;
  assistanceUsed?: boolean;
}
export interface AnswerRecord {
  id: string;
  problemId: string;
  version: string;
  mode: Mode;
  timestamp: string;
  stageResults: {
    id: string;
    correct: boolean;
    score: number;
    errorCode: string | null;
  }[];
  userResponse: Draft;
  score: number;
  errorCodes: string[];
  verificationStatus: string;
  problemSnapshot: unknown;
  objectiveScore?: number;
  reasoningStatus?:
    | "NOT_REQUESTED"
    | "NOT_SUBMITTED"
    | "SUBMITTED_NOT_REVIEWED"
    | "SELF_REVIEWED";
  gradingProtocol?: string;
  assessedStageIds?: string[];
  unitsStatus?: "ASSESSED" | "NOT_APPLICABLE" | "LEGACY_NOT_ASSESSED";
  assessmentContext?: {
    form: "guided" | "independent";
    familyId?: string;
    seed?: number;
    benchmark?: boolean;
    seenBefore: boolean;
    firstIndependentAttempt: boolean;
    assistanceUsed: boolean;
  };
}
import { x20RouteFromBlueprint } from "../exam/x20-route";
import type { PaperSnapshot } from "../curriculum/types";
import { validPaperSnapshot } from "../curriculum/assembly";
export interface ExamSession {
  id: string;
  problemIds: string[];
  versions: Record<string, string>;
  startedAt: string;
  finishedAt?: string;
  seenProblemIds?: string[];
  choiceOrder?: Record<string, string[]>;
  courseCheck?: true;
  writtenProblemIds?: string[];
  questionIndex?: number;
  paper?: PaperSnapshot;
}
export interface Progress {
  schemaVersion: 1;
  lessons: Record<string, string>;
  drafts: Record<string, Draft>;
  answers: AnswerRecord[];
  exam: ExamSession | null;
  archives: unknown[];
  exposures?: Record<
    string,
    { firstSeenAt: string; assistanceUsed: boolean; modes: Mode[] }
  >;
  reasoningReviews?: {
    answerId: string;
    timestamp: string;
    checkedIndices: number[];
  }[];
  learningPath?: { scenario: "course" | "diagnostic"; route: string; step?: string; scroll?: number };
  returnContext?: { route: string; problemId: string; targetRoute?: string; scrollY?: number; fieldId?: string } | null;
  errorReviews?: {
    answerId: string;
    stageId: string;
    category:
      "concept" | "sign" | "unit" | "timing" | "formula" | "interpretation";
    note: string;
    timestamp: string;
  }[];
}
export function validReturnContext(value: unknown): value is NonNullable<Progress["returnContext"]> {
  return object(value) && typeof value.route === "string" && typeof value.problemId === "string" &&
    (value.fieldId === undefined || typeof value.fieldId === "string") &&
    (value.scrollY === undefined || (typeof value.scrollY === "number" && Number.isFinite(value.scrollY) && value.scrollY >= 0));
}
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
export const STORAGE_KEY = "cflos.progress.v1";
export const blankProgress = (): Progress => ({
  schemaVersion: 1,
  lessons: {},
  drafts: {},
  answers: [],
  exam: null,
  archives: [],
});
const object = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === "object" && !Array.isArray(x);
const strings = (x: unknown): x is string[] =>
  Array.isArray(x) && x.every((v) => typeof v === "string");
const dict = (x: unknown): x is Record<string, string> =>
  object(x) && Object.values(x).every((v) => typeof v === "string");
const validDate = (x: unknown) =>
  typeof x === "string" && Number.isFinite(Date.parse(x));
const finiteScore = (x: unknown) =>
  typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 1;
export function validDraft(x: unknown): x is Draft {
  return (
    object(x) &&
    dict(x.values) &&
    (x.units === undefined || dict(x.units)) &&
    (x.workpad === undefined || typeof x.workpad === "string") &&
    (x.assistanceUsed === undefined || typeof x.assistanceUsed === "boolean") &&
    strings(x.selected) &&
    new Set(x.selected).size === x.selected.length
  );
}
export function validProblemSnapshot(x: unknown): boolean {
  return (
    object(x) &&
    typeof x.title === "string" &&
    typeof x.id === "string" &&
    typeof x.version === "string" &&
    strings(x.solution) &&
    (x.lessonId === undefined || typeof x.lessonId === "string") &&
    (x.formulaIds === undefined || strings(x.formulaIds)) &&
    (x.commonErrors === undefined ||
      (Array.isArray(x.commonErrors) &&
        x.commonErrors.every(
          (e) =>
            object(e) &&
            typeof e.code === "string" &&
            typeof e.message === "string",
        ))) &&
    (x.reasoning === undefined ||
      (object(x.reasoning) &&
        typeof x.reasoning.prompt === "string" &&
        strings(x.reasoning.rubric) &&
        typeof x.reasoning.sampleAnswer === "string")) &&
    (x.answerFormat === undefined ||
      (x.answerFormat === "free-text" && x.type === "steps" &&
        Array.isArray(x.stages) && x.stages.length === 0 && object(x.reasoning) &&
        strings(x.reasoning.rubric) && x.reasoning.rubric.length >= 2 && x.reasoning.rubric.length <= 4)) &&
    Array.isArray(x.stages) &&
    x.stages.every(
      (s) =>
        object(s) &&
        typeof s.id === "string" &&
        typeof s.label === "string" &&
        typeof s.unit === "string" &&
        typeof s.solution === "string" &&
        typeof s.expected === "number" &&
        Number.isFinite(s.expected),
    )
  );
}
/** Validate present historical provenance against its own snapshot, never today's bank. */
function coherentAttempt(a: Record<string, unknown>): boolean {
  const snapshot = a.problemSnapshot as Record<string, unknown>;
  if (snapshot.id !== a.problemId || snapshot.version !== a.version)
    return false;
  if (snapshot.answerFormat === "free-text")
    return a.gradingProtocol === "ready-free-text-v1" && a.score === 0 &&
      a.objectiveScore === undefined && a.assessedStageIds === undefined &&
      Array.isArray(a.stageResults) && a.stageResults.length === 0;
  // Schema1 legacy records may omit exact assessed IDs; preserve that format.
  if (a.assessedStageIds === undefined) return true;
  const assessed = a.assessedStageIds as string[];
  const results = a.stageResults as { id: string }[];
  const stages = snapshot.stages as { id: string }[];
  const selection = snapshot.type === "single" || snapshot.type === "multi";
  const known = new Set(selection ? ["selection"] : stages.map((s) => s.id));
  return (
    assessed.length > 0 &&
    new Set(assessed).size === assessed.length &&
    new Set(results.map((s) => s.id)).size === results.length &&
    results.length === assessed.length &&
    assessed.every((id) => known.has(id) && results.some((s) => s.id === id))
  );
}
export function validProgress(x: unknown): x is Progress {
  if (!object(x)) return false;
  if (
    x.errorReviews !== undefined &&
    (!Array.isArray(x.errorReviews) ||
      !x.errorReviews.every(
        (e) =>
          object(e) &&
          typeof e.answerId === "string" &&
          typeof e.stageId === "string" &&
          [
            "concept",
            "sign",
            "unit",
            "timing",
            "formula",
            "interpretation",
          ].includes(e.category as string) &&
          typeof e.note === "string" &&
          validDate(e.timestamp),
      ))
  )
    return false;
  if (
    !object(x) ||
    x.schemaVersion !== 1 ||
    !dict(x.lessons) ||
    !object(x.drafts) ||
    !Object.values(x.drafts).every(validDraft) ||
    !Array.isArray(x.answers) ||
    !Array.isArray(x.archives)
  )
    return false;
  if (
    x.exposures !== undefined &&
    (!object(x.exposures) ||
      !Object.values(x.exposures).every(
        (e) =>
          object(e) &&
          validDate(e.firstSeenAt) &&
          typeof e.assistanceUsed === "boolean" &&
          strings(e.modes) &&
          e.modes.every((m) => ["study", "practice", "exam"].includes(m)),
      ))
  )
    return false;
  if (
    x.reasoningReviews !== undefined &&
    (!Array.isArray(x.reasoningReviews) ||
      !x.reasoningReviews.every(
        (e) =>
          object(e) &&
          typeof e.answerId === "string" &&
          validDate(e.timestamp) &&
          Array.isArray(e.checkedIndices) &&
          e.checkedIndices.every((i) => Number.isInteger(i) && i >= 0),
      ))
  )
    return false;
  const routeValue = (value: unknown) => typeof value === "string" && /^[a-z]+(?:\/[A-Za-z0-9-]+){0,3}$/.test(value);
  if (x.learningPath !== undefined && (!object(x.learningPath) ||
      !["course", "diagnostic"].includes(x.learningPath.scenario as string) || !routeValue(x.learningPath.route) ||
      (x.learningPath.step !== undefined && !routeValue(x.learningPath.step)) ||
      (x.learningPath.scroll !== undefined && (typeof x.learningPath.scroll !== "number" ||
        !Number.isFinite(x.learningPath.scroll) || x.learningPath.scroll < 0)))) return false;
  if (x.returnContext != null && !validReturnContext(x.returnContext)) return false;
  if (
    !x.answers.every(
      (a) =>
        object(a) &&
        ["id", "problemId", "version", "timestamp", "verificationStatus"].every(
          (k) => typeof a[k] === "string",
        ) &&
        ["study", "practice", "exam"].includes(a.mode as string) &&
        validDate(a.timestamp) &&
        finiteScore(a.score) &&
        (a.objectiveScore === undefined ||
          (finiteScore(a.objectiveScore) && a.objectiveScore === a.score)) &&
        (a.reasoningStatus === undefined ||
          [
            "NOT_REQUESTED",
            "NOT_SUBMITTED",
            "SUBMITTED_NOT_REVIEWED",
            "SELF_REVIEWED",
          ].includes(a.reasoningStatus as string)) &&
        (a.assessedStageIds === undefined || strings(a.assessedStageIds)) &&
        (a.gradingProtocol === undefined ||
          typeof a.gradingProtocol === "string") &&
        (a.unitsStatus === undefined ||
          ["ASSESSED", "NOT_APPLICABLE", "LEGACY_NOT_ASSESSED"].includes(
            a.unitsStatus as string,
          )) &&
        (a.assessmentContext === undefined ||
          (object(a.assessmentContext) &&
            ["guided", "independent"].includes(
              a.assessmentContext.form as string,
            ) &&
            typeof a.assessmentContext.seenBefore === "boolean" &&
            typeof a.assessmentContext.firstIndependentAttempt === "boolean" &&
            typeof a.assessmentContext.assistanceUsed === "boolean" &&
            (a.assessmentContext.familyId === undefined ||
              typeof a.assessmentContext.familyId === "string") &&
            (a.assessmentContext.benchmark === undefined ||
              typeof a.assessmentContext.benchmark === "boolean") &&
            (a.assessmentContext.seed === undefined ||
              (Number.isInteger(a.assessmentContext.seed) &&
                Number(a.assessmentContext.seed) >= 0)))) &&
        validDraft(a.userResponse) &&
        strings(a.errorCodes) &&
        Array.isArray(a.stageResults) &&
        a.stageResults.every(
          (s) =>
            object(s) &&
            typeof s.id === "string" &&
            typeof s.correct === "boolean" &&
            finiteScore(s.score) &&
            (s.errorCode === null || typeof s.errorCode === "string"),
        ) &&
        validProblemSnapshot(a.problemSnapshot) &&
        coherentAttempt(a),
    )
  )
    return false;
  if (new Set(x.answers.map((a) => a.id)).size !== x.answers.length)
    return false;
  return (
    x.exam === null ||
    (object(x.exam) &&
      typeof x.exam.id === "string" &&
      strings(x.exam.problemIds) &&
      x.exam.problemIds.length > 0 &&
      new Set(x.exam.problemIds).size === x.exam.problemIds.length &&
      dict(x.exam.versions) &&
      x.exam.problemIds.every(
        (id) =>
          typeof (x.exam as Record<string, unknown>).versions === "object" &&
          typeof (
            (x.exam as Record<string, unknown>).versions as Record<
              string,
              unknown
            >
          )[id] === "string",
      ) &&
      (x.exam.seenProblemIds === undefined || strings(x.exam.seenProblemIds)) &&
      (x.exam.courseCheck === undefined || x.exam.courseCheck === true) &&
      (x.exam.writtenProblemIds === undefined ||
        (x.exam.courseCheck === true && strings(x.exam.writtenProblemIds) &&
          new Set(x.exam.writtenProblemIds).size === x.exam.writtenProblemIds.length &&
          x.exam.writtenProblemIds.every(id => (x.exam as ExamSession).problemIds.includes(id)))) &&
      (x.exam.questionIndex === undefined || (typeof x.exam.questionIndex === "number" && Number.isInteger(x.exam.questionIndex) &&
        x.exam.questionIndex >= 0 && x.exam.questionIndex < x.exam.problemIds.length)) &&
      (x.exam.choiceOrder === undefined || (object(x.exam.choiceOrder) &&
        Object.entries(x.exam.choiceOrder).every(([id, order]) =>
          (x.exam as ExamSession).problemIds.includes(id) && strings(order) && order.length === 4 && new Set(order).size === 4))) &&
      (x.exam.paper === undefined ||
        (validPaperSnapshot(x.exam.paper) &&
          JSON.stringify(x.exam.paper.problemIds) ===
            JSON.stringify(x.exam.problemIds) &&
          x.exam.paper.problemIds.every(
            (id) =>
              x.exam !== null &&
              object(x.exam) &&
              object(x.exam.versions) &&
              x.exam.paper !== undefined &&
              (x.exam.paper as PaperSnapshot).versions[id] ===
                x.exam.versions[id],
          ))) &&
      validDate(x.exam.startedAt) &&
      (x.exam.finishedAt === undefined || validDate(x.exam.finishedAt)))
  );
}
export function loadProgress(storage: StorageLike): {
  data: Progress;
  notice: string;
  blocked: boolean;
  raw: string | null;
} {
  let raw: string | null = null;
  try {
    raw = storage.getItem(STORAGE_KEY);
    if (raw === null)
      return { data: blankProgress(), notice: "", blocked: false, raw };
    const parsed: unknown = JSON.parse(raw);
    if (validProgress(parsed))
      return { data: parsed, notice: "", blocked: false, raw };
  } catch {
    /* The original bytes remain at the same key. */
  }
  return {
    data: blankProgress(),
    notice:
      "Сохранение недоступно или имеет другую версию. Исходные данные сохранены без перезаписи. Экспортируйте сессию; импорт корректной копии восстановит сохранение.",
    blocked: true,
    raw,
  };
}
export function saveProgress(storage: StorageLike, data: Progress): boolean {
  try {
    const bytes = JSON.stringify(data);
    storage.setItem(STORAGE_KEY, bytes);
    return storage.getItem(STORAGE_KEY) === bytes;
  } catch {
    return false;
  }
}
function mergeExam(current: Progress["exam"], incoming: Progress["exam"], records: Map<string, AnswerRecord>) {
  if (!current) return incoming;
  // X20 resolves its own archived candidates in x20Sessions.
  if (current.finishedAt || !incoming?.finishedAt || x20RouteFromBlueprint(current.paper?.blueprint.id) ||
      current.id !== incoming.id || current.startedAt !== incoming.startedAt ||
      current.courseCheck !== incoming.courseCheck || current.paper?.blueprint.id !== incoming.paper?.blueprint.id ||
      current.problemIds.length !== incoming.problemIds.length ||
      !current.problemIds.every((id, i) => id === incoming.problemIds[i] && current.versions[id] === incoming.versions[id]))
    return current;

  // Course checks store only attempted questions. Other exams also record blanks.
  for (const id of current.problemIds) {
    const record = records.get(`${current.id}:${id}`);
    if (!record && current.courseCheck) continue;
    if (!record || record.mode !== "exam" || record.problemId !== id || record.version !== current.versions[id])
      return current;
  }
  return { ...current, finishedAt: incoming.finishedAt };
}

export function mergeProgress(current: Progress, incoming: unknown): Progress {
  if (!validProgress(incoming))
    throw new Error(
      "Файл не соответствует схеме прогресса v1. Текущие данные сохранены.",
    );
  const records = new Map(current.answers.map((a) => [a.id, a]));
  for (const a of incoming.answers) {
    const existing = records.get(a.id);
    if (existing && JSON.stringify(existing) !== JSON.stringify(a))
      throw new Error(
        "Конфликт записей с одним ID. Импорт отменён без потери текущих данных.",
      );
    records.set(a.id, a);
  }
  return {
    ...current,
    lessons: { ...incoming.lessons, ...current.lessons },
    drafts: { ...incoming.drafts, ...current.drafts },
    answers: [...records.values()],
    exposures: mergeExposures(
      current.exposures ?? {},
      incoming.exposures ?? {},
    ),
    reasoningReviews: [
      ...(current.reasoningReviews ?? []),
      ...(incoming.reasoningReviews ?? []),
    ].filter(
      (e, i, a) =>
        a.findIndex(
          (x) => x.answerId === e.answerId && x.timestamp === e.timestamp &&
            ((records.get(e.answerId)?.problemSnapshot as {answerFormat?:string}|undefined)?.answerFormat !== "free-text" ||
              JSON.stringify(x.checkedIndices) === JSON.stringify(e.checkedIndices)),
        ) === i,
    ),
    ...(current.learningPath || incoming.learningPath ? { learningPath: current.learningPath ?? incoming.learningPath } : {}),
    returnContext: current.returnContext ?? incoming.returnContext ?? null,
    errorReviews: [
      ...(current.errorReviews ?? []),
      ...(incoming.errorReviews ?? []),
    ].filter(
      (e, i, a) =>
        a.findIndex(
          (x) =>
            x.answerId === e.answerId &&
            x.stageId === e.stageId &&
            x.timestamp === e.timestamp,
        ) === i,
    ),
    exam: mergeExam(current.exam, incoming.exam, records),
    archives: [
      ...current.archives,
      // Suppress only byte-identical incoming archive payloads. Distinct audit events remain.
      ...incoming.archives.filter(
        (archive) =>
          !current.archives.some(
            (existing) => JSON.stringify(existing) === JSON.stringify(archive),
          ),
      ),
      {
        kind: "import",
        importedAt: new Date().toISOString(),
        snapshot: { ...incoming, archives: [] },
      },
    ],
  };
}
export function draftKey(mode: Mode, id: string, version: string) {
  return `${mode}:${id}@${version}`;
}
export function currentAnswers(
  data: Progress,
  mode: Mode,
  versions: Record<string, string>,
) {
  return data.answers.filter(
    (a) => a.mode === mode && versions[a.problemId] === a.version,
  );
}

function mergeExposures(
  a: NonNullable<Progress["exposures"]>,
  b: NonNullable<Progress["exposures"]>,
) {
  const out = { ...a };
  for (const [id, e] of Object.entries(b)) {
    const old = out[id];
    out[id] = old
      ? {
          firstSeenAt:
            Date.parse(old.firstSeenAt) < Date.parse(e.firstSeenAt)
              ? old.firstSeenAt
              : e.firstSeenAt,
          assistanceUsed: old.assistanceUsed || e.assistanceUsed,
          modes: [...new Set([...old.modes, ...e.modes])],
        }
      : e;
  }
  return out;
}
export function objectiveScore(record: AnswerRecord) {
  return record.objectiveScore ?? record.score;
}
export function latestReasoningReview(data: Progress, answerId: string) {
  return (data.reasoningReviews ?? []).filter(r=>r.answerId===answerId).reduce<NonNullable<Progress["reasoningReviews"]>[number] | undefined>(
    (last,r)=>!last||Date.parse(r.timestamp)>=Date.parse(last.timestamp)?r:last,undefined);
}
export function reasoningStatus(record: AnswerRecord, data: Progress) {
  const rubric = (
    record.problemSnapshot as { reasoning?: { rubric?: unknown[] } }
  )?.reasoning?.rubric;
  const submitted = !!record.userResponse.values.reasoning?.trim();
  const reviews = (record.problemSnapshot as {answerFormat?: string})?.answerFormat === "free-text"
    ? [latestReasoningReview(data,record.id)].filter((r): r is NonNullable<typeof r> => !!r)
    : (data.reasoningReviews ?? []);
  const reviewed =
    submitted &&
    rubric?.length &&
    reviews.some(
      (r) =>
        r.answerId === record.id &&
        new Set(r.checkedIndices).size === rubric.length &&
        r.checkedIndices.length === rubric.length &&
        r.checkedIndices.every((i) => i >= 0 && i < rubric.length),
    );
  if (reviewed) return "SELF_REVIEWED";
  return record.reasoningStatus === "SELF_REVIEWED"
    ? submitted
      ? "SUBMITTED_NOT_REVIEWED"
      : "NOT_SUBMITTED"
    : (record.reasoningStatus ?? "LEGACY_NOT_ASSESSED");
}
export function transferEvidence(
  data: Progress,
  registry: readonly {
    id: string;
    version: string;
    transfer?: { familyId: string; seed?: number; benchmark: boolean };
  }[] = [],
) {
  const candidates = data.answers
    .filter((r, i, a) => a.findIndex((x) => x.id === r.id) === i)
    .filter(
      (r) =>
        r.assessmentContext?.familyId &&
        r.assessmentContext.form === "independent",
    );
  const valid = candidates.filter(
    (r) =>
      registry.some(
        (p) =>
          p.id === r.problemId &&
          p.version === r.version &&
          p.transfer?.familyId === r.assessmentContext?.familyId &&
          p.transfer?.seed === r.assessmentContext?.seed &&
          p.transfer?.benchmark === false,
      ) &&
      r.assessmentContext?.seed !== undefined &&
      !r.assessmentContext?.benchmark &&
      r.objectiveScore === 1 &&
      r.gradingProtocol === "objective-units-v3.0" &&
      r.unitsStatus === "ASSESSED" &&
      r.assessmentContext?.firstIndependentAttempt &&
      !r.assessmentContext.seenBefore &&
      !r.assessmentContext.assistanceUsed &&
      !data.answers.some(
        (a) =>
          a.id !== r.id &&
          a.problemId === r.problemId &&
          a.version === r.version &&
          (Date.parse(a.timestamp) < Date.parse(r.timestamp) ||
            (Date.parse(a.timestamp) === Date.parse(r.timestamp) &&
              a.id.localeCompare(r.id) < 0)),
      ),
  );
  return {
    independentAttempts: candidates.length,
    cleanFirstSuccesses: valid.length,
    selfReviewed: valid.filter(
      (r) => reasoningStatus(r, data) === "SELF_REVIEWED",
    ).length,
    families: [...new Set(valid.map((r) => r.assessmentContext!.familyId!))],
    outcomeStatus: "NOT_PROVEN" as const,
  };
}
