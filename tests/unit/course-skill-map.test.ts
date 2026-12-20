import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { buildErrorLog, remedyRouteFor } from "../../src/curriculum/errors";
import { unitPolicy } from "../../src/engine/grading/units";
import { coverageFor } from "../../src/exam/coverage";
import { enrichCourseLesson } from "../../src/exam/course-lessons";
import { courseProgram } from "../../src/exam/course-program";
import { freeTextReviewNotes } from "../../src/exam/free-text-review-notes";
import { nextPractice, practiceHistory, practiceIndex } from "../../src/exam/next-practice";
import { gradeReadyAnswer, isFreeTextProblem } from "../../src/exam/ready-answer";
import { stageWorkedCalculation } from "../../src/exam/stage-worked-calculations";
import { answerFeedback } from "../../src/pedagogy/feedback";
import final from "../../src/runtime/final-pack";
import t1 from "../../src/runtime/t1-pack";
import t2 from "../../src/runtime/t2-pack";
import t3 from "../../src/runtime/t3-pack";
import t4 from "../../src/runtime/t4-pack";
import t5 from "../../src/runtime/t5-pack";
import t6 from "../../src/runtime/t6-pack";
import { blankProgress, type Progress } from "../../src/storage/progress";
import { FreeTextEditor, FreeTextFeedback } from "../../src/views/exam/ReadyAnswer";

const packs = [t1, t2, t3, t4, t5, t6, final];
const problemIndex = new Map(packs.flatMap(pack => pack.content.problems
  .map(problem => [problem.id, { problem, registry: pack.registry }] as const)));

const exposure = (assistanceUsed = false) => ({
  firstSeenAt: "2026-12-20T00:00:00.000Z",
  assistanceUsed,
  modes: ["practice" as const],
});

test("all 180 course settings have skill, actual version, matching family and an explanation", () => {
  const ids = courseProgram.flatMap(topic => [
    ...topic.lessons.flatMap(lesson => [...lesson.practice]),
    ...topic.check.map(([id]) => id),
  ]);
  expect(new Set(ids).size).toBe(180);
  for (const id of ids) {
    const found = problemIndex.get(id)!;
    const entry = practiceIndex.find(item => item.id === id);
    const node = found.registry.problems.find(item => item.id === id);
    const stages = found.problem.options ? ["selection"] : found.problem.stages.map(stage => stage.id);
    expect(coverageFor(id).length, id).toBeGreaterThan(0);
    expect(entry?.version, id).toBe(found.problem.version);
    expect(entry?.family, id).toBe(node?.familyId);
    for (const stage of stages) {
      const route = remedyRouteFor(id, found.registry, found.problem, stage);
      expect(route, `${id}/${stage}`).toMatch(/^learn\/T[1-6]-\d{2}\/.+/);
    }
  }
});

test.each([
  ["C3-Q06", "selection", "T3-04/conditional-and-transfer", "T3-Q10"],
  ["T3-Q29", "selection", "T3-08/diagnose-time", "C3-RF05"],
  ["C3-Q11", "mix-impact", "T3-10/actual-mix", "T3-CFX-N1"],
] as const)("%s journals a wrong %s and suggests targeted practice", (id, stage, reference, followUp) => {
  const { problem, registry } = problemIndex.get(id)!;
  const draft = problem.options
    ? { values: {}, selected: [problem.options.find(option => !problem.correctOptionIds!.includes(option.id))!.id] }
    : {
          values: Object.fromEntries(problem.stages.map(item => [item.id, String(item.expected * (item.id === stage ? -1 : 1))])),
          units: Object.fromEntries(problem.stages.map(item => [item.id, unitPolicy(item.unit).referenceUnit])),
          selected: [],
        };
  const answer = gradeReadyAnswer(problem, draft, "exam");
  const progress = { ...blankProgress(), answers: [answer] };
  expect(answer.stageResults.find(result => !result.correct)?.id).toBe(stage);
  expect(remedyRouteFor(id, registry, problem, stage)).toBe(`learn/${reference}`);
  expect(buildErrorLog(progress, registry)).toEqual([
    expect.objectContaining({ problemId: id, stageId: stage, theoryRoute: `learn/${reference}`, provenance: "CURRENT_VERSION" }),
  ]);
  expect(nextPractice(practiceIndex, progress)).toMatchObject({ id: followUp, reason: "repair" });
  expect(nextPractice(practiceIndex, { ...progress, exposures: { [`${followUp}@1.0.0`]: exposure() } })?.id)
    .not.toBe(followUp);
});

test("control questions stay out of automatic practice, including the last repeat and assisted EAR", () => {
  const entry = practiceIndex.find(item => item.id === "T1-Q-EAR-SAVINGS")!;
  const data = blankProgress();
  const source = { afterHelp: true, fromId: "T1-Q-EAR" };
  expect(nextPractice(practiceIndex, data, source)?.id).not.toBe(entry.id);
  expect(nextPractice([entry], data)).toBeNull();
  expect(nextPractice([entry], data, { preferredId: entry.id })).toMatchObject({ reason: "choice" });
});

test("FCFF and variance errors say which line or baseline to verify", () => {
  const cashFlows = problemIndex.get("C3-Q06")!.problem;
  const variance = problemIndex.get("C3-Q11")!.problem;
  expect(answerFeedback(cashFlows, "selection", "SET").firstStep).toContain("CapEx");
  expect(answerFeedback(variance, "volume-impact", "VALUE").firstStep).toContain("50/50");
  expect(answerFeedback(variance, "mix-impact", "VALUE").firstStep).toContain("одинаковым общим количеством");
  expect(answerFeedback(variance, "volume-impact", "UNIT_MISSING").firstStep).toContain("единицу");
});

test("partially indexed T4 case needs recorded help or explicit selection", () => {
  const data = blankProgress();
  const origin = practiceIndex.find(entry => entry.id === "T4-CFX-N5")!;
  const target = practiceIndex.find(entry => entry.id === "T4-CFX-O2")!;
  const index = [origin, target];
  const source = { fromId: origin.id, afterHelp: true };
  expect(nextPractice(index, data, source)).toBeNull();
  expect(nextPractice(index, data, { ...source, preferredId: target.id })).toMatchObject({ id: target.id, reason: "choice" });
  const helped = { ...data, exposures: { [`${origin.id}@${origin.version}`]: exposure(true) } };
  expect(nextPractice(index, helped, source)).toMatchObject({ id: target.id, reason: "transfer" });
});

test("the D02 route deliberately uses a fresh dividend schedule once, then records the opened version", () => {
  const diag = problemIndex.get("FINAL-D02")!.problem;
  const origin = practiceIndex.find(entry => entry.id === "T2-Q-GORDON")!;
  const target = practiceIndex.find(entry => entry.id === "T2-CFX-N1")!;
  const index = [origin, target];
  const data: Progress = {
    ...blankProgress(),
    answers: [gradeReadyAnswer(diag, { values: {}, selected: [] }, "exam")],
    learningPath: { scenario: "diagnostic", route: `practice/${origin.id}` },
    exposures: { [`${origin.id}@${origin.version}`]: exposure(true) },
  };
  const source = { fromId: origin.id, afterHelp: true };
  expect(nextPractice(index, data, source)).toMatchObject({ id: target.id, reason: "transfer" });
  const seen = { ...data, exposures: { ...data.exposures, [`${target.id}@${target.version}`]: exposure() } };
  expect(practiceHistory(index, seen).seen).toContain(target.id);
  expect(nextPractice(index, seen, source)?.reason).not.toBe("transfer");
});

test("all 21 open course questions show an example, criteria, a typical mistake and an alternative after submission", () => {
  const ids = courseProgram.flatMap(topic => [
    ...topic.lessons.flatMap(lesson => [...lesson.practice]),
    ...topic.check.map(([id]) => id),
  ]);
  const questions = ids.map(id => problemIndex.get(id)!.problem).filter(isFreeTextProblem);
  expect(questions).toHaveLength(21);
  for (const p of questions) {
    const draft = { values: { reasoning: "Не знаю" }, selected: [] };
    const record = gradeReadyAnswer(p, draft, "practice");
    const notes = freeTextReviewNotes[`${p.id}@${p.version}`];
    const html = renderToStaticMarkup(createElement(FreeTextFeedback, {
      record, data: blankProgress(), update: () => undefined,
    }));
    expect(record.reasoningStatus, p.id).toBe("SUBMITTED_NOT_REVIEWED");
    expect(html, p.id).toContain("Пример содержательного объяснения");
    expect(html, p.id).toContain("Критерии самопроверки");
    expect(html, p.id).toContain(notes?.mistake ?? p.commonErrors[0].message);
    expect(html, p.id).toContain(notes?.alternative ?? p.alternativeMethods[0]);
    const editor = renderToStaticMarkup(createElement(FreeTextEditor, { p, draft, onChange: () => undefined }));
    expect(editor, p.id).not.toContain(p.reasoning?.sampleAnswer);
  }
});

test("numeric review omits redundant stage references and supplies actual missing calculations", () => {
  const withReference = [...problemIndex.values()].flatMap(({ problem }) => problem.stages
    .filter(stage => stage.solution === "Подстановка приведена в разборе.")
    .map(stage => ({ problem, stage, calculation: stageWorkedCalculation(problem, stage) })));
  expect(withReference).toHaveLength(75);
  const supplied = withReference.filter(item => item.calculation);
  expect(supplied.map(({ problem, stage }) => `${problem.id}/${stage.id}`)).toEqual([
    "T2-CFX-N1/f2", "T2-CFX-N3/f3", "T4-CFX-N4/f2", "T5-CFX-N2/f3",
    "T6-CFX-N2/f1", "T6-CFX-N2/f2", "T6-CFX-N2/f3",
  ]);
  for (const { calculation, problem } of withReference) {
    expect(calculation, problem.id).not.toBe("Подстановка приведена в разборе.");
    if (!calculation) expect(problem.solution.some(text => /\d/.test(text)), problem.id).toBe(true);
  }
});

test("the one-payment and conditional perpetual examples are correct, with a distinct T5 recall", () => {
  const t4Lesson = enrichCourseLesson(t4.content.lessons.find(lesson => lesson.id === "T4-02")!);
  const one = t4Lesson.sections.find(section => section.id === "present-value")!.examples!.at(-1)!;
  const perpetual = t4Lesson.sections.find(section => section.id === "tail-and-payback")!.examples!.at(-1)!;
  expect(one.steps.join(" ")).toContain("16 млн ₽");
  expect(one.steps.join(" ")).toContain("50%");
  expect(one.steps.join(" ")).toContain("1,20");
  expect([120 / 1.25 - 80, 120 / 80 - 1, 120 / 1.25 / 80]).toEqual([16, 0.5, 1.2]);
  const flow = (40 - 20 - 10) * 0.8 + 10;
  expect(flow).toBe(18);
  expect([flow / 0.20 - 80, flow / 80, flow / 0.20 / 80]).toEqual([10, 0.225, 1.125]);
  expect(perpetual.inputs).toContain("условный бессрочный");
  expect(perpetual.steps.join(" ")).toContain("22,5%");
  expect(perpetual.steps.join(" ")).toContain("1,125");
  const recall = enrichCourseLesson(t5.content.lessons.find(lesson => lesson.id === "T5-01")!)
    .sections.find(section => section.id === "s1")!.recall!.at(-1)!;
  const pvFactor = 1 / 1.1 + 1 / 1.1 ** 2;
  const threshold = (42 / pvFactor - (21 - (5 + 21) * 0.8)) / (0.75 * 0.8);
  expect(threshold).toBeCloseTo(40, 9);
  expect(recall.question).toContain("42 млн ₽");
  expect(recall.answer).toContain("S = 40 млн ₽");
});
