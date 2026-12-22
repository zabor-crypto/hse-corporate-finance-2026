import type { Problem } from "../content/types";
import type { ExamBlueprint } from "../curriculum/types";
import type { Progress } from "../storage/progress";
import { normalizePracticeId, practiceVariantSeries } from "./lesson-flow";

type EvidenceSource = "view" | "help" | "answer" | "draft" | "saved-seen-list" | "previous-assignment";
type Match = "exact" | "template" | "fragment" | "assigned";
export type AssessmentFamiliarity = "familiar" | "unseen" | "uncertain";

export interface FreshnessReason {
  problemId: string;
  source: EvidenceSource;
  match: Match;
}

type ProfileEvidence = { problemId: string; source: EvidenceSource };
type Entry = Record<string, unknown>;
const entry = (value: unknown): Entry | undefined =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Entry : undefined;
const array = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const text = (value: unknown) => typeof value === "string" && !!value.trim();
const idPattern = /^[A-Za-z0-9-]+$/;
const key = (id: string, version: string) => `${id}@${version}`;

function bareId(value: unknown) {
  if (typeof value !== "string") return undefined;
  const id = value.split("@", 1)[0];
  return idPattern.test(id) ? id : undefined;
}

function hasDraftEvidence(value: unknown) {
  const draft = entry(value);
  return draft && (draft.assistanceUsed === true || text(draft.workpad) || array(draft.selected).some(text) ||
    Object.values(entry(draft.values) ?? {}).some(text) || Object.values(entry(draft.units) ?? {}).some(text));
}

function normalizedText(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
}

/** A duplicate condition fingerprint ignores title, shuffled option order, feedback and answer keys. */
function conditionSignature(value: unknown) {
  const problem = entry(value);
  if (!problem || typeof problem.prompt !== "string" || !text(problem.prompt) || typeof problem.type !== "string") return undefined;
  const clean = (values: unknown[]) => values.filter((value): value is string => typeof value === "string").map(normalizedText).sort();
  const formatted = (records: unknown, fields: string[]) => array(records).flatMap(value => {
    const item = entry(value);
    return item ? [fields.map(field => {
      const fieldValue = item[field];
      if (typeof fieldValue === "string") return normalizedText(fieldValue);
      return typeof fieldValue === "number" && Number.isFinite(fieldValue) ? fieldValue : null;
    })] : [];
  });
  const independentPrompt = entry(problem.independent)?.prompt;
  return JSON.stringify([
    normalizedText(problem.prompt),
    typeof independentPrompt === "string" ? normalizedText(independentPrompt) : "",
    problem.type,
    problem.answerFormat,
    Boolean(problem.selectFalse),
    clean(array(problem.assumptions)),
    formatted(problem.inputs, ["label", "value", "unit"]),
    clean(array(problem.options).map(value => entry(value)?.label)),
    formatted(problem.stages, ["label", "unit"]),
  ]);
}

function profileEvidence(data: Progress) {
  const direct = new Map<string, ProfileEvidence[]>();
  const allocated = new Map<string, ProfileEvidence[]>();
  const snapshots = new Map<string, Set<string>>();
  const visited = new WeakSet<object>();
  const parsed = new Set<string>();
  const stack: { kind: "profile" | "archive"; value: unknown }[] = [{ kind: "profile", value: data }];

  const record = (value: unknown, source: EvidenceSource) => {
    const problemId = bareId(value);
    if (!problemId) return;
    const id = normalizePracticeId(problemId);
    const target = source === "previous-assignment" ? allocated : direct;
    const matches = target.get(id) ?? [];
    if (!matches.some(item => item.problemId === problemId && item.source === source)) {
      matches.push({ problemId, source });
      target.set(id, matches);
    }
  };
  const readDraft = (id: unknown, value: unknown) => {
    if (typeof id !== "string" || !hasDraftEvidence(value)) return;
    const match = /^(?:study:|practice:|exam:(?:[^:@]+:)?)([A-Za-z0-9-]+)@[^@]+$/.exec(id);
    if (match) record(match[1], entry(value)?.assistanceUsed === true ? "help" : "draft");
  };
  const readSession = (value: unknown) => {
    const session = entry(value);
    if (!session) return;
    array(session.seenProblemIds).forEach(id => record(id, "saved-seen-list"));
    // A stored composition can include unvisited questions. It is evidence of assignment only.
    array(session.problemIds).forEach(id => record(id, "previous-assignment"));
  };
  const readRaw = (value: unknown, consume: (value: unknown) => void) => {
    if (typeof value !== "string" || parsed.has(value)) return;
    parsed.add(value);
    try { consume(JSON.parse(value)); }
    catch { /* Archived bytes may be invalid. They remain available to the progress repository. */ }
  };

  while (stack.length) {
    const { kind, value } = stack.pop()!;
    const item = entry(value);
    if (!item || visited.has(item)) continue;
    visited.add(item);
    if (kind === "archive") {
      switch (item.kind) {
        case "exam-session":
          readSession(item.session);
          break;
        case "import":
          stack.push({ kind: "profile", value: item.snapshot });
          break;
        case "preserved-storage-bytes":
          readRaw(item.raw, value => stack.push({ kind: "profile", value }));
          break;
        case "draft-journal-recovery":
        case "preserved-draft-journals":
          Object.entries(entry(item.previousDrafts) ?? {}).forEach(([id, draft]) => readDraft(id, draft));
          for (const journal of array(item.journals)) readRaw(entry(journal)?.raw, value => {
            for (const raw of array(entry(value)?.entries)) {
              const saved = entry(raw);
              readDraft(saved?.key, saved?.draft);
            }
          });
      }
      continue;
    }

    if (item.schemaVersion !== 1) continue;
    for (const [id, exposure] of Object.entries(entry(item.exposures) ?? {})) {
      if (entry(exposure)) record(id, entry(exposure)?.assistanceUsed === true ? "help" : "view");
    }
    for (const value of array(item.answers)) {
      const answer = entry(value);
      const id = bareId(answer?.problemId);
      if (!id) continue;
      record(id, "answer");
      if (entry(answer?.assessmentContext)?.assistanceUsed || entry(answer?.userResponse)?.assistanceUsed) record(id, "help");
      const signature = conditionSignature(answer?.problemSnapshot);
      if (signature) {
        const conditions = snapshots.get(signature) ?? new Set<string>();
        conditions.add(normalizePracticeId(id));
        snapshots.set(signature, conditions);
      }
    }
    Object.entries(entry(item.drafts) ?? {}).forEach(([id, draft]) => readDraft(id, draft));
    record(entry(item.returnContext)?.problemId, "help");
    readSession(item.exam);
    for (const archive of array(item.archives)) stack.push({ kind: "archive", value: archive });
  }
  return { direct, allocated, snapshots };
}

// These four published benchmark questions and their series share the actual builders.
const benchmarkSeries: Readonly<Partial<Record<string, string>>> = {
  "T3-Q23": "NWC",
  "T3-Q24": "RET",
  "T3-Q25": "LIQ",
  "T3-Q26": "DDM",
};
const seriesFor = (id: string) => practiceVariantSeries(id) ?? benchmarkSeries[id];

// Reviewed whole-problem template equivalence. Similar concepts and general familyId are insufficient.
const equivalentTemplates = [
  ["FINAL-READY-A2", "T2-Q-READY-CREDIT"],
  ["T1-CFX-O2", "T1-ED-O2"],
  ["FINAL-Q03", "FINAL-READY-A4"],
  ["FINAL-Q06", "FINAL-READY-A8"],
];
// Historical A5 combines three separately practised decisions. Partial coverage is disclosed separately.
const a5Fragments = [["T2-ED-M1"], ["T2-CFX-M1"], ["T2-Q-READY-CREDIT", "T2-CP-03", "FINAL-READY-A2"]];

export function assessmentFreshness(problems: readonly Problem[], data: Progress, otherAvailableProblems: readonly Problem[] = []) {
  const { direct, allocated, snapshots } = profileEvidence(data);
  const candidates = new Map([...otherAvailableProblems, ...problems].map(problem => [normalizePracticeId(problem.id), problem]));
  const seenBySeries = new Map<string, string[]>();
  for (const seenId of direct.keys()) {
    const known = candidates.get(seenId);
    const signature = known && conditionSignature(known);
    if (signature) {
      const ids = snapshots.get(signature) ?? new Set<string>();
      ids.add(seenId);
      snapshots.set(signature, ids);
    }
    const series = seriesFor(seenId);
    if (series) seenBySeries.set(series, [...(seenBySeries.get(series) ?? []), seenId]);
  }
  const seenKeys = new Set<string>();
  const items = problems.map(problem => {
    const id = normalizePracticeId(problem.id);
    const reasons: FreshnessReason[] = [];
    const evidence = (sources: ProfileEvidence[] | undefined, match: Match) => {
      for (const source of sources ?? []) {
        if (!reasons.some(reason => reason.problemId === source.problemId && reason.source === source.source && reason.match === match)) {
          reasons.push({ ...source, match });
        }
      }
    };
    evidence(direct.get(id), "exact");
    evidence(allocated.get(id), "assigned");

    const signature = conditionSignature(problem);
    const series = seriesFor(id);
    for (const seenId of signature ? snapshots.get(signature) ?? [] : []) {
      if (seenId !== id) evidence(direct.get(seenId), "exact");
    }
    for (const seenId of series ? seenBySeries.get(series) ?? [] : []) {
      if (seenId !== id) evidence(direct.get(seenId), "template");
    }
    for (const group of equivalentTemplates) {
      if (group.includes(id)) for (const seenId of group) {
        if (seenId !== id) evidence(direct.get(seenId), "template");
      }
    }
    if (id === "FINAL-A08") evidence(direct.get("FINAL-Q05"), "template");
    if (id === "FINAL-READY-A5") {
      const fragments = a5Fragments.map(group => group.flatMap(member => direct.get(member) ?? []));
      const match = fragments.every(records => records.length > 0) ? "template" : "fragment";
      evidence(fragments.flat(), match);
    }
    const status: AssessmentFamiliarity = reasons.some(reason => reason.match === "exact" || reason.match === "template")
      ? "familiar"
      : reasons.length ? "uncertain" : "unseen";
    if (status !== "unseen") seenKeys.add(key(problem.id, problem.version));
    return { id: problem.id, version: problem.version, status, reasons };
  });
  return {
    total: items.length,
    familiar: items.filter(item => item.status === "familiar").length,
    unseen: items.filter(item => item.status === "unseen").length,
    uncertain: items.filter(item => item.status === "uncertain").length,
    items,
    seenKeys: [...seenKeys],
  };
}

function fixedAssessmentIds(blueprint: ExamBlueprint) {
  const ids = blueprint.slots.flatMap(slot => slot.problemIds?.length === 1 ? slot.problemIds : []);
  return ids.length > 0 && ids.length === blueprint.slots.length && new Set(ids).size === ids.length ? ids : undefined;
}

export function fixedAssessmentProblems(blueprint: ExamBlueprint, problems: readonly Problem[]) {
  const ids = fixedAssessmentIds(blueprint);
  if (!ids) return undefined;
  const byId = new Map(problems.map(problem => [problem.id, problem]));
  const available = ids.flatMap(id => {
    const problem = byId.get(id);
    return problem ? [problem] : [];
  });
  return available.length === ids.length ? available : undefined;
}

export function fixedAssessmentOverlap(left: ExamBlueprint, right: ExamBlueprint) {
  const leftIds = fixedAssessmentIds(left);
  const rightIds = fixedAssessmentIds(right);
  return leftIds && rightIds ? leftIds.filter(id => rightIds.includes(id)) : undefined;
}
