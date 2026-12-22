import { expect, test } from "vitest";
import finalPack from "../../src/runtime/final-pack";
import { content, registry } from "../../src/runtime/t3-data";
import { assessmentFreshness, fixedAssessmentOverlap, fixedAssessmentProblems } from "../../src/exam/assessment-freshness";
import { priorDividendWording } from "../../src/exam/dividend-payment-wording";
import { lessonFlows, getTopicFlow } from "../../src/exam/lesson-flow";
import { blankProgress } from "../../src/storage/progress";

test("active fixed papers add four verified transfers and freeze original compositions", () => {
  const form = (id: string) => finalPack.registry.blueprints.find(blueprint => blueprint.id === id)!;
  const original = form("FINAL-FINALS-REHEARSAL");
  const extensive = form("FINAL-FINALS-REHEARSAL-V2");
  const historicalA = form("FINAL-READY-A");
  const previousA = form("FINAL-READY-A-V2");
  const activeA = form("FINAL-READY-A-V3");
  expect(fixedAssessmentOverlap(original, extensive)).toHaveLength(7);
  expect(fixedAssessmentOverlap(historicalA, previousA)).toHaveLength(8);
  expect(fixedAssessmentOverlap(previousA, activeA)).toHaveLength(6);
  const parts = [extensive, activeA, form("FINAL-READY-B")].map(blueprint =>
    fixedAssessmentProblems(blueprint, finalPack.content.problems)!);
  expect(parts.map(part => part.length)).toEqual([8, 9, 9]);
  const ids = parts.flat().map(problem => problem.id);
  expect(new Set(ids).size).toBe(26);
  expect(ids.slice(7, 8)).toEqual(["FINAL-A08-V2"]);
  expect(ids.filter(id => /FINAL-READY-A[458]-V2/.test(id))).toHaveLength(3);

  const progress = blankProgress();
  const lessonIds = lessonFlows.flatMap(lesson => lesson.practiceIds);
  const checkIds = lessonFlows.flatMap(lesson => getTopicFlow(lesson.topic)?.checkIds ?? []);
  progress.exposures = Object.fromEntries([...new Set([...lessonIds, ...checkIds])].map(id =>
    [`${id}@1.0.0`, { firstSeenAt: "2026-12-21T00:00:00Z", assistanceUsed: false, modes: ["practice"] }]));
  const novelty = parts.map(part => {
    const result = assessmentFreshness(part, progress);
    for (const problem of part) progress.exposures![`${problem.id}@${problem.version}`] = {
      firstSeenAt: "2026-12-21T00:00:00Z", assistanceUsed: false, modes: ["exam"],
    };
    return result.unseen;
  });
  expect(novelty).toEqual([8, 9, 9]);
});

test("new dividend wording leaves the prior question and existing option keys readable", () => {
  const current = content.problems.find(problem => problem.id === "C3-T02")!;
  const previous = priorDividendWording(current, "1.0.0");
  expect(current.version).toBe("1.1.0");
  expect(current.prompt).toContain("непосредственно до объявления и после выплаты");
  expect(previous?.version).toBe("1.0.0");
  expect(previous?.prompt).toContain("Компания выплатила обычные дивиденды");
  expect(previous?.independent?.prompt).toBe(previous?.prompt);
  expect(previous?.options).toEqual(current.options);
  expect(current.correctOptionIds).toEqual(["a", "d"]);
  const blueprint = registry.blueprints.find(blueprint => blueprint.id === "C3-THEORY-40")!;
  expect(blueprint.version).toBe("1.1.0");
  expect(blueprint.eligiblePool).toContainEqual({ problemId: "C3-T02", version: "1.1.0" });
});
