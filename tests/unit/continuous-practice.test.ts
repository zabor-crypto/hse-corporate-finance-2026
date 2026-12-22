import { describe, expect, test } from "vitest";
import { continuousCases } from "../../src/exam/continuous-cases";
import { nextPractice, practiceIndex, practiceIndicators } from "../../src/exam/next-practice";
import { c3ChoiceOrder, orderForDisplay } from "../../src/exam/theory-choice-order";
import { blankProgress, type AnswerRecord } from "../../src/storage/progress";
import { gradeReadyAnswer } from "../../src/exam/ready-answer";
import { unitPolicy } from "../../src/engine/grading/units";
import t1 from "../../src/runtime/t1-pack";
import t2 from "../../src/runtime/t2-pack";
import t3 from "../../src/runtime/t3-pack";
import t4 from "../../src/runtime/t4-pack";
import t5 from "../../src/runtime/t5-pack";
import t6 from "../../src/runtime/t6-pack";
import final from "../../src/runtime/final-pack";

const packs = [t1,t2,t3,t4,t5,t6,final];
const open = practiceIndex.filter(entry => entry.skills.some(skill => skill.role !== "reserve"));
const byId = new Map(packs.flatMap(pack => pack.registry.problems.map(problem => [problem.id, problem] as const)));

function answer(problemId: string, score: number, stamp = 1, options: Partial<AnswerRecord> = {}): AnswerRecord {
  return {
    id: `${problemId}:${stamp}`, problemId, version: byId.get(problemId)!.version, mode: "practice",
    timestamp: new Date(stamp * 1000).toISOString(),
    stageResults: [], userResponse: { values: {}, selected: [] }, score,
    errorCodes: [], verificationStatus: "CONTENT_REVIEWED", problemSnapshot: {},
    assessmentContext: { form: "independent", seenBefore: false, assistanceUsed: false, firstIndependentAttempt: true },
    ...options,
  };
}
const exposure = { firstSeenAt: "2026-12-20T00:00:00.000Z", assistanceUsed: false, modes: ["practice" as const] };

describe("compact practice index", () => {
  test("the editorial bank matches the inventory and every candidate can be selected in its route", () => {
    expect(byId.size).toBe(357);
    expect(packs.filter(pack => pack.id !== "FINAL").flatMap(pack => pack.registry.problems)
      .filter(node => node.availability === "available")).toHaveLength(313);
    expect(new Set(open.map(entry => entry.id)).size).toBe(216);
    for (const entry of practiceIndex) {
      const node = byId.get(entry.id)!;
      expect(node.version, entry.id).toBe(entry.version);
      expect(node.familyId, entry.id).toBe(entry.family);
      expect(node.availability, entry.id).toBe("available");
      expect(!!node.answerFormat, entry.id).toBe(!!entry.written);
    }
    for (const item of open) {
      const exposures = Object.fromEntries(open.filter(entry => entry.id !== item.id)
        .map(entry => [`${entry.id}@${entry.version}`, exposure]));
      const data = { ...blankProgress(), exposures };
      if (item.courseCheck || item.id === "T4-CFX-O2") {
        expect(nextPractice(practiceIndex, data)?.id).not.toBe(item.id);
        expect(nextPractice(practiceIndex, data, { preferredId: item.id })?.id).toBe(item.id);
      } else {
        expect(nextPractice(practiceIndex, data)?.id).toBe(item.id);
      }
    }
    const format = (ids: string[]) => ids.reduce((count, id) => {
      const node = byId.get(id)!;
      const key = node.answerFormat ? 2 : node.kind === "single" ? 0 : node.kind === "multi" ? 1 :
        // Independent formats use the authored list, where guided steps differ.
        ((packs.flatMap(pack => pack.content.problems).find(p => p.id === id)?.independent?.stageIds.length ?? node.stageIds.length) === 1 ? 3 : 4);
      count[key]++;
      return count;
    }, [0,0,0,0,0]);
    expect(format([...byId.keys()].filter(id => !final.registry.problems.some(node => node.id === id)))).toEqual([47,72,27,40,127]);
    expect(format(open.map(item => item.id))).toEqual([37,42,27,35,75]);
  });

  test.each([
    ["FINAL-D01", "T1-Q-TAIL"], ["FINAL-D02", "T2-Q-GORDON"], ["FINAL-D03", "T3-Q05"],
    ["FINAL-D04", "T4-A05"], ["FINAL-D05", "T5-Q-SHIELD"], ["FINAL-D06", "T6-Q-TV"],
  ])("%s prioritizes the authored companion %s", (wrong, correct) => {
    const history = { ...blankProgress(), answers: [answer(wrong, 0, 1, { mode: "exam" })] };
    expect(nextPractice(practiceIndex, history)).toMatchObject({ id: correct, reason: "repair" });
  });

  test("an answered diagnostic error takes priority over skipped questions in the same paper", () => {
    const mode = "exam";
    const answers = [answer("FINAL-D02", 0, 2, { mode, userResponse: { values: {}, selected: ["early"] } }),
      answer("FINAL-D06", 0, 2, { mode })];
    expect(nextPractice(practiceIndex, { ...blankProgress(), answers })).toMatchObject({ id: "T2-Q-GORDON", reason: "repair" });
  });

  test("assisted EAR has a contextual comparison and the general queue keeps control questions fresh", () => {
    const attempt = answer("T1-Q-EAR", 1, 2, {
      userResponse: { values: { answer: "19.56" }, selected: [] },
      assessmentContext: { form: "independent", seenBefore: true, assistanceUsed: true, firstIndependentAttempt: false },
    });
    const data = { ...blankProgress(), answers: [attempt] };
    expect(nextPractice(practiceIndex, data)).toMatchObject({ id: "T1-CFX-S2", reason: "transfer" });
    expect(nextPractice(practiceIndex, data, { fromId: attempt.problemId, afterHelp: true })).toMatchObject({ id: "T1-CFX-S2", reason: "transfer" });
    data.answers.push(answer("T1-CFX-S2", 1, 3));
    expect(nextPractice(practiceIndex, data)?.reason).not.toBe("transfer");
  });

  test("unfinished drafts precede topic choice and repair, older versions remain exposures", () => {
    const history = { ...blankProgress(), answers: [answer("FINAL-D02", 0, 1, { mode: "exam" })],
      drafts: { "practice:T1-Q-TAIL@1.0.0": { values: { answer: "18" }, selected: [] } },
    };
    expect(nextPractice(practiceIndex, history, { preferredId: "T1-Q-EAR" })).toMatchObject({ id: "T1-Q-TAIL", reason: "draft" });
    expect(nextPractice(practiceIndex, blankProgress(), { preferredId: "T2-Q-GORDON" })).toMatchObject({ id: "T2-Q-GORDON", reason: "choice" });
    const legacy = answer("T1-Q-EAR", 0, 1, { version: "0.9.0" });
    expect(nextPractice(practiceIndex, { ...blankProgress(), answers: [legacy] })?.id).not.toBe("T1-Q-EAR");
  });

  test("corrected FCFF leads to the first distinct new conditions, then the next transfer; exhausted banks repeat explicitly", () => {
    const history = { ...blankProgress(), answers: [answer("T3-Q07", 1)] };
    expect(nextPractice(practiceIndex, history, { fromId: "T3-Q07", afterHelp: true })).toMatchObject({ id: "C3-Q04", reason: "transfer" });
    history.answers.push(answer("C3-Q04", 1, 2));
    expect(nextPractice(practiceIndex, history, { fromId: "C3-Q04", afterHelp: true })).toMatchObject({ id: "T3-Q10", reason: "transfer" });
    const exhausted = { ...history, exposures: Object.fromEntries(open.map(entry => [`${entry.id}@${entry.version}`, exposure])) };
    expect(nextPractice(practiceIndex, exhausted, { fromId: "T3-Q07" })).toMatchObject({ reason: "repeat" });
    expect(nextPractice(practiceIndex, blankProgress(), { preferredId: "FINAL-READY-A1" })?.id).not.toBe("FINAL-READY-A1");
  });

  test("first clean success survives a later assisted error and earlier incompatible import", () => {
    const independent = answer("T1-Q-TAIL", 1, 5);
    const assisted = answer("T1-Q-TAIL", 0, 9, { assessmentContext: { form: "independent", seenBefore: true, assistanceUsed: true, firstIndependentAttempt: false } });
    const old = answer("T1-Q-TAIL", 0, 1, { version: "0.9.0" });
    const results = { ...blankProgress(), answers: [assisted, independent, old] };
    expect(practiceIndicators(practiceIndex, results)).toMatchObject({ passed: 1, lastPassed: 0, objective: 40 });
    expect(practiceIndicators(practiceIndex, { ...results, answers: [old, independent] }).lastPassed).toBe(1);
  });
});

describe("independent condition checks for author practice", () => {
  const r = 1.1;
  const f = 1.02;
  const growthNpv = (rate: number) => -100 + 20 / (1 + rate) + (50 + 12 / (rate - 0.02)) / (1 + rate) ** 2;
  const bondPrice = (rate: number) => (7 * (1 + rate) ** 2 + 7 * (1 + rate) + 107) / (1 + rate) ** 3;
  const values: Record<string, { correct: number[]; wrong: number[] }> = {
    "T1-CP-01": { correct: [(18 * r ** 3 + 22 * r ** 2 + 44) / r ** 3], wrong: [18 / r + 22 / r + 44 / r ** 3] },
    "T1-CP-02": { correct: [(175 - 45) * f ** 5 / (1 + f + f ** 2 + f ** 3)], wrong: [(175 - 45) * f ** 4 / (1 + f + f ** 2 + f ** 3)] },
    "T1-CP-03": { correct: [20], wrong: [(1.728 - 1) * 100 / 3] },
    "T2-CP-01": { correct: [5], wrong: [7] },
    "T2-CP-02": { correct: [Math.sqrt((100 + 100 + 400 - 20 ** 2 / 3) / 2)], wrong: [Math.sqrt((100 + 100 + 400 - 20 ** 2 / 3) / 3)] },
    "T4-CP-01": { correct: [60,118, (118 + 42 * r - 108 * r ** 2) / r ** 2], wrong: [80,110,20.2231404959] },
    "T4-CP-02": { correct: [growthNpv(0.1), (50 * r + 50 + 150) / (100 * r ** 2 + 30 * r), 19.45],
      wrong: [growthNpv(0.1) - 150 / r ** 2, (20 * r + 50 + 150) / (100 * r ** 2), 30] },
    "T5-CP-01": { correct: [121 / r ** 2, 40, (24 + 7.5) / 250 * 100], wrong: [121, 121/271*100, 13.6] },
  };
  const options: Record<string, { correct: string[]; wrong: string[] }> = {
    "T1-CP-04": { correct: ["first","value","rate"], wrong: ["first","value","divide"] },
    "T6-CP-01": { correct: ["diverges"], wrong: ["negative"] },
  };
  for (const problem of continuousCases) {
    test(problem.id, () => {
      const choice = options[problem.id];
      if (choice) {
        expect(gradeReadyAnswer(problem, { selected: choice.correct, values: {} }, "practice").score).toBe(1);
        expect(gradeReadyAnswer(problem, { selected: choice.wrong, values: {} }, "practice").score).toBe(0);
      } else if (problem.answerFormat) {
        for (const reasoning of ["Названы все предпосылки, приведены два независимых сценария.", "Чисел нет."]) {
          const record = gradeReadyAnswer(problem, { selected: [], values: { reasoning } }, "practice");
          expect(record.stageResults).toEqual([]);
          expect(record.objectiveScore).toBeUndefined();
          expect(record.reasoningStatus).toBe("SUBMITTED_NOT_REVIEWED");
        }
      } else {
        const nums = values[problem.id];
        for (const [scores, expected] of [[nums.correct,1],[nums.wrong,0]] as const) {
          const fields = Object.fromEntries(problem.stages.map((s,i) => [s.id, scores[i].toFixed(2).replace(".",",")]));
          const units = Object.fromEntries(problem.stages.map(s => [s.id, unitPolicy(s.unit).referenceUnit]));
          expect(gradeReadyAnswer(problem, {selected:[], values: fields, units}, "practice").score).toBe(expected);
        }
      }
    });
  }
  test("root substitution and sign bounds, with a single rate-dependent tail", () => {
    expect(1.2 ** 3).toBeCloseTo(1.728);
    expect(bondPrice(0.04998759829)).toBeCloseTo(105.45, 8);
    expect(bondPrice(0.03)).toBeGreaterThan(105.45);
    expect(bondPrice(0.08)).toBeLessThan(105.45);
    expect(growthNpv(0.05)).toBeGreaterThan(0);
    expect(growthNpv(0.5)).toBeLessThan(0);
    expect(growthNpv(0.19445903154364632)).toBeCloseTo(0,8);
  });
});

test("new C3 layouts cap every fixed position strategy at eight and preserve the old option keys", () => {
  const problems = t3.content.problems.filter(p => /^C3-T\d+$/.test(p.id));
  for (const seed of ["initial-session", "another-session", "third-session"]) {
    const order = c3ChoiceOrder(problems, seed);
    expect(c3ChoiceOrder(problems, seed)).toEqual(order);
    const counts = { single: new Map<string,number>(), multi: new Map<string,number>() };
    for (const problem of problems) {
      const options = orderForDisplay(problem, order[problem.id]).options!;
      expect(orderForDisplay(problem)).toBe(problem);
      expect(options.map(item => item.id).sort()).toEqual(problem.options!.map(item => item.id).sort());
      const form = problem.type === "single" ? "single" : "multi";
      const key = options.flatMap((option,i)=>problem.correctOptionIds!.includes(option.id)?[i]:[]).join(",");
      counts[form].set(key, (counts[form].get(key) ?? 0) + 1);
    }
    expect([...counts.single.values()].sort()).toEqual([2,2,3,3]);
    expect([...counts.multi.values()].sort()).toEqual([5,5,5,5,5,5]);
  }
  expect(c3ChoiceOrder(problems, "a")).not.toEqual(c3ChoiceOrder(problems, "b"));
});
