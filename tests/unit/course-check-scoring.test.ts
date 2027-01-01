import { expect, test } from "vitest";
import { savings } from "../../src/content/finals/transfer";
import { courseCases } from "../../src/exam/course-cases";
import { courseCheckSummary, examSessionRecords, firstExamMistake, gradeReadyAnswer, hasReadyResponse, readyAnswerComplete } from "../../src/exam/ready-answer";
import { blankProgress, mergeProgress, validProgress, type Draft, type ExamSession } from "../../src/storage/progress";

const choices = courseCases.find(problem => problem.id === "T1-ED-M2")!;
const explanation = courseCases.find(problem => problem.id === "T1-ED-O2")!;
const chain = courseCases.find(problem => problem.id === "T1-ED-N4")!;
const issued = [savings, choices, explanation, chain];
const timestamp = "2026-12-20T18:00:00.000Z";
const session: ExamSession = {
  id: "t1-check",
  problemIds: issued.map(problem => problem.id),
  versions: Object.fromEntries(issued.map(problem => [problem.id, problem.version])),
  courseCheck: true,
  writtenProblemIds: [explanation.id],
  startedAt: timestamp,
  finishedAt: timestamp,
};

function attempt(problem: typeof savings, draft: Draft) {
  return { ...gradeReadyAnswer(problem, draft, "exam"), id: `${session.id}:${problem.id}`, timestamp };
}

const correctRate = () => attempt(savings, {
  selected: [], values: { answer: "0,15" }, units: { answer: "percentage-point" },
});

test("one correct rate difference contributes one of three issued objective points", () => {
  const answers = [correctRate()];
  expect(courseCheckSummary(session, issued, answers)).toMatchObject({
    score: 1 / 3, objectiveEarned: 1, objectiveCount: 3, submittedObjective: 1,
    filled: 1, partial: 0, skipped: 3, total: 4, writtenCount: 1, submittedWritten: 0,
  });
  expect(firstExamMistake(answers)).toBeNull();
  expect(correctRate().stageResults[0].correct).toBe(true);
});

test("blank and text-only submissions create no objective answers", () => {
  const blank = { selected: [], values: {}, workpad: "Пока записал черновой расчёт." };
  expect(hasReadyResponse(savings, blank)).toBe(false);
  expect(hasReadyResponse(explanation, blank)).toBe(false);
  expect(courseCheckSummary(session, issued, [])).toMatchObject({
    filled: 0, skipped: 4, submittedObjective: 0, submittedWritten: 0, objectiveEarned: 0,
  });

  const onlyText = attempt(explanation, { selected: [], values: { reasoning: "Проверить рост дебиторской задолженности." } });
  expect(onlyText.objectiveScore).toBeUndefined();
  expect(onlyText.reasoningStatus).toBe("SUBMITTED_NOT_REVIEWED");
  expect(firstExamMistake([onlyText])).toBeNull();
  expect(courseCheckSummary(session, issued, [onlyText])).toMatchObject({
    filled: 1, skipped: 3, submittedObjective: 0, submittedWritten: 1, objectiveEarned: 0,
  });
});

test("full objective marks leave the unanswered text visible as one skip", () => {
  const records = [
    correctRate(), attempt(choices, { selected: ["a", "c"], values: {} }),
    attempt(chain, { selected: [], values: { f1: "330", f2: "190,14" }, units: { f1: "thousand-rub", f2: "thousand-rub" } }),
  ];
  expect(firstExamMistake(records)).toBeNull();
  expect(courseCheckSummary(session, issued, records)).toMatchObject({
    score: 1, objectiveCount: 3, objectiveEarned: 3, filled: 3, skipped: 1, writtenCount: 1, submittedWritten: 0,
  });
});

test("partial fields retain their weights, and missing input is distinct from a wrong answer", () => {
  const unitOnly = { selected: [], values: {}, units: { answer: "percentage-point" } };
  const numberOnly = { selected: [], values: { answer: "0,15" } };
  expect(hasReadyResponse(savings, unitOnly)).toBe(false);
  expect(hasReadyResponse(savings, numberOnly)).toBe(true);
  expect(readyAnswerComplete(savings, numberOnly)).toBe(false);

  const number = attempt(savings, numberOnly);
  expect(number.stageResults[0].errorCode).toBe("UNIT_REQUIRED");
  const twoStage = attempt(chain, { selected: [], values: { f1: "330" }, units: { f1: "thousand-rub" } });
  const incorrectChoice = attempt(choices, { selected: ["a"], values: {} });
  expect(twoStage.score).toBe(0.5);
  expect(firstExamMistake([number, twoStage])).toBeNull();
  expect(firstExamMistake([number, twoStage, incorrectChoice])?.record.problemId).toBe(choices.id);
  expect(courseCheckSummary(session, issued, [number, twoStage, incorrectChoice])).toMatchObject({
    filled: 1, partial: 2, skipped: 1, objectiveEarned: 0.5, score: 0.5 / 3,
  });

  const wrongUnit = attempt(savings, { values: { answer: "0,15" }, units: { answer: "percent" }, selected: [] });
  expect(firstExamMistake([wrongUnit])?.stage.errorCode).toBe("UNIT_DIMENSION");
  expect(attempt(savings, {
    values: { answer: "0,0015" }, units: { answer: "fraction-point" }, selected: [],
  }).score).toBe(1);
  expect(attempt(chain, {
    values: { f1: "330 000", f2: "190 140" }, units: { f1: "rub", f2: "rub" }, selected: [],
  }).score).toBe(1);
});

test("frozen composition and exact versions survive reload, export and repeated import", () => {
  const first = correctRate();
  const older = { ...first, version: "0.1.0" };
  expect(examSessionRecords(session, [older])).toEqual([]);
  expect(examSessionRecords(session, [{ ...first, id: "another-check:" + savings.id }])).toEqual([]);

  const saved = { ...blankProgress(), exam: session, answers: [first] };
  const serialized: unknown = JSON.parse(JSON.stringify(saved));
  expect(validProgress(serialized)).toBe(true);
  const restored = mergeProgress(blankProgress(), serialized);
  const reimported = mergeProgress(restored, serialized);
  expect(reimported.exam).toEqual(session);
  expect(reimported.answers).toEqual([first]);
  expect(courseCheckSummary(reimported.exam!, [savings], reimported.answers)).toMatchObject({
    score: 1 / 3, objectiveCount: 3, writtenCount: 1, skipped: 3,
  });

  expect(validProgress({ ...saved, exam: { ...session, writtenProblemIds: ["not-issued"] } })).toBe(false);
  expect(validProgress({ ...saved, exam: { ...session, writtenProblemIds: [explanation.id, explanation.id] } })).toBe(false);
  expect(validProgress({ ...saved, exam: { ...session, courseCheck: undefined } })).toBe(false);
});

test("only an exactly reconstructible older composition receives a percentage", () => {
  const earlier = { ...session, writtenProblemIds: undefined };
  const answers = [correctRate()];
  expect(courseCheckSummary(earlier, issued, answers).score).toBe(1 / 3);
  expect(courseCheckSummary(earlier, issued.filter(p => p.id !== explanation.id), answers)).toMatchObject({
    objectiveCount: null, score: null,
  });
});

test("import finishes the same course check even when skipped questions have no records", () => {
  const local = { ...blankProgress(), exam: { ...session, finishedAt: undefined, questionIndex: 2 } };
  const remote = { ...blankProgress(), exam: session, answers: [correctRate()] };
  const merged = mergeProgress(local, remote);
  expect(merged.exam).toMatchObject({ finishedAt: timestamp, questionIndex: 2 });
  expect(validProgress(merged)).toBe(true);
  expect(mergeProgress(merged, remote).answers).toHaveLength(1);
  const other = { ...session, id: "another" };
  expect(mergeProgress(local, { ...remote, exam: other }).exam).toEqual(local.exam);
  const changed = { ...session, versions: { ...session.versions, [savings.id]: "other" } };
  expect(mergeProgress(local, { ...remote, exam: changed }).exam).toEqual(local.exam);
});

test("regular exam recovery requires a matching record for every issued question", () => {
  const exam: ExamSession = { ...session, courseCheck: undefined, writtenProblemIds: undefined };
  const local = { ...blankProgress(), exam: { ...exam, finishedAt: undefined } };
  const remote = { ...blankProgress(), exam, answers: [correctRate()] };
  expect(mergeProgress(local, remote).exam?.finishedAt).toBeUndefined();
  const answers = issued.map(p => attempt(p, { selected: [], values: {} }));
  expect(mergeProgress(local, { ...remote, answers }).exam?.finishedAt).toBe(timestamp);
});
