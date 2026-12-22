export type PracticeContext = "lesson" | "full" | "topic" | "mixed" | "diagnostic" | "reserve" | "after-a";

export function practiceRouteContext(suffix?: string): PracticeContext {
  const scope = suffix?.replace(/-study$/, "");
  switch (scope) {
    case "full":
    case "topic":
    case "mixed":
    case "diagnostic":
    case "reserve":
    case "after-a":
      return scope;
    default:
      return "lesson";
  }
}

export function practiceRoute(id: string, context: PracticeContext = "lesson", study = false) {
  const suffix = context === "lesson" ? (study ? "/study" : "") : `/${context}${study ? "-study" : ""}`;
  return `practice/${id}${suffix}`;
}

export const studyPracticeRoute = (suffix?: string) => suffix === "study" || suffix?.endsWith("-study") === true;

export const fullCourseRoute = (route: string) =>
  /^(?:learn|review|practice)\/[^/]+\/full(?:-study)?$/.test(route) ||
  /^exam\/T[1-6]\/course-check\/full$/.test(route);

export const topicPracticeRoute = (route: string) => /^practice\/[^/]+\/topic(?:-study)?$/.test(route);

export const diagnosticRoute = (route: string) =>
  route === "exam/FINAL/diagnostic" || /^practice\/[^/]+\/diagnostic(?:-study)?$/.test(route);
