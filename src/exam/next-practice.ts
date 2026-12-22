import { courseProgram, editorialIndex } from "./course-program";
import type { AnswerRecord, Draft, Progress } from "../storage/progress";
import { draftKey, objectiveScore, reasoningStatus } from "../storage/progress";
import { assignmentsFor, examSkills } from "./coverage";
import { isFreeTextRecord } from "./ready-answer";

type Role = "practice" | "transfer" | "preparation" | "reserve";

export interface PracticeIndexEntry {
  id: string;
  version: string;
  family: string;
  written?: boolean;
  courseCheck?: boolean;
  skills: readonly { id: string; topic: string; role: Role }[];
}

interface PracticeSource {
  topic?: string;
  fromId?: string;
  preferredId?: string;
  afterHelp?: boolean;
  diagnostic?: boolean;
}

// The few metadata exceptions keep module payloads out of the home bundle.
const versions: Record<string, string> = {
  "C3-T02": "1.1.0",
  "FINAL-Q03": "1.0.1",
  "FINAL-Q07": "1.0.1",
  "FINAL-READY-A2-V2": "2.0.0",
  "T2-Q-PVGO": "1.0.1",
  "T4-A01": "1.0.1",
  "T4-A04": "1.0.1",
  "T4-A05": "1.0.1",
  "T5-Q-SHIELD": "1.0.1",
  "T6-Q-PB": "1.0.1",
};
const writtenProblems = new Set(["T4-READY-CHOICE", "FINAL-READY-A9", "FINAL-READY-B5"]);
const editorialMeta = new Map<string, (typeof editorialIndex)[number]>(editorialIndex.map(item => [item.id, item]));
const courseChecks = new Set<string>(courseProgram.flatMap(topic => topic.check.map(([id]) => id)));
const families: Record<string, string> = {
  "FINAL-READY-A5-V2": "ready-risk-model-applied",
  "FINAL-READY-A4-V2": "ready-cfo-receipts-cash-rollforward",
  "FINAL-READY-A8-V2": "ready-equity-finite-liquidation-inverse",
  "FINAL-A08-V2": "ready-fcfe-fcff-reconciliation-immediate-cash",

  "C3-M01": "c3-three-year-reconstruction",
  "C3-M02": "c3-three-year-reconstruction",
  "C3-Q01": "C3-cost-bridge",
  "C3-Q02": "C3-cost-bridge",
  "C3-Q03": "C3-cost-classification",
  "C3-Q06": "C3-cash-missing-inputs",
  "C3-Q11": "C3-variance",
  "C3-Q12": "C3-budget-definition",
  "C3-RF05": "T3-Q29",
  "T3-Q26": "payout-growth",
  "T4-A04": "T4-SEM4-4",
  "T6-Q-TV-DEFERRED": "T6-Q-TV",
  "C3-Q04": "C3-cash-claims",
  "C3-Q10": "C3-variance",
  "C3-RF01": "returns-rebuild",
  "C3-RF02": "C3-reverse-gross-roc",
  "C3-RF03": "liquidity-cycle",
  "C3-T08": "c3-theory-8",
  "C3-T26": "c3-theory-26",
  "FINAL-READY-A1": "ready-loan-timeline",
  "FINAL-READY-A2": "ready-debt-expected",
  "FINAL-READY-A3": "ready-inverse-ddm",
  "FINAL-READY-A4": "ready-financial-flow",
  "FINAL-READY-A5": "ready-risk-model-domain",
  "FINAL-READY-B1": "ready-spot-comparison",
  "FINAL-READY-B2": "ready-bond-holding",
  "FINAL-READY-B3": "ready-scenario-portfolio",
  "FINAL-READY-B4": "ready-working-policy",
  "FINAL-READY-B5": "ready-funding-versus-liquidity",
  "T1-Q-EAR-SAVINGS": "T1-Q-EAR",
  "T2-Q-READY-CREDIT": "ready-debt-expected",
  "T4-A01": "T4-SEM4-1",
  "T4-A05": "T4-SEM4-5",
  "T4-A09": "T4-SEM4-9",
  "T4-A12": "T4-SEM4-12",
  "T4-C01": "T4-RELEVANCE",
  "T4-C02": "T4-BORROWING",
  "T4-C03": "T4-mixed-roots-transfer",
  "T4-L2-01": "T4-RELEVANCE",
  "T4-L2-02": "T4-SEM4-1",
};

// These exercises address the specific decision behind the missed question.
const repairExamples: Record<string, string> = {
  "C3-Q04": "T3-Q10",
  "C3-Q06": "T3-Q10",
  "T3-Q29": "C3-RF05",
  "C3-Q11": "T3-CFX-N1",
};

function recordedHelp(entry: PracticeIndexEntry, data: Progress, latest: AnswerRecord | undefined) {
  return latest?.assessmentContext?.assistanceUsed === true ||
    data.exposures?.[`${entry.id}@${entry.version}`]?.assistanceUsed === true ||
    data.drafts[draftKey("practice", entry.id, entry.version)]?.assistanceUsed === true;
}

export const practiceIndex: readonly PracticeIndexEntry[] = (() => {
  const entries = new Map<string, PracticeIndexEntry>();
  for (const skill of examSkills) {
    for (const { id, role } of assignmentsFor(skill)) {
      const entry = entries.get(id);
      const editorial = editorialMeta.get(id);
      entries.set(id, {
        id, version: editorial?.version ?? versions[id] ?? "1.0.0", family: families[id] ?? id,
        written: writtenProblems.has(id) || editorial?.kind === "open", courseCheck: courseChecks.has(id),
        skills: [...(entry?.skills ?? []), { id: skill.id, topic: skill.topicId, role }],
      });
    }
  }
  return [...entries.values()];
})();

function compareTimestamp(a: AnswerRecord, b: AnswerRecord) {
  const at = Date.parse(a.timestamp);
  const bt = Date.parse(b.timestamp);
  return (Number.isFinite(at) ? at : 0) - (Number.isFinite(bt) ? bt : 0);
}

export function compareAnswerTime(a: AnswerRecord, b: AnswerRecord): number {
  return compareTimestamp(a, b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function practiceHistory(index: readonly PracticeIndexEntry[], data: Progress) {
  const entries = new Map(index.map(entry => [entry.id, entry]));
  const seen = new Set(Object.keys(data.exposures ?? {}).map(key => key.split("@")[0]));
  const latest = new Map<string, AnswerRecord>();
  const firstClean = new Map<string, AnswerRecord>();
  for (const answer of data.answers) {
    seen.add(answer.problemId);
    if (entries.get(answer.problemId)?.version !== answer.version || answer.mode === "study") continue;
    const last = latest.get(answer.problemId);
    if (!last || compareAnswerTime(answer, last) > 0) latest.set(answer.problemId, answer);
    const context = answer.assessmentContext;
    const first = firstClean.get(answer.problemId);
    if (answer.mode === "practice" && context?.assistanceUsed === false &&
        context.seenBefore === false && context.firstIndependentAttempt && context.form === "independent" &&
        (!first || compareAnswerTime(answer, first) < 0))
      firstClean.set(answer.problemId, answer);
  }
  return { seen, latest, firstClean };
}

function hasResponse(draft: Draft) {
  return draft.selected.length > 0 || Object.values(draft.values).some(value => value.trim());
}

function hasUnfinishedDraft(draft: Draft | undefined, answer: AnswerRecord | undefined) {
  if (!draft || !hasResponse(draft)) return false;
  const fields = (d: Draft) => Object.entries(d.values).filter(([, value]) => value.trim()).sort();
  const units = (d: Draft) => Object.entries(d.units ?? {}).sort();
  return !answer || JSON.stringify([
    fields(draft), [...draft.selected].sort(), units(draft),
  ]) !== JSON.stringify([
    fields(answer.userResponse), [...answer.userResponse.selected].sort(), units(answer.userResponse),
  ]);
}

export function nextPractice(index: readonly PracticeIndexEntry[], data: Progress, source: PracticeSource = {}) {
  const { seen, latest } = practiceHistory(index, data);
  const isOpen = (entry: PracticeIndexEntry) => entry.skills.some(skill => skill.role !== "reserve");
  const candidates = index.filter(entry => isOpen(entry) && entry.id !== source.fromId &&
    (!source.topic || entry.skills.some(skill => skill.topic === source.topic && skill.role !== "reserve")));
  const available = candidates.filter(entry => !entry.courseCheck && entry.id !== "T4-CFX-O2");
  const fresh = available.filter(entry => !seen.has(entry.id));
  const pick = (entry: PracticeIndexEntry, reason: "draft" | "choice" | "repair" | "transfer" | "new" | "repeat") => ({
    id: entry.id, reason, skill: entry.skills.find(skill => skill.role !== "reserve")!,
  });
  const resumed = available.find(entry => hasUnfinishedDraft(data.drafts[draftKey("practice", entry.id, entry.version)], latest.get(entry.id)));
  if (resumed) return pick(resumed, "draft");
  const selected = candidates.find(entry => entry.id === source.preferredId);
  if (selected) return pick(selected, seen.has(selected.id) ? "repeat" : "choice");

  const origin = index.find(entry => entry.id === source.fromId);
  const learningFamily = (entry: PracticeIndexEntry) => entry.id === "T2-ED-O2" ? "T2-Q-GORDON" : entry.family;
  const sameSkill = (entry: PracticeIndexEntry, problem: PracticeIndexEntry) =>
    entry.skills.some(skill => skill.role !== "preparation" && problem.skills.some(other => other.id === skill.id));
  const isTransfer = (entry: PracticeIndexEntry, problem: PracticeIndexEntry) =>
    sameSkill(entry, problem) && (repairExamples[problem.id] === entry.id ||
      learningFamily(entry) !== learningFamily(problem));
  const transfer = (problem: PracticeIndexEntry) =>
    fresh.find(entry => entry.id === repairExamples[problem.id]) ??
    fresh.find(entry => entry.id !== problem.id && isTransfer(entry, problem));
  if (origin && source.afterHelp) {
    if (recordedHelp(origin, data, latest.get(origin.id))) {
      // The diagnostic explicitly offers a two-stage DDM case after work on the Gordon model.
      const fromDiagnostic = (source.diagnostic ?? data.learningPath?.scenario === "diagnostic") &&
        data.answers.some(answer => answer.problemId === "FINAL-D02" && answer.mode === "exam");
      const targeted = origin.id === "T4-CFX-N5" ? "T4-CFX-O2"
        : fromDiagnostic && origin.id === "T2-Q-GORDON" ? "T2-CFX-N1"
        : undefined;
      const followUp = candidates.find(entry => entry.id === targeted && !seen.has(entry.id));
      if (followUp) return pick(followUp, "transfer");
    }
    const different = transfer(origin);
    if (different) return pick(different, "transfer");
  }
  const unresolved = [...latest.values()].filter(answer => !isFreeTextRecord(answer) &&
    (objectiveScore(answer) < 1 || answer.assessmentContext?.assistanceUsed))
    .sort((a, b) => Number(hasResponse(b.userResponse)) - Number(hasResponse(a.userResponse)) ||
      compareTimestamp(b, a) || compareAnswerTime(a, b));
  for (const answer of unresolved) {
    const problem = index.find(entry => entry.id === answer.problemId);
    if (!problem || problem.id === source.fromId) continue;
    const repaired = [...latest.values()].some(candidate => {
      const entry = index.find(item => item.id === candidate.problemId);
      return entry && entry.id !== problem.id && isOpen(entry) && isTransfer(entry, problem) &&
        !isFreeTextRecord(candidate) && candidate.assessmentContext?.assistanceUsed !== true &&
        objectiveScore(candidate) === 1 && compareAnswerTime(candidate, answer) > 0;
    });
    if (repaired) continue;
    const candidate = transfer(problem);
    if (candidate) return pick(candidate, objectiveScore(answer) === 1 ? "transfer" : "repair");
  }

  const last = [...latest.values()].reduce<AnswerRecord | undefined>((best, answer) =>
    !best || compareAnswerTime(answer, best) > 0 ? answer : best, undefined);
  const lastEntry = origin ?? index.find(entry => entry.id === last?.problemId);
  const lastTopics = new Set(lastEntry?.skills.map(skill => skill.topic));
  const seenFamilies = new Set(index.filter(entry => seen.has(entry.id)).map(learningFamily));
  const seenTopics = new Set(index.filter(entry => seen.has(entry.id)).flatMap(entry => entry.skills.map(skill => skill.topic)));
  const newMethod = (entry: PracticeIndexEntry) => !seenFamilies.has(learningFamily(entry));
  const differentTopic = (entry: PracticeIndexEntry) => entry.skills.some(skill => !lastTopics.has(skill.topic));
  const next = fresh.find(entry => newMethod(entry) && entry.skills.some(skill => !seenTopics.has(skill.topic))) ??
    fresh.find(entry => newMethod(entry) && differentTopic(entry)) ?? fresh.find(newMethod) ?? fresh[0];
  if (next) return pick(next, newMethod(next) ? "new" : "repeat");
  const repeat = available[0];
  return repeat ? pick(repeat, "repeat") : null;
}

export function practiceIndicators(index: readonly PracticeIndexEntry[], data: Progress) {
  const { firstClean, latest } = practiceHistory(index, data);
  const objective = new Set<string>();
  const written = new Set<string>();
  const passed = new Set<string>();
  const lastPassed = new Set<string>();
  const selfReviewed = new Set<string>();
  for (const entry of index) {
    for (const skill of entry.skills.filter(item => item.role !== "reserve")) {
      const recent = latest.get(entry.id);
      const first = firstClean.get(entry.id);
      const isWritten = entry.written;
      if (isWritten) {
        written.add(skill.id);
        if (recent && reasoningStatus(recent, data) === "SELF_REVIEWED") selfReviewed.add(skill.id);
      } else {
        objective.add(skill.id);
        if (first && objectiveScore(first) === 1) passed.add(skill.id);
        if (recent && objectiveScore(recent) === 1) lastPassed.add(skill.id);
      }
    }
  }
  return { objective: objective.size, written: written.size, passed: passed.size, lastPassed: lastPassed.size, selfReviewed: selfReviewed.size };
}
