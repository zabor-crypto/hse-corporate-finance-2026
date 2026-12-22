import { examSkillProvenance } from "../../src/exam/skill-provenance";
import { readyT123Sections } from "../../src/exam/ready-t123-theory";
import { readyT456Sections } from "../../src/exam/ready-t456-theory";
import { gradeReadyAnswer } from "../../src/exam/ready-answer";
import { investmentSupplements } from "../../src/content/textbook/investment-supplements";
import { describe, expect, it } from "vitest";
import { ensureModule, moduleIdFromRoute } from "../../src/runtime";
import { assemblePaper } from "../../src/curriculum/assembly";
import { registryFindings } from "../../src/curriculum/integrity";
import { gradeAttempt } from "../../src/engine/grading/attempt";
import { unitPolicy } from "../../src/engine/grading/units";

const now = "2026-12-14T14:00:00Z";

describe.each(["T1", "T2", "T5", "T6", "FINAL"])("exam candidate %s", moduleId => {
  it("registers lessons, assembles every slot, grades answers and respects prior exposure", async () => {
    const pack = await ensureModule(moduleId);
    expect(registryFindings(pack.registry)).toEqual([]);
    for (const lesson of pack.content.lessons) {
      expect(moduleIdFromRoute("learn", lesson.id)).toBe(moduleId);
      for (const id of lesson.practiceIds ?? []) {
        expect(pack.registry.problems.find(p => p.id === id)?.availability).toBe("available");
      }
    }
    const blueprint = pack.registry.blueprints[0];
    const paper = assemblePaper(pack.registry, blueprint, 44, { seenKeys: [] }, now);
    expect(paper.problemIds).toEqual(pack.content.sampleExamIds);
    for (const problem of pack.content.problems) {
      expect(moduleIdFromRoute("practice", problem.id)).toBe(moduleId);
      if (problem.answerFormat === "free-text") {
        const record = gradeReadyAnswer(problem, { selected: [], values: { reasoning: "Пробное объяснение." } }, "exam");
        expect(record.objectiveScore).toBeUndefined();
        expect(record.stageResults).toEqual([]);
        continue;
      }
      const values = Object.fromEntries(problem.stages.map(s =>
        [s.id, s.expected.toFixed(s.tolerance < 0.001 ? 4 : 2).replace(".", ",")]));
      const units = Object.fromEntries(problem.stages.map(s =>
        [s.id, unitPolicy(s.unit).referenceUnit]));
      const response = { selected: problem.correctOptionIds ?? [], values, units };
      expect(gradeAttempt(problem, response, "exam").score, problem.id).toBe(1);
      const firstStage = problem.stages[0]?.id ?? "selection";
      const wrongResponse = problem.options ? { ...response, selected: [] } : { ...response, values: { ...values, [firstStage]: "9999999" } };
      expect(gradeAttempt(problem, wrongResponse, "exam").score, problem.id).toBeLessThan(1);
    }
    const seenKeys = [`${paper.problemIds[0]}@${paper.versions[paper.problemIds[0]]}`];
    expect(() => assemblePaper(pack.registry, { ...blueprint, unseenPolicy: "require" },
      44, { seenKeys }, now)).toThrow(/Insufficient eligible/);
  });
});

import { examTopics } from "../../src/exam/coverage";

it("keeps all compact routes valid and the distinct exam pools disjoint and retains the former A paper", async () => {
  const final = await ensureModule("FINAL");
  const pools = final.registry.blueprints.map(blueprint =>
    assemblePaper(final.registry, blueprint, 44, { seenKeys: [] }, now).problemIds);
  expect(pools.map(ids => ids.length)).toEqual([8, 8, 7, 6, 9, 9, 9, 9]);
  expect(new Set(pools.flat()).size).toBe(44);
  const active = (id: string) => pools[final.registry.blueprints.findIndex(blueprint => blueprint.id === id)];
  const former = active("FINAL-READY-A");
  const revised = active("FINAL-READY-A-V2");
  expect(former.filter(id => !revised.includes(id))).toEqual(["FINAL-READY-A2"]);
  expect(revised.filter(id => !former.includes(id))).toEqual(["FINAL-READY-A2-V2"]);
  expect(final.registry.blueprints.find(blueprint => blueprint.id === "FINAL-READY-A-V2")?.version).toBe("2.0.0");
  const topicPacks = await Promise.all(examTopics.map(topic => ensureModule(topic.id)));
  expect(new Set(examTopics.map(topic => topic.id)).size).toBe(6);
  const coveredExam = new Set();
  for (const [index, topic] of examTopics.entries()) {
    const pack = topicPacks[index];
    for (const skill of topic.skills) {
      const [lesson, anchor] = skill.reference.split("/");
      const reference = pack.content.lessons.find(item => item.id === lesson);
      expect(reference, skill.reference).toBeDefined();
      if (anchor) expect(reference?.sections.some(item => item.id === anchor) || [investmentSupplements, readyT123Sections, readyT456Sections].some(sections => sections[lesson]?.some(item => item.id === anchor)), skill.reference).toBe(true);
      for (const id of [skill.practice, skill.transfer].filter(Boolean))
        expect(pack.registry.problems.some(item => item.id === id && item.availability === "available"), id).toBe(true);
      for (const id of skill.reserve) {
        expect(pools.flat(), id).toContain(id);
        coveredExam.add(id);
      }
    }
  }
  expect([...coveredExam].sort()).toEqual([...new Set(pools.flat())].sort());
});

it("ties each exam skill to provenance, a valid prerequisite, and a feedback target", () => {
  const ids = new Set(examSkillProvenance.map(skill => skill.id));
  expect(ids.size).toBe(examSkillProvenance.length);
  for (const skill of examSkillProvenance) {
    expect(skill.source, skill.id).toBeTruthy();
    expect(skill.diagnostic, skill.id).toBeTruthy();
    expect(skill.example, skill.id).toBeTruthy();
    expect(skill.requires.every(id => ids.has(id) && id !== skill.id), skill.id).toBe(true);
    expect(skill.officialAnswerStatus).toBe("unavailable");
  }
});
