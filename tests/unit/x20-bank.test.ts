import { describe, expect, it } from "vitest";
import { renderToString } from "katex";
import { validPaperSnapshot } from "../../src/curriculum/assembly";
import { gradeWithUnits, unitPolicy } from "../../src/engine/grading/units";
import { gradeReadyAnswer, isFreeTextProblem, readyObjectiveSummary } from "../../src/exam/ready-answer";
import { x20Paper, x20Papers, x20RouteFromBlueprint, x20Rules, x20SheetBlock, x20Snapshot, x20SubstitutionLatex, isX20ProblemId } from "../../src/exam/x20-bank";
import bank from "../../src/exam/x20-bank.json";
import type { Problem } from "../../src/content/types";
import { blankProgress, validProgress, type Draft } from "../../src/storage/progress";
import { ensureModule } from "../../src/runtime";

function fullDraft(problem: Problem): Draft {
  return {
    selected: problem.correctOptionIds ?? [],
    values: isFreeTextProblem(problem) ? { reasoning: "Синтетический свободный ответ" } :
      Object.fromEntries(problem.stages.map(stage => [stage.id,
        stage.expected.toFixed(stage.unit === "шт." ? 0 : 2).replace(".", ",")])),
    units: Object.fromEntries(problem.stages.map(stage => [stage.id, unitPolicy(stage.unit).referenceUnit])),
  };
}

const emptyDraft: Draft = { values: {}, selected: [] };
const topics = ["T1", "T2", "T3", "T4", "T5", "T6"];

describe("X20 fixed papers and full source fidelity", () => {
  it("retains all 200 unique tasks, exact content, 201 numeric fields and ten fixed orders", () => {
    expect(x20Papers).toHaveLength(10);
    expect(x20Rules).toEqual(bank.rules);
    const ids = new Set<string>();
    const prompts = new Set<string>();
    const counts = { single: 0, multi: 0, open: 0, numeric: 0, fields: 0 };
    x20Papers.forEach((paper, paperIndex) => {
      const original = bank.papers[paperIndex];
      expect(paper.id).toBe(original.id);
      expect(paper.title).toBe(original.title);
      expect(paper.problems).toHaveLength(20);
      expect(paper.blueprint.id).toBe(original.id);
      expect(paper.blueprint.slots.map(slot => slot.problemIds)).toEqual(original.items.map(item => [item.id]));
      expect(new Set(paper.problems.map(p => p.x20.sheetBlock)).size).toBe(20);
      expect([...new Set(paper.problems.slice(0, 10).map(p => p.x20.topic))].sort()).toEqual(topics);
      expect([...new Set(paper.problems.slice(10).map(p => p.x20.topic))].sort()).toEqual(topics);
      const paperNumber = String(paperIndex + 1).padStart(2, "0");
      expect(x20Paper(paperNumber)).toBe(paper);
      expect(x20RouteFromBlueprint(paper.id)).toBe(`exam/FINAL/x20/${paperNumber}`);
      paper.problems.forEach((problem, itemIndex) => {
        const source = original.items[itemIndex];
        expect(ids.has(problem.id)).toBe(false);
        expect(prompts.has(problem.prompt)).toBe(false);
        ids.add(problem.id);
        prompts.add(problem.prompt);
        expect(isX20ProblemId(problem.id)).toBe(true);
        expect(problem.id).toBe(source.id);
        expect(problem.version).toBe(source.version);
        expect(problem.prompt).toBe(source.prompt);
        expect(problem.lessonId).toBe(source.lessonId);
        expect(problem.x20).toEqual({
          paperId: paper.id,
          number: itemIndex + 1,
          topic: source.topic,
          sheetBlock: source.sheetBlock,
        });
        expect(x20SheetBlock(problem.id)).toBe(source.sheetBlock);
        switch (source.kind) {
          case "single":
          case "multi":
            counts[source.kind]++;
            expect(itemIndex).toBeLessThan(10);
            expect(problem.type).toBe(source.kind);
            expect(problem.correctOptionIds).toEqual(source.correct);
            expect(problem.options).toEqual(source.options?.map(option => ({
              id: option.id,
              label: option.text,
              explanation: option.explanation,
            })));
            expect(problem.stages).toHaveLength(0);
            break;
          case "open":
            counts.open++;
            expect(itemIndex).toBeLessThan(10);
            expect(problem.reasoning).toEqual({
              prompt: source.prompt,
              rubric: source.rubric,
              sampleAnswer: source.sample,
            });
            expect(isFreeTextProblem(problem)).toBe(true);
            expect(problem.stages).toHaveLength(0);
            break;
          case "numeric":
            counts.numeric++;
            expect(itemIndex).toBeGreaterThanOrEqual(10);
            expect(problem.solution).toEqual([source.explanation]);
            counts.fields += problem.stages.length;
            expect(problem.type).toBe("numeric");
            expect(problem.stages.map(stage => ({
              id: stage.id,
              label: stage.label,
              unit: stage.unit,
              answer: stage.expected,
              absTolerance: stage.tolerance,
              substitution: stage.solution,
              weight: stage.weight,
            }))).toEqual(source.fields?.map(field => ({
              ...field,
              weight: 1 / source.fields!.length,
            })));
            break;
        }
      });
      const snapshot = x20Snapshot(paper, 17, "2026-12-27T12:00:00Z");
      expect(validPaperSnapshot(snapshot)).toBe(true);
      expect(snapshot.problemIds).toEqual(original.items.map(item => item.id));
      expect(snapshot.versions).toEqual(Object.fromEntries(original.items.map(item => [item.id, item.version])));
    });
    expect(ids.size).toBe(200);
    expect(prompts.size).toBe(200);
    expect(counts).toEqual({ single: 40, multi: 40, open: 20, numeric: 100, fields: 201 });
    expect(x20Paper("11")).toBeUndefined();
    expect(x20RouteFromBlueprint("FINAL-READY-A")).toBeUndefined();
    expect(isX20ProblemId("FINAL-READY-A11")).toBe(false);
  });

  it("all review lessons are published and the X20 bank stays outside ordinary registries", async () => {
    const packs = await Promise.all([...topics, "FINAL"].map(ensureModule));
    const lessonIds = new Set(packs.flatMap(pack => pack.registry.lessons
      .filter(lesson => lesson.reviewStatus === "PUBLISHED" && lesson.availability === "available")
      .map(lesson => lesson.id)));
    for (const paper of x20Papers) for (const problem of paper.problems) {
      expect(lessonIds.has(problem.lessonId), problem.id).toBe(true);
      expect(problem.x20.sheetBlock).toBeGreaterThanOrEqual(1);
      expect(problem.x20.sheetBlock).toBeLessThanOrEqual(38);
    }
    for (const pack of packs) {
      expect(pack.content.problems.some(problem => isX20ProblemId(problem.id))).toBe(false);
      expect(pack.registry.problems.some(problem => isX20ProblemId(problem.id))).toBe(false);
      expect(pack.registry.blueprints.some(blueprint => x20Papers.some(paper => paper.id === blueprint.id))).toBe(false);
    }
  });

  it("all full papers grade 18 objective points with only two manual rubrics and valid snapshots", () => {
    for (const paper of x20Papers) {
      const records = paper.problems.map(problem => gradeReadyAnswer(problem, fullDraft(problem), "exam"));
      expect(readyObjectiveSummary(records)).toEqual({
        score: 1, objectiveCount: 18, freeCount: 2, submittedFreeCount: 2,
      });
      expect(records.slice(0, 10).reduce((sum, record) => sum + record.score, 0)).toBe(8);
      expect(records.slice(10).reduce((sum, record) => sum + record.score, 0)).toBe(10);
      expect(validProgress({ ...blankProgress(), answers: records })).toBe(true);
      const empty = paper.problems.map(problem => gradeReadyAnswer(problem, emptyDraft, "exam"));
      expect(readyObjectiveSummary(empty)).toEqual({
        score: 0, objectiveCount: 18, freeCount: 2, submittedFreeCount: 0,
      });
    }
  });

  it("keeps independent numeric fields equally weighted and choice grading all-or-nothing", () => {
    const paper = x20Papers[0];
    const numeric = paper.problems.find(problem => problem.stages.length === 2)!;
    const draft = fullDraft(numeric);
    const partialDraft = {
      ...draft,
      values: { ...draft.values, [numeric.stages[1].id]: "" },
    };
    const partial = gradeReadyAnswer(numeric, partialDraft, "exam");
    expect(partial.score).toBe(0.5);
    expect(partial.stageResults[1].correct).toBe(false);
    const multi = paper.problems.find(problem => problem.type === "multi")!;
    const wrong = multi.options!.find(option => !multi.correctOptionIds!.includes(option.id))!;
    expect(gradeReadyAnswer(multi, { ...emptyDraft, selected: [...multi.correctOptionIds!, wrong.id] }, "exam").score).toBe(0);
    expect(gradeReadyAnswer(multi, { ...emptyDraft, selected: multi.correctOptionIds!.slice(0, 1) }, "exam").score).toBe(0);
    const written = paper.problems.find(isFreeTextProblem)!;
    expect(gradeReadyAnswer(written, fullDraft(written), "exam").objectiveScore).toBeUndefined();
    expect(gradeReadyAnswer(written, fullDraft(written), "exam").score).toBe(0);
  });

  it("renders all 201 author substitutions in KaTeX, with safe fallback for unknown text", () => {
    const stages = x20Papers.flatMap(paper => paper.problems.flatMap(problem => problem.stages));
    expect(stages).toHaveLength(201);
    for (const stage of stages) {
      const latex = x20SubstitutionLatex(stage.solution);
      expect(latex, stage.solution).toBeDefined();
      expect(() => renderToString(latex!, { throwOnError: true, strict: false })).not.toThrow();
    }
    expect(x20SubstitutionLatex("√(1,6 × 0,75)")).toBe("\\sqrt{1{,}6\\times 0{,}75}");
    expect(x20SubstitutionLatex("1,1^12")).toBe("1{,}1^{12}");
    expect(x20SubstitutionLatex("2^")).toBeUndefined();
    expect(x20SubstitutionLatex("\\href{https://example.org}{x}")).toBeUndefined();
  });
});

describe("X20 numeric reference units and absolute tolerances", () => {
  it("keeps newly supported labels fixed and keeps existing dimensions unchanged", () => {
    for (const [label, id] of [["безразм.", "dimensionless"], ["шт.", "piece"], ["млн акций", "million-shares"], ["дн.", "day"]]) {
      expect(unitPolicy(label).referenceUnit).toBe(id);
      expect(unitPolicy(label).acceptedUnits).toEqual([id]);
      expect(gradeWithUnits({ response: "2", responseUnit: "rub", expected: 2, referenceUnit: label, tolerance: 0.005 }).correct).toBe(false);
      expect(gradeWithUnits({ response: "2", responseUnit: id, expected: 2, referenceUnit: label, tolerance: 0.005 }).correct).toBe(true);
    }
    expect(unitPolicy("млн ₽").acceptedUnits).toEqual(["rub", "thousand-rub", "million-rub"]);
    expect(unitPolicy("%").acceptedUnits).toEqual(["fraction", "percent"]);
    expect(unitPolicy("п.п.").acceptedUnits).toEqual(["percentage-point", "fraction-point"]);
    expect(unitPolicy("раз").acceptedUnits).toEqual(["multiple", "ratio-fraction", "ratio-percent"]);
  });

  it("accepts decimal commas, inclusive signed tolerance and zero, but rejects blank, NaN, Infinity and out-of-bounds", () => {
    const grade = (response: string, responseUnit: string, expected: number, referenceUnit: string, tolerance = 0.00500000001) =>
      gradeWithUnits({ response, responseUnit, expected, referenceUnit, tolerance }).correct;
    expect(grade("12,005", "percent", 12, "%")).toBe(true);
    expect(grade("12.0051", "percent", 12, "%")).toBe(false);
    expect(grade("0,12", "fraction", 12, "%")).toBe(true);
    expect(grade("−21,005", "million-rub", -21, "млн ₽")).toBe(true);
    expect(grade("-21.0051", "million-rub", -21, "млн ₽")).toBe(false);
    expect(grade("0", "million-rub", 0, "млн ₽")).toBe(true);
    expect(grade("", "million-rub", 0, "млн ₽")).toBe(false);
    expect(grade("NaN", "million-rub", 0, "млн ₽")).toBe(false);
    expect(grade("Infinity", "million-rub", 0, "млн ₽")).toBe(false);
    expect(grade("1,005", "percentage-point", 1, "п.п.")).toBe(true);
    expect(grade("0,01", "percent", 1, "п.п.")).toBe(false);
    expect(grade("2", "piece", 2, "шт.", 0)).toBe(true);
    expect(grade("2,0000000000000004", "piece", 2, "шт.", 0)).toBe(false);
    expect(grade("2,0001", "piece", 2, "шт.", 0)).toBe(false);
    expect(grade("3", "piece", 2, "шт.", 0)).toBe(false);
  });
});
