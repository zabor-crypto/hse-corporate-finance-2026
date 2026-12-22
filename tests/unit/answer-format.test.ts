import { expect, it } from "vitest";
import { gradeWithUnits, unitPolicy } from "../../src/engine/grading/units";
import { calculationShowsAnswer, formatStageAnswer } from "../../src/pedagogy/answer-format";
import { getProblemLabel } from "../../src/pedagogy/problem-labels";
import final from "../../src/runtime/final-pack";
import t1 from "../../src/runtime/t1-pack";
import t2 from "../../src/runtime/t2-pack";
import t3 from "../../src/runtime/t3-pack";
import t4 from "../../src/runtime/t4-pack";
import t5 from "../../src/runtime/t5-pack";
import t6 from "../../src/runtime/t6-pack";

const problems = [t1, t2, t3, t4, t5, t6, final].flatMap(pack =>
  pack.content.problems.filter(problem => pack.registry.problems.some(node =>
    node.id === problem.id && node.version === problem.version && node.availability === "available",
  )),
);

it("displays all 755 reviewed numeric fields as values the real grader accepts", () => {
  let fields = 0;
  for (const problem of problems) {
    for (const stage of problem.stages) {
      fields++;
      const response = formatStageAnswer(problem.id, stage);
      const grade = gradeWithUnits({
        response,
        responseUnit: unitPolicy(stage.unit).referenceUnit,
        expected: stage.expected,
        referenceUnit: stage.unit,
        tolerance: stage.tolerance,
      });
      expect(grade.correct, `${problem.id}@${problem.version}/${stage.id}: ${response} ${stage.unit}`).toBe(true);
      expect(response).not.toContain(".");
    }
  }
  expect(fields).toBe(755);
});

it("honors authored precision and keeps other answers free of binary rounding noise", () => {
  const answers = (id: string) => problems.find(problem => problem.id === id)!.stages.map(stage => formatStageAnswer(id, stage));
  expect(answers("T2-READY-SCENARIO-BETA")).toEqual(["1,1755", "68,05"]);
  expect(answers("T5-CP-01")).toEqual(["100", "40,00", "12,60"]);
  expect(answers("FINAL-B03")).toEqual(["18,00", "24,00"]);
  expect(answers("T2-Q-CAPM")).toEqual(["14,8"]);
  expect(formatStageAnswer("example", { id: "answer", expected: -0.001, tolerance: 0.005 })).toBe("0,00");
});

it("recognizes a visible worked result without mistaking a coincident input for an answer", () => {
  expect(calculationShowsAnswer("r = 5% + 9,8 п.п. = 14,8%.", "14,8", "%")).toBe(true);
  expect(calculationShowsAnswer("В условии 14,8%. Вычислить требуемую ставку.", "14,8", "%")).toBe(false);
  expect(calculationShowsAnswer("Получаем x = −2,60 млн ₽.", "-2,60", "млн ₽")).toBe(true);
});

it("keeps distinct display names for the three T2 tasks and the risk exercise", () => {
  const labels = [
    ["T2-ED-S3", "Доходность за два года"],
    ["T2-ED-O3", "Волатильность акции и бета"],
    ["T2-ED-N3", "Ценовая и полная доходность"],
    ["T2-CP-02", "Риск по трём месячным доходностям"],
  ];
  for (const [id, label] of labels) {
    expect(getProblemLabel(problems.find(problem => problem.id === id)!)).toBe(label);
  }
});
