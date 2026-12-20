import type { Problem } from "../content/types";
import type { Progress } from "../storage/progress";
import { practiceHistory, practiceIndex } from "./next-practice";
import { courseProgram } from "./course-program";

export const coursePath = courseProgram;
const steps = courseProgram.flatMap(({ topic, lessons }) => [
  { route: `review/${topic}`, label: "Перейти к следующей теме", topic },
  ...lessons.flatMap(({id, practice}, index) => [
    { route: `learn/${id}`, label: index ? "Следующий урок" : "Начать урок", topic },
    ...practice.map(problem => ({ route: `practice/${problem}`, label: "Следующая задача", topic })),
  ]),
  { route: `exam/${topic}/course-check`, label: "Проверить себя по теме", topic },
]);
export const integratedExamRoute = "exam/FINAL/comprehensive";
export const studyStep = (route: string) => steps.find(item => item.route === route);
export const courseRoute = (route: string) => route.replace(/^(practice\/[^/]+)\/study$/, "$1");
export function afterStudyStep(route: string) {
  if (route === integratedExamRoute) return { route: "exam/FINAL/variant-a", label: "К пробнику A", topic: "FINAL" };
  if (route === "exam/FINAL/variant-a") return { route: "exam/FINAL/variant-b", label: "К пробнику B", topic: "FINAL" };
  const index = steps.findIndex(item => item.route === route);
  if (index < 0) return null;
  const next = steps[index + 1];
  if (route.startsWith("learn/") && next?.route.startsWith("practice/")) return { ...next, label: "К самостоятельной задаче" };
  return next ?? { route: integratedExamRoute, label: "К комплексной проверке", topic: "FINAL" };
}

export function coursePracticePosition(route: string) {
  const step = studyStep(route);
  if (!step?.route.startsWith("practice/")) return undefined;
  const practices = steps.filter(item => item.topic === step.topic && item.route.startsWith("practice/"));
  return { number: practices.indexOf(step) + 1, total: practices.length };
}

export function courseCheckCount(topic: string) {
  return courseProgram.find(item => item.topic === topic)?.check.length ?? 0;
}

export function courseCheckQuestions(topic: string, problems: Problem[]) {
  const plan = courseProgram.find(item => item.topic === topic);
  if (!plan) return [];
  const available = new Set(problems.filter(problem => !problem.id.startsWith("FINAL-")).map(problem => problem.id));
  // Reviewed lookalikes do not test the same operation at the same level.
  // Keep the assigned question and mark a genuine repeat at session start.
  return plan.check.map(([id]) => id).filter(id => available.has(id));
}

function checkSeenIds(data: Progress) {
  const { seen } = practiceHistory(practiceIndex, data);
  for (const key of Object.keys(data.drafts)) {
    const match = /^(?:practice|study):([^@]+)@/.exec(key);
    if (match) seen.add(match[1]);
  }
  // Both versions ask the learner to correct revenue-based incentives with incremental cash flows.
  if (seen.has("T1-CFX-O2")) seen.add("T1-ED-O2");
  return seen;
}

export function courseCheckExposures(selected: readonly Problem[], history: Progress): string[] {
  const seen = checkSeenIds(history);
  return selected.filter(problem => seen.has(problem.id)).map(problem => `${problem.id}@${problem.version}`);
}
