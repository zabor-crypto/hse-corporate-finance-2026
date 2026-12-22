import { describe, expect, it } from "vitest";
import type { Problem } from "../../src/content/types";
import { assessedStages } from "../../src/engine/grading/attempt";
import { courseAliases, courseProgram } from "../../src/exam/course-program";
import {
  allCourseLessonsComplete, getLessonFlow, getPracticeFlow, getTopicFlow, isCourseCheckPractice, lessonFlowForPractice,
  lessonFlows, nextLessonFlow, normalizePracticeId, practiceScopeFor, practiceVariantSeries,
  resolvePracticeFlow,
} from "../../src/exam/lesson-flow";
import { gradeReadyAnswer, isFreeTextProblem } from "../../src/exam/ready-answer";
import final from "../../src/runtime/final-pack";
import t1 from "../../src/runtime/t1-pack";
import t2 from "../../src/runtime/t2-pack";
import t3 from "../../src/runtime/t3-pack";
import t4 from "../../src/runtime/t4-pack";
import t5 from "../../src/runtime/t5-pack";
import t6 from "../../src/runtime/t6-pack";
import { taskCount } from "../../src/pedagogy/russian-count";
import { isSupportContext, isSupportTransition } from "../../src/pedagogy/return-context";
import { blankProgress, draftKey, type AnswerRecord, type Draft } from "../../src/storage/progress";

const packs = [t1, t2, t3, t4, t5, t6];
const banks = new Map(packs.map(pack => [
  pack.id, pack.content.problems.filter(problem => pack.registry.problems.some(
    node => node.id === problem.id && node.version === problem.version && node.availability === "available",
  )),
]));
const available = (topic: string) => banks.get(topic)!;
const problems = new Map(packs.flatMap(pack => available(pack.id).map(problem => [problem.id, problem] as const)));
const bank = (id: string) => problems.get(id)!;
const draftFor = (problem: Problem): Draft => ({
  selected: problem.correctOptionIds ?? [],
  values: isFreeTextProblem(problem) ? { reasoning: "Синтетический ответ." } :
    Object.fromEntries(assessedStages(problem, "practice").map(stage => [stage.id, String(stage.expected)])),
  units: Object.fromEntries(assessedStages(problem, "practice").map(stage => [stage.id, stage.unit])),
});
const attempt = (id: string) => {
  const problem = bank(id);
  return gradeReadyAnswer(problem, draftFor(problem), "practice");
};

describe("one ordered lesson map", () => {
  it("covers the available thematic bank exactly once and preserves core, check and FINAL boundaries", () => {
    expect(lessonFlows).toHaveLength(26);
    expect(lessonFlows.flatMap(lesson => lesson.coreIds)).toHaveLength(155);
    expect(lessonFlows.flatMap(lesson => lesson.extraIds)).toHaveLength(133);
    expect(lessonFlows.flatMap(lesson => lesson.practiceIds)).toHaveLength(288);
    const allChecks = courseProgram.flatMap(topic => topic.check.map(([id]) => id));
    expect(allChecks).toHaveLength(25);
    const thematic = [...lessonFlows.flatMap(lesson => lesson.practiceIds), ...allChecks];
    expect(new Set(thematic).size).toBe(313);
    expect(thematic.sort()).toEqual([...problems.keys()].sort());
    expect(final.content.problems).toHaveLength(44);
    for (const problem of final.content.problems) expect(lessonFlowForPractice(problem.id)).toBeUndefined();
    for (const [topicIndex, expected] of [20, 36, 131, 46, 30, 25].entries()) {
      const topic = courseProgram[topicIndex];
      const flow = getTopicFlow(topic.topic)!;
      expect(flow.practiceIds).toHaveLength(expected);
      expect(flow.checkIds).toEqual(topic.check.map(([id]) => id));
      expect(flow.lessons.map(lesson => lesson.id)).toEqual(topic.lessons.map(lesson => lesson.id));
      for (const lesson of flow.lessons) {
        expect(lesson.practiceIds.every(id => available(topic.topic).some(problem => problem.id === id))).toBe(true);
        expect(lesson.title).toBe(packs[topicIndex].content.lessons.find(item => item.id === lesson.id)?.title);
      }
    }
  });

  it("requires full submissions for unread lessons and keeps the two queues distinct", () => {
    const onePerLesson = lessonFlows.map(lesson => attempt(lesson.coreIds[0]));
    expect(allCourseLessonsComplete({ ...blankProgress(), answers: onePerLesson }, false)).toBe(false);
    const core = lessonFlows.flatMap(lesson => lesson.coreIds.map(attempt));
    expect(allCourseLessonsComplete({ ...blankProgress(), answers: core }, false)).toBe(true);
    expect(allCourseLessonsComplete({ ...blankProgress(), answers: core }, true)).toBe(false);
    const full = lessonFlows.flatMap(lesson => lesson.practiceIds.map(attempt));
    expect(allCourseLessonsComplete({ ...blankProgress(), answers: full }, true)).toBe(true);
    const incomplete = full.map(answer => answer.problemId === "T3-V-NWC-7" ?
      { ...answer, userResponse: { selected: [], values: {}, units: {} } } : answer);
    expect(allCourseLessonsComplete({ ...blankProgress(), answers: incomplete }, true)).toBe(false);
    const emptyLegacy = { ...blankProgress(), answers: core.map((answer, index) => index === 0
      ? { ...answer, mode: "exam" as const } : answer) };
    expect(allCourseLessonsComplete(emptyLegacy, false)).toBe(false);
  });

  it("preserves full check reference returns and inflects task counts in Russian", () => {
    const state = { route: "exam/T2/course-check/full", problemId: "T2-CP-01", targetRoute: "sheets/FINAL/sheet-1", scrollY: 250 };
    expect(isSupportTransition(state, state.route, state.targetRoute)).toBe(true);
    expect(isSupportContext({ ...state, targetRoute: "learn/T2-01/credit" }, "learn/T2-01/credit")).toBe(true);
    expect(isSupportContext({ ...state, route: state.route + "/typo" }, state.targetRoute)).toBe(false);
    expect([1,2,3,4,5,11,12,13,14,21].map(taskCount)).toEqual([
      "1 задание","2 задания","3 задания","4 задания","5 заданий",
      "11 заданий","12 заданий","13 заданий","14 заданий","21 задание",
    ]);
  });

  it("follows the reviewed T2-03 order and keeps separate bank and teaching homes", () => {
    expect(getLessonFlow("T2-03")?.practiceIds).toEqual([
      "T2-ED-S3", "T2-CP-02", "T2-Q-VOL", "T2-CFX-M1", "T2-CFX-S2", "T2-ED-M4",
      "T2-ED-M1", "T2-CFX-N4", "T2-Q-CAPM", "T2-ED-O3", "T2-CFX-M2", "T2-CFX-N2",
      "T2-READY-SCENARIO-BETA", "T2-EXT-03", "T2-EXT-04", "T2-EXT-05",
    ]);
    expect(getTopicFlow("T2")?.lessons.map(lesson => lesson.practiceIds.length)).toEqual([11, 9, 16]);
    expect(lessonFlowForPractice("T4-CP-02")?.id).toBe("T4-03");
    expect(bank("T4-CP-02").lessonId).toBe("T4-02");
    expect(lessonFlowForPractice("T4-CFX-O2")?.id).toBe("T4-05");
    expect(lessonFlowForPractice("C3-C01")?.id).toBe("T3-08");
    expect(lessonFlowForPractice("T2-CFX-N1")).toBeUndefined();
    expect(isCourseCheckPractice("T2-CFX-N1")).toBe(true);
    expect(nextLessonFlow("T2-03")?.id).toBe("T3-01");
  });

  it("keeps each T3 numerical series local and at the end of its lesson", () => {
    for (const [series, lessonId] of [["NWC", "T3-04"], ["LIQ", "T3-07"], ["RET", "T3-08"], ["DDM", "T3-09"]]) {
      const expected = Array.from({ length: 8 }, (_, seed) => `T3-V-${series}-${seed}`);
      expect(getLessonFlow(lessonId)?.practiceIds.slice(-8)).toEqual(expected);
      for (const id of expected) {
        expect(bank(id).transfer?.seed).toBe(Number(id.at(-1)));
        expect(practiceVariantSeries(id)).toBe(series);
      }
    }
    expect(practiceVariantSeries("T3-Q23")).toBeUndefined();
  });

  it("validates lesson or topic context, canonical aliases and reserved links", () => {
    for (const [alias, canonical] of Object.entries(courseAliases)) {
      expect(normalizePracticeId(alias)).toBe(canonical);
      expect(lessonFlowForPractice(alias)).toBe(lessonFlowForPractice(canonical));
      expect(isCourseCheckPractice(alias)).toBe(isCourseCheckPractice(canonical));
      expect(problems.has(canonical)).toBe(true);
    }
    expect(practiceScopeFor("T2-ED-N2")).toBe("T2-03");
    expect(practiceScopeFor("T2-ED-S3", "T2")).toBe("T2");
    expect(practiceScopeFor("T2-ED-S3", "T2-01")).toBe("T2-03");
    expect(practiceScopeFor("T2-ED-S3", "T4")).toBe("T2-03");
    expect(practiceScopeFor("T2-ED-M2", "T2")).toBeUndefined();
    expect(practiceScopeFor("unknown", "T2")).toBeUndefined();
    expect(getPracticeFlow("FINAL")).toBeUndefined();
  });
});

describe("ordered practice resolution", () => {
  it("keeps all 288 direct entries in scope against foreign failures, drafts, and prior history", () => {
    let checked = 0;
    for (const lesson of lessonFlows) {
      const foreignId = lesson.topic === "T4" ? "T2-CP-02" : "T4-CP-02";
      const foreign = bank(foreignId);
      const unrelatedWrong = { ...attempt(foreignId), score: 0, objectiveScore: 0 };
      const data = {
        ...blankProgress(),
        drafts: { [draftKey("practice", foreign.id, foreign.version)]: draftFor(foreign) },
        answers: [unrelatedWrong],
      };
      const input = { scope: lesson.id, problems: available(lesson.topic), data };
      expect(resolvePracticeFlow(input)?.nextId).toBe(lesson.practiceIds[0]);
      const allAnswers = lesson.practiceIds.map(attempt);
      for (const [index, currentId] of lesson.practiceIds.entries()) {
        const expected = lesson.practiceIds[index + 1];
        const prefix = allAnswers.slice(0, index + 1);
        const withPast = { ...data, answers: [unrelatedWrong, ...prefix] };
        const direct = resolvePracticeFlow({ ...input, currentId });
        expect(direct?.position).toBe(index + 1);
        expect(direct?.scope).toBe(practiceScopeFor(currentId));
        expect(direct?.scope).toBe(practiceScopeFor(currentId, lesson.id));
        expect(direct?.nextId).toBe(expected ?? lesson.practiceIds[0]);
        expect(resolvePracticeFlow({ ...input, currentId, data: withPast })?.nextId).toBe(expected);
        const afterHelp = { ...withPast, answers: withPast.answers.map(answer =>
          answer.problemId === currentId ? { ...answer, mode: "study" as const, userResponse: {
            ...answer.userResponse, assistanceUsed: true, ...draftFor(bank(currentId)),
          } } : answer,
        ) };
        expect(resolvePracticeFlow({ ...input, currentId, resume: true, data: afterHelp })?.nextId).toBe(expected);
        const replay = { ...withPast, answers: [...withPast.answers, ...prefix.slice(-1)] };
        const repeated = resolvePracticeFlow({ ...input, currentId, data: replay });
        expect(repeated?.stats.completed).toBe(prefix.length);
        expect(repeated?.nextId).toBe(expected);
        const exhausted = resolvePracticeFlow({ ...input, currentId, data: { ...data, answers: allAnswers } });
        expect(exhausted?.remainingIds).toEqual([]);
        expect(exhausted?.nextId).toBeUndefined();
        checked++;
      }
    }
    expect(checked).toBe(288);
  });

  it("can resume a current local draft at entry and skips deferred tasks without counting them", () => {
    const lesson = getLessonFlow("T2-03")!;
    const first = bank("T2-ED-S3"), second = bank("T2-CP-02"), fifth = bank(lesson.practiceIds[4]);
    const data = {
      ...blankProgress(),
      drafts: {
        [draftKey("practice", second.id, second.version)]: draftFor(second),
        [draftKey("study", fifth.id, fifth.version)]: draftFor(fifth),
        [draftKey("practice", first.id, "old")]: draftFor(first),
      },
    };
    const input = { scope: lesson.id, problems: available(lesson.topic), data };
    expect(resolvePracticeFlow(input)?.nextId).toBe(first.id);
    expect(resolvePracticeFlow({ ...input, resume: true })).toMatchObject({ nextId: fifth.id, resumeId: fifth.id, resumeMode: "study" });
    expect(resolvePracticeFlow({ ...input, currentId: first.id, resume: true })?.nextId).toBe(second.id);
    const incomplete = resolvePracticeFlow({ ...input, currentId: first.id, deferredIds: [second.id] });
    expect(incomplete?.nextId).toBe("T2-Q-VOL");
    expect(incomplete?.deferredIds).toEqual([second.id]);
    expect(incomplete?.stats).toMatchObject({ total: 16, submitted: 0, completed: 0 });
  });

  it("requires complete fields and current versions while counting an authentic wrong attempt as submitted", () => {
    const problem = bank("T2-READY-SCENARIO-BETA");
    const stage = problem.stages[0];
    const partial = gradeReadyAnswer(problem, { selected: [], values: { [stage.id]: "999" }, units: { [stage.id]: stage.unit } }, "practice");
    const wrong = gradeReadyAnswer(problem, {
      ...draftFor(problem),
      values: Object.fromEntries(problem.stages.map(item => [item.id, "999"])),
    }, "practice");
    const empty = gradeReadyAnswer(problem, { selected: [], values: {}, workpad: "Комментарий" }, "practice");
    const base = { scope: "T2-03", problems: available("T2") };
    const flow = (answers: AnswerRecord[]) =>
      resolvePracticeFlow({ ...base, data: { ...blankProgress(), answers } })!;
    expect(flow([empty, { ...wrong, version: "old" }]).stats).toMatchObject({ submitted: 0, completed: 0, partial: 0 });
    expect(flow([partial]).stats).toMatchObject({ submitted: 1, completed: 0, partial: 1, correct: 0 });
    expect(flow([wrong, partial]).stats).toMatchObject({ submitted: 1, completed: 1, partial: 0, correct: 0 });
    const older = { ...wrong, userResponse: { ...wrong.userResponse, units: undefined }, unitsStatus: "LEGACY_NOT_ASSESSED" as const };
    expect(flow([older]).stats).toMatchObject({ completed: 1 });
  });

  it("only suggests available questions and passes deliberately from one lesson to another in topic mode", () => {
    const all = available("T2");
    const lastOfFirst = getLessonFlow("T2-01")!.practiceIds.at(-1)!;
    const queue = getTopicFlow("T2")!.practiceIds;
    const data = { ...blankProgress(), answers: queue.slice(0, 11).map(attempt) };
    expect(resolvePracticeFlow({ scope: "T2-01", data, problems: all, currentId: lastOfFirst })?.nextId).toBeUndefined();
    expect(resolvePracticeFlow({ scope: "T2", data, problems: all, currentId: lastOfFirst })?.nextId).toBe("T2-CFX-S1");
    expect(resolvePracticeFlow({ scope: "T2", data, problems: all, currentId: "T2-CFX-N1" })).toBeUndefined();
    expect(resolvePracticeFlow({ scope: "T2-02", data, problems: all.filter(p => p.id !== "T2-CFX-S1") })?.nextId).toBe("T2-ED-N3");
  });
});
