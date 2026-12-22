import { isPriorDividendWording } from "./dividend-payment-wording";
import type { Problem } from "../content/types";
import { assessedStages } from "../engine/grading/attempt";
import type { AnswerRecord, Progress } from "../storage/progress";
import { draftKey, objectiveScore, reasoningStatus } from "../storage/progress";
import { courseAliases, courseProgram } from "./course-program";
import { lessonFlowDetails } from "./lesson-flow-details";
import { hasReadyResponse, isFreeTextProblem, readyAnswerComplete } from "./ready-answer";

export type FlowTopic = typeof courseProgram[number]["topic"];

export interface LessonFlow {
  id: string;
  title: string;
  topic: FlowTopic;
  coreIds: readonly string[];
  extraIds: readonly string[];
  practiceIds: readonly string[];
}

const topicFlows = courseProgram.map(({ topic, lessons, check }) => {
  const orderedLessons: LessonFlow[] = lessons.map(({ id, practice }) => {
    const detail = lessonFlowDetails[id];
    const extraIds = detail?.extraIds ?? [];
    return { id, title: detail?.title ?? id, topic, coreIds: practice, extraIds, practiceIds: [...practice, ...extraIds] };
  });
  return {
    topic,
    lessons: orderedLessons,
    practiceIds: orderedLessons.flatMap(lesson => lesson.practiceIds),
    checkIds: check.map(([id]) => id),
  };
});

export const lessonFlows: readonly LessonFlow[] = topicFlows.flatMap(topic => topic.lessons);
const lessonById = new Map(lessonFlows.map(lesson => [lesson.id, lesson]));
const lessonByProblem = new Map(lessonFlows.flatMap(lesson =>
  lesson.practiceIds.map(id => [id, lesson] as const),
));
const reservedChecks = new Set<string>(topicFlows.flatMap(topic => topic.checkIds));

export function normalizePracticeId(id: string) {
  return Object.hasOwn(courseAliases, id) ? courseAliases[id] : id;
}

export function getLessonFlow(id: string) {
  return lessonById.get(id);
}

export function getTopicFlow(id: string) {
  return topicFlows.find(({ topic }) => topic === id);
}

export function lessonFlowForPractice(id: string) {
  return lessonByProblem.get(normalizePracticeId(id));
}

export function isCourseCheckPractice(id: string) {
  return reservedChecks.has(normalizePracticeId(id));
}

export function nextLessonFlow(id: string) {
  const index = lessonFlows.findIndex(lesson => lesson.id === id);
  return index < 0 ? undefined : lessonFlows[index + 1];
}

export function getPracticeFlow(scope: string) {
  const plan = getLessonFlow(scope) ?? getTopicFlow(scope);
  return plan && { scope, topic: plan.topic, practiceIds: plan.practiceIds };
}

export function practiceScopeFor(id: string, requested?: string) {
  const canonical = normalizePracticeId(id);
  if (requested && getPracticeFlow(requested)?.practiceIds.includes(canonical)) return requested;
  return lessonFlowForPractice(canonical)?.id;
}

// The four numbered T3 series repeat a calculation method with new data.
export function practiceVariantSeries(id: string) {
  return /^T3-V-(NWC|LIQ|RET|DDM)-[0-7]$/.exec(id)?.[1];
}

export interface PracticeFlowStats {
  total: number;
  submitted: number;
  completed: number;
  correct: number;
  assisted: number;
  selfReviewed: number;
  partial: number;
}

function completeAnswer(problem: Problem, answer: AnswerRecord) {
  if (readyAnswerComplete(problem, answer.userResponse, answer.mode)) return true;
  // Imports predating unit assessment can still have every required value.
  return answer.unitsStatus === "LEGACY_NOT_ASSESSED" &&
    !problem.options && !isFreeTextProblem(problem) &&
    assessedStages(problem, answer.mode).every(stage => !!answer.userResponse.values[stage.id]?.trim());
}

/** Complete practice means every required field was submitted. Historical attempts keep their own requirements. */
export function allCourseLessonsComplete(data: Progress, full: boolean) {
  const read = new Set(Object.keys(data.lessons).map(key => key.split("@")[0]));
  const completed = new Set<string>();
  for (const answer of data.answers) {
    if (answer.mode === "exam") continue;
    const problem = answer.problemSnapshot as Problem | undefined;
    if (problem?.id === answer.problemId && problem.version === answer.version && Array.isArray(problem.stages) &&
      hasReadyResponse(problem, answer.userResponse, answer.mode) && completeAnswer(problem, answer)) {
      completed.add(normalizePracticeId(answer.problemId));
    }
  }
  return lessonFlows.every(lesson => read.has(lesson.id) ||
    (full ? lesson.practiceIds : lesson.coreIds).every(id => completed.has(id)));
}

export interface PracticeFlowInput {
  scope: string;
  data: Progress;
  problems: readonly Problem[];
  currentId?: string;
  deferredIds?: readonly string[];
  resume?: boolean;
}

/** Ordinary ordered practice. Only the already available problems in this scope can be proposed. */
export function resolvePracticeFlow({ scope, data, problems, currentId, deferredIds = [], resume = false }: PracticeFlowInput) {
  const flow = getPracticeFlow(scope);
  if (!flow) return undefined;
  const bank = new Map(problems.map(problem => [problem.id, problem]));
  const practiceIds = flow.practiceIds.filter(id => bank.has(id));
  const inScope = new Set(practiceIds);
  const canonicalCurrent = currentId && normalizePracticeId(currentId);
  const index = canonicalCurrent ? practiceIds.indexOf(canonicalCurrent) : -1;
  if (canonicalCurrent && index < 0) return undefined;

  const answers = new Map<string, AnswerRecord[]>();
  for (const answer of data.answers) {
    const id = normalizePracticeId(answer.problemId);
    if (!inScope.has(id)) continue;
    const problem = bank.get(id);
    if (!problem || (problem.version !== answer.version && !isPriorDividendWording(problem, answer.version))
      || !hasReadyResponse(problem, answer.userResponse, answer.mode)) continue;
    const records = answers.get(id);
    if (records) records.push(answer);
    else answers.set(id, [answer]);
  }
  const completed = new Set<string>();
  const stats: PracticeFlowStats = { total: practiceIds.length, submitted: 0, completed: 0, correct: 0, assisted: 0, selfReviewed: 0, partial: 0 };
  for (const id of practiceIds) {
    const records = answers.get(id);
    if (!records) continue;
    const problem = bank.get(id)!;
    const complete = records.filter(answer => completeAnswer(problem, answer));
    const usedAssistance = (answer: AnswerRecord) =>
      answer.mode === "study" || !!(answer.assessmentContext?.assistanceUsed || answer.userResponse.assistanceUsed);
    stats.submitted++;
    if (complete.length) completed.add(id);
    else stats.partial++;
    if (records.some(usedAssistance)) stats.assisted++;
    if (records.some(answer => reasoningStatus(answer, data) === "SELF_REVIEWED")) stats.selfReviewed++;
    if (!isFreeTextProblem(problem) && complete.some(answer => !usedAssistance(answer) && objectiveScore(answer) === 1)) {
      stats.correct++;
    }
  }
  stats.completed = completed.size;

  const remainingIds = practiceIds.filter(id => !completed.has(id));
  const deferred = new Set(deferredIds.map(normalizePracticeId));
  const canContinue = (id: string) => !completed.has(id) && !deferred.has(id);
  const afterCurrent = [...practiceIds.slice(index + 1), ...practiceIds.slice(0, Math.max(index, 0))];
  let resumeId: string | undefined;
  let resumeMode: "practice" | "study" | undefined;
  if (index < 0 && resume) {
    const preferredDraft = /^practice\/([^/]+)(?:\/((?:full|topic)(?:-study)?|study))?$/.exec(data.learningPath?.route ?? "");
    const preferredMode = preferredDraft?.[2]?.endsWith("study") ? "study" : "practice";
    const currentDraftKeys = Object.keys(data.drafts).reverse();
    const draftEntries = preferredDraft && bank.has(normalizePracticeId(preferredDraft[1]))
      ? [draftKey(preferredMode, preferredDraft[1], bank.get(normalizePracticeId(preferredDraft[1]))!.version), ...currentDraftKeys]
      : currentDraftKeys;
    for (const key of draftEntries) {
      const match = /^(practice|study):([^@]+)@(.+)$/.exec(key);
      if (!match) continue;
      const id = normalizePracticeId(match[2]);
      const problem = bank.get(id);
      const mode = match[1] as "practice" | "study";
      if (problem?.version === match[3] && inScope.has(id) && canContinue(id) && hasReadyResponse(problem, data.drafts[key], mode)) {
        resumeId = id;
        resumeMode = mode;
        break;
      }
    }
  }
  return {
    ...flow,
    practiceIds,
    currentId: canonicalCurrent || undefined,
    position: index < 0 ? undefined : index + 1,
    nextId: resumeId ?? afterCurrent.find(canContinue),
    resumeId,
    resumeMode,
    remainingIds,
    firstRemainingId: remainingIds.find(canContinue),
    deferredIds: remainingIds.filter(id => deferred.has(id)),
    stats,
  };
}
