import { describe, expect, it } from "vitest";
import type { Problem } from "../../src/content/types";
import type { ExamBlueprint } from "../../src/curriculum/types";
import { assessmentFreshness, fixedAssessmentOverlap, fixedAssessmentProblems } from "../../src/exam/assessment-freshness";
import { gradeReadyAnswer } from "../../src/exam/ready-answer";
import final from "../../src/runtime/final-pack";
import t1 from "../../src/runtime/t1-pack";
import t2 from "../../src/runtime/t2-pack";
import t3 from "../../src/runtime/t3-pack";
import { blankProgress, type Draft, type ExamSession, type Progress } from "../../src/storage/progress";

const bank = [t1, t2, t3, final].flatMap(pack => pack.content.problems);
const problem = (id: string) => bank.find(p => p.id === id)!;
const blueprint = (id: string) => final.registry.blueprints.find(p => p.id === id)!;
const timestamp = "2026-12-21T10:00:00.000Z";
const exposure = { firstSeenAt: timestamp, modes: ["practice" as const], assistanceUsed: false };
const response: Draft = { selected: [], values: { answer: "12" } };
function profileSeen(...ids: string[]): Progress {
  return { ...blankProgress(), exposures: Object.fromEntries(ids.map(id => [`${id}@previous`, exposure])) };
}
function session(ids: string[], seenProblemIds: string[] = []): ExamSession {
  return {
    id: "fixed-legacy-session",
    startedAt: timestamp,
    problemIds: ids,
    versions: Object.fromEntries(ids.map(id => [id, "old"])),
    seenProblemIds,
  };
}

describe("freshness within the available synthetic profile", () => {
  it("uses current and historical views, assistance, aliases, attempts and real drafts", () => {
    const view = problem("FINAL-READY-A1");
    const helped = problem("FINAL-READY-B1");
    const alias = problem("T2-CP-02");
    const examDraft = problem("FINAL-READY-A3");
    const attempt = problem("FINAL-READY-B3");
    const fresh = problem("FINAL-READY-B4");
    const data: Progress = {
      ...blankProgress(),
      exposures: {
        [`${view.id}@previous`]: exposure,
        [`${helped.id}@any-other-version`]: { ...exposure, assistanceUsed: true },
      },
      drafts: {
        "study:T2-ED-N2@legacy": response,
        [`exam:old-session:${examDraft.id}@old`]: response,
        [`practice:${fresh.id}@old`]: { selected: [], values: { answer: "" } },
      },
      answers: [gradeReadyAnswer({ ...attempt, version: "old" }, response, "practice")],
    };
    const report = assessmentFreshness([view, helped, alias, examDraft, attempt, fresh], data);
    expect(report).toMatchObject({ total: 6, familiar: 5, uncertain: 0, unseen: 1 });
    expect(report.items.map(item => item.reasons[0]?.source)).toEqual(["view", "help", "draft", "draft", "answer", undefined]);
    expect(report.items[2].reasons[0]).toEqual({ source: "draft", problemId: "T2-ED-N2", match: "exact" });
    expect(report.seenKeys).toEqual([view, helped, alias, examDraft, attempt].map(p => `${p.id}@${p.version}`));
  });

  it("separates unconfirmed assigned slots from historical evidence of a view", () => {
    const [allocated, viewed, untouched] = ["FINAL-READY-A1", "FINAL-READY-A3", "FINAL-READY-A4"].map(problem);
    const associated = session([allocated.id, viewed.id], [`${viewed.id}@historical`]);
    const data = { ...blankProgress(), archives: [{
      kind: "import",
      snapshot: { ...blankProgress(), archives: [{ kind: "exam-session", session: associated }] },
    }] };
    const report = assessmentFreshness([allocated, viewed, untouched], data);
    expect(report).toMatchObject({ familiar: 1, unseen: 1, uncertain: 1 });
    expect(report.items[0]).toMatchObject({ status: "uncertain", reasons: [
      { problemId: allocated.id, source: "previous-assignment", match: "assigned" },
    ] });
    expect(report.items[1].reasons).toContainEqual({ problemId: viewed.id, source: "saved-seen-list", match: "exact" });
    expect(assessmentFreshness([allocated], { ...blankProgress(), exam: associated }).uncertain).toBe(1);
  });

  it("uses recoverable draft journals, prior archive bytes and help routes without counting an empty placeholder", () => {
    const [journal, preserved, help, fresh] = ["FINAL-READY-B1", "FINAL-READY-B2", "FINAL-READY-B3", "FINAL-READY-B4"].map(problem);
    const data: Progress = {
      ...blankProgress(),
      returnContext: { route: "learn/T2-03/s2", problemId: help.id },
      archives: [
        {
          kind: "preserved-draft-journals",
          journals: [
            { raw: JSON.stringify({ entries: [{ key: `practice:${journal.id}@1`, draft: response }] }) },
            { raw: "{unreadable" },
          ],
        },
        { kind: "preserved-storage-bytes", raw: JSON.stringify(profileSeen(preserved.id)) },
        { kind: "draft-journal-recovery", previousDrafts: { [`practice:${fresh.id}@1`]: { values: {}, selected: [] } } },
      ],
    };
    const report = assessmentFreshness([journal, preserved, help, fresh], data);
    expect(report).toMatchObject({ familiar: 3, uncertain: 0, unseen: 1 });
    expect(report.items.map(item => item.reasons[0]?.source)).toEqual(["draft", "view", "help", undefined]);
  });

  it("finds exactly copied conditions in snapshots even when the current known bank omits the old ID", () => {
    const original = problem("FINAL-READY-A5");
    const historical: Problem = {
      ...original, id: "PAST-COPY", version: "old", title: "Историческое название",
      options: original.options?.slice().reverse(),
    };
    const different: Problem = {
      ...original, id: "INDEPENDENT-TRANSFER", prompt: original.prompt + " Долг погашается ежегодно.",
    };
    const answers = [gradeReadyAnswer(historical, { selected: ["a"], values: {} }, "practice")];
    const report = assessmentFreshness([original, different], { ...blankProgress(), answers });
    expect(report).toMatchObject({ familiar: 1, unseen: 1, uncertain: 0 });
    expect(report.items[0].reasons).toContainEqual({ problemId: historical.id, match: "exact", source: "answer" });
  });

  it("distinguishes a reviewed whole template, a known skill, a numeric seed and a new item", () => {
    const ids = ["FINAL-READY-A2", "FINAL-READY-A3", "FINAL-READY-B1", "FINAL-READY-B3", "T3-V-NWC-1"];
    const data = profileSeen("T2-Q-READY-CREDIT", "T2-EXT-07", "T1-EXT-01", "T2-READY-SCENARIO-BETA", "T3-Q23");
    const report = assessmentFreshness(ids.map(problem), data, bank);
    expect(report.items.map(item => item.status)).toEqual(["familiar", "unseen", "unseen", "unseen", "familiar"]);
    expect(report.items[0].reasons).toContainEqual({ problemId: "T2-Q-READY-CREDIT", match: "template", source: "view" });
    expect(report.items[4].reasons).toContainEqual({ problemId: "T3-Q23", match: "template", source: "view" });
    expect(report.items[4].reasons.some(reason => reason.match === "exact")).toBe(false);
  });

  it("counts the historical compound A5 as a template only after all three covered decisions", () => {
    const old = problem("FINAL-READY-A5");
    const partial = assessmentFreshness([old], profileSeen("T2-ED-M1"));
    expect(partial).toMatchObject({ familiar: 0, unseen: 0, uncertain: 1 });
    expect(partial.items[0].reasons).toEqual([{ problemId: "T2-ED-M1", match: "fragment", source: "view" }]);
    const full = assessmentFreshness([old], profileSeen("T2-ED-M1", "T2-CFX-M1", "T2-CP-03"));
    expect(full).toMatchObject({ familiar: 1, unseen: 0, uncertain: 0 });
    expect(full.items[0].reasons.map(reason => reason.match)).toEqual(["template", "template", "template"]);
    expect(assessmentFreshness([old], profileSeen("T2-EXT-04")).unseen).toBe(1);
  });
});

describe("actual fixed form composition", () => {
  it("returns the reviewed ordered questions, excludes unavailable slots and preserves historical overlap", () => {
    const oldA = blueprint("FINAL-READY-A");
    const legacyA2 = oldA.slots.map(slot => slot.id === "FINAL-READY-A2" ?
      { ...slot, id: "FINAL-READY-A2-V2", problemIds: ["FINAL-READY-A2-V2"] } : slot);
    const legacyV2 = { ...oldA, id: "FINAL-READY-A-V2", slots: legacyA2 };
    expect(fixedAssessmentOverlap(oldA, legacyV2)).toHaveLength(8);
    const counts: [string, number][] = [["FINAL-FINALS-REHEARSAL", 8], ["FINAL-READY-A-V2", 9], ["FINAL-READY-B", 9]];
    const exams = counts.flatMap(([id, count]) => {
      const fixed = fixedAssessmentProblems(blueprint(id), bank)!;
      expect(fixed).toHaveLength(count);
      return fixed.map(item => item.id);
    });
    expect(new Set(exams).size).toBe(26);
    expect(fixedAssessmentProblems(oldA, bank.filter(p => p.id !== "FINAL-READY-A3"))).toBeUndefined();
    const variable: ExamBlueprint = { ...oldA, slots: [
      { ...oldA.slots[0], problemIds: ["FINAL-READY-A1", "FINAL-READY-A2"] },
    ] };
    expect(fixedAssessmentProblems(variable, bank)).toBeUndefined();
    expect(fixedAssessmentOverlap(variable, oldA)).toBeUndefined();
  });
});
