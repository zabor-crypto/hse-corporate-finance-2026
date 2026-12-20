import { expect, test } from "vitest";
import type { Problem } from "../../src/content/types";
import { courseCases } from "../../src/exam/course-cases";
import { afterStudyStep, courseCheckExposures, courseCheckQuestions, coursePath } from "../../src/exam/course-path";
import { gradeReadyAnswer } from "../../src/exam/ready-answer";
import { assessedStages } from "../../src/engine/grading/attempt";
import { unitPolicy } from "../../src/engine/grading/units";
import { blankProgress } from "../../src/storage/progress";
import t1 from "../../src/runtime/t1-pack";
import t2 from "../../src/runtime/t2-pack";
import t3 from "../../src/runtime/t3-pack";
import t4 from "../../src/runtime/t4-pack";
import t5 from "../../src/runtime/t5-pack";
import t6 from "../../src/runtime/t6-pack";

// Read from the conditions as sets of true statements, including reverse questions.
const truths: Record<string, string> = {
  "T1-CFX-S1":"c", "T1-CFX-S2":"a", "T1-CFX-M1":"bd", "T1-CFX-M2":"bd", "T1-CFX-M3":"abd",
  "T2-CFX-S1":"d", "T2-CFX-S2":"b", "T2-CFX-M1":"bd", "T2-CFX-M2":"bcd", "T2-CFX-M3":"ad",
  "T3-CFX-S1":"b", "T3-CFX-M1":"acd",
  "T4-CFX-S1":"d", "T4-CFX-S2":"b", "T4-CFX-S3":"a", "T4-CFX-M1":"bc", "T4-CFX-M2":"bc", "T4-CFX-M3":"c", "T4-CFX-M4":"ac", "T4-CFX-M5":"bd",
  "T5-CFX-S1":"c", "T5-CFX-S2":"b", "T5-CFX-M1":"bd", "T5-CFX-M2":"bcd", "T5-CFX-M3":"ad",
  "T6-CFX-S1":"a", "T6-CFX-S2":"d", "T6-CFX-M1":"ad", "T6-CFX-M2":"abd", "T6-CFX-M3":"ac",
};

const weights = [1, 1.08, 1.08 ** 2, 1.08 ** 3];
const PVYears = [1, 2, 3, 4, 5].reduce((sum, year) => sum + 1.1 ** -year, 0);
const wacc = (2 * (4 + 1.25 * 8) + 8 * 0.75) / 3;
const bond = (4 * 1.1 + 54) / 1.21;
const bankPv = (shield: number) => (1360 + 260 + (360 + bond * 10) * shield) / (130 + bond);
const npvFlex = 0.6 * (132 / 1.1 - 70) / 1.1 - 18;
const npvRigid = ((132 * 0.6 + 44 * 0.4) / 1.1 - 70) / 1.1 - 18;
// Direct accumulation, cash-flow identities and a common valuation date provide independent values.
const calculations: Record<string, { exact: number[]; wrong: number[] }> = {
  "T1-CFX-N1": { exact: [25 * weights.reduce((a, b) => a + b), 27 * weights.reduce((a, b) => a + b)], wrong: [100,108] },
  "T2-CFX-N1": { exact: [7.2 * 1.04 / .08, (5 * 1.12 ** 2 + 6 * 1.12 + 7.2 + 7.2 * 13) / 1.12 ** 3], wrong: [90,73] },
  "T2-CFX-N2": { exact: [-30,1.3,28.6], wrong: [30,.7,15.4] },
  "T2-CFX-N3": { exact: [1.2,15.6,1.4], wrong: [.6,10.8,6.2] },
  "T2-CFX-N4": { exact: [-25,(1500-200)/100,Math.sqrt(425 - 80)], wrong: [25,17,Math.sqrt(505)] },
  "T3-CFX-N1": { exact: [20 * 15, 30 * (10-20), 90 * 1 - 30 * 2], wrong: [200,300,-30] },
  "T4-CFX-N1": { exact: [(108-75*1.2)/1.2, (108-75)/75*100, 108/(75*1.2)], wrong: [33,20,1.44] },
  "T4-CFX-N2": { exact: [22,37.5,22,1.375], wrong: [12,-25,12,.75] },
  "T4-CFX-N3": { exact: [90+20,104/110,104-110], wrong: [90,104/90,14] },
  "T4-CFX-N4": { exact: [3.6/20*100,7.2/30*100,7.2/(.12*30)], wrong: [24,18,.5] },
  "T4-CFX-N5": { exact: [16/80*100,5+16.8/80*100,1], wrong: [5,25,.8] },
  "T5-CFX-N1": { exact: [(50/PVYears+4.4)/.6], wrong: [50/PVYears] },
  "T5-CFX-N2": { exact: [wacc,35 - .25*(35-20), (31.25*(1+wacc/100)**2+31.25*(1+wacc/100)+36.25)/(1+wacc/100)**3-65], wrong: [14,26.25,9.58] },
  "T5-CFX-N3": { exact: [bond,bankPv(1),bankPv(.75)], wrong: [58,12,10] },
  "T6-CFX-N1": { exact: [144,(144-52+8-4)/3], wrong: [24,48] },
  "T6-CFX-N2": { exact: [npvRigid,npvFlex,12/1.1], wrong: [-18,-18,12] },
};

function numeric(p: Problem, values: number[], mode: "study" | "practice", format: (n: number, id: string) => string) {
  const stages = assessedStages(p, mode);
  return gradeReadyAnswer(p, { selected: [],
    values: Object.fromEntries(stages.map(s => [s.id, format(values[p.stages.indexOf(s)], s.id)])),
    units: Object.fromEntries(stages.map(s => [s.id, unitPolicy(s.unit).referenceUnit])),
  }, mode);
}

for (const p of courseCases.filter(p => p.id.includes("-CFX-"))) {
  test(`${p.id}: independent condition check`, () => {
    if (p.options) {
      const truth = truths[p.id];
      expect(truth).toBeTruthy();
      const key = p.options.filter(o => truth.includes(o.id) !== !!p.selectFalse).map(o => o.id).sort();
      expect(p.correctOptionIds?.slice().sort()).toEqual(key);
      expect(p.options.every(o => o.explanation && (o.statementTrue === undefined || o.statementTrue === truth.includes(o.id)))).toBe(true);
      const subsets = p.type === "single" ? p.options.map(o => [o.id]) :
        Array.from({ length: 16 }, (_, mask) => p.options!.filter((_, i) => mask & 1 << i).map(o => o.id));
      for (const selected of subsets) {
        expect(gradeReadyAnswer(p, { selected, values: {} }, "practice").score)
          .toBe(selected.length === key.length && key.every(id => selected.includes(id)) ? 1 : 0);
      }
    } else if (p.answerFormat) {
      expect(p.reasoning?.rubric).toHaveLength(3);
      expect(p.alternativeMethods).not.toHaveLength(0);
      const submitted = gradeReadyAnswer(p, { selected: [], values: { reasoning: "Мой собственный вывод." } }, "practice");
      const skipped = gradeReadyAnswer(p, { selected: [], values: {} }, "practice");
      expect(submitted.objectiveScore).toBeUndefined();
      expect(submitted.reasoningStatus).toBe("SUBMITTED_NOT_REVIEWED");
      expect(skipped.reasoningStatus).toBe("NOT_SUBMITTED");
    } else {
      const { exact, wrong } = calculations[p.id];
      expect(exact.length).toBe(p.stages.length);
      for (const [i,s] of p.stages.entries()) expect(s.expected).toBeCloseTo(exact[i], 8);
      expect(numeric(p, exact, "study", n => n.toFixed(2)).score).toBe(1);
      expect(numeric(p, exact, "practice", n => n.toFixed(2).replace(".", ",")).score).toBe(1);
      expect(numeric(p, wrong, "study", n => n.toFixed(2)).score).toBe(0);
      expect(numeric(p, exact, "practice", () => "").score).toBe(0);
      expect(numeric(p, exact, "study", n => String(n+0.0050001)).score).toBe(0);
      if (p.id === "T4-CFX-N2") {
        expect(numeric(p, exact, "practice", (n, id) => id === "f4" ? "1,375" : String(n)).score).toBe(1);
        expect(numeric(p, exact, "practice", (n, id) => id === "f4" ? "1,38" : String(n)).score).toBe(1);
        expect(assessedStages(p,"practice").map(s=>s.id)).toEqual(["f2","f3","f4"]);
      }
    }
  });
}

test("course passes through six distinct checks of four formats and then the comprehensive paper", () => {
  const studyIds = new Set<string>();
  for (const [index, { topic, check, lessons }] of coursePath.entries()) {
    const pack = [t1,t2,t3,t4,t5,t6][index];
    const bank = pack.content.problems;
    expect(lessons.every(lesson => pack.content.lessons.some(l => l.id === lesson.id))).toBe(true);
    for (const lesson of lessons) {
      for (const id of lesson.practice) {
        expect(studyIds.has(id), id).toBe(false);
        expect(bank.some(p => p.id === id), id).toBe(true);
        studyIds.add(id);
      }
    }
    const selected = courseCheckQuestions(topic, bank);
    expect(selected).toEqual(check.map(([id]) => id));
    expect(selected.every(id => !id.startsWith("FINAL") && !studyIds.has(id))).toBe(true);
    expect(afterStudyStep(`exam/${topic}/course-check`)?.route).toBe(index < 5 ? `review/${coursePath[index + 1].topic}` : "exam/FINAL/comprehensive");
  }
  expect(studyIds.size).toBe(155);
  expect(coursePath.reduce((count, topic) => count + topic.check.length, 0)).toBe(25);
});

test("topic checks freeze real repeats across editions without treating related operations as repeats", () => {
  const issued = (topic: string, bank: Problem[]) => {
    const ids = new Set<string>(courseCheckQuestions(topic, bank));
    return bank.filter(problem => ids.has(problem.id));
  };
  const t1Check = issued("T1", t1.content.problems);
  const t2Check = issued("T2", t2.content.problems);
  const t3Check = issued("T3", t3.content.problems);
  const viewed = { firstSeenAt: "2026-12-20T12:00:00Z", modes: ["practice" as const], assistanceUsed: false };
  const progress = {
    ...blankProgress(),
    exposures: {
      "T1-Q-EAR@1.0.0": viewed,
      "T1-CFX-O2@1.0.0": viewed,
      "T1-ED-N4@0.9.0": viewed,
      "T2-CFX-N1@0.9.0": { ...viewed, assistanceUsed: true },
      "C3-RF05@1.0.0": viewed,
      "C3-Q10@1.0.0": viewed,
    },
  };
  expect(courseCheckExposures(t1Check, progress).sort()).toEqual([
    `T1-ED-O2@${t1Check.find(problem => problem.id === "T1-ED-O2")?.version}`,
    `T1-ED-N4@${t1Check.find(problem => problem.id === "T1-ED-N4")?.version}`,
  ].sort());
  expect(courseCheckExposures(t2Check, progress)).toEqual([
    `T2-CFX-N1@${t2Check.find(problem => problem.id === "T2-CFX-N1")?.version}`,
  ]);
  expect(courseCheckExposures(t3Check, progress)).toEqual([]);
  expect(courseCheckQuestions("T1", t1.content.problems)).not.toContain("T1-Q-TAIL");
});
