import { readyT123Sections } from "../../src/exam/ready-t123-theory";
import { readyT456Sections } from "../../src/exam/ready-t456-theory";
import { investmentSupplements } from "../../src/content/textbook/investment-supplements";
import { describe, expect, it } from "vitest";
import { ensureModule, moduleIdFromRoute } from "../../src/runtime";
import { addTextbook, exampleMoves } from "../../src/content/textbook/lessons";
import { linkedTheory, relatedFormulas, skillFormula } from "../../src/exam/theory-links";
import { lessons as t1 } from "../../src/content/finals/t1";
import { lessons as t2 } from "../../src/content/finals/t2";
import { lessons as t5 } from "../../src/content/finals/t5";
import { lessons as t6 } from "../../src/content/finals/t6";

const original = { T1: t1, T2: t2, T5: t5, T6: t6 };
const normalize = (text: string) => text.replace(/\s+/g, " ").trim();

describe("in-app textbook preservation", () => {
  it("adds a worked example to each of ten chapters and retains the original text", () => {
    let count = 0;
    for (const [topic, lessons] of Object.entries(original)) {
      const after = addTextbook(topic, lessons);
      for (const [index, oldLesson] of lessons.entries()) {
        const lesson = after.lessons[index];
        expect(lesson.sections.map(section => section.id)).toEqual(oldLesson.sections.map(section => section.id));
        expect(lesson.sections.some(section => section.examples?.length)).toBe(true);
        for (const [i, oldSection] of oldLesson.sections.entries()) {
          const section = lesson.sections[i];
          const move = exampleMoves.find(item => item.at === `${lesson.id}/${section.id}`);
          if (!move) {
            expect(section.paragraphs).toEqual(oldSection.paragraphs);
            expect(section.deepDive ?? []).toEqual(oldSection.deepDive ?? []);
            continue;
          }
          const example = section.examples!.at(-1)!;
          const text = [example.inputs, ...example.steps, example.interpretation].join(" ");
          expect(normalize(text)).toContain(normalize(oldSection[move.field]![move.index]));
          for (const field of ["paragraphs", "deepDive"] as const) {
            expect(section[field] ?? []).toEqual((oldSection[field] ?? []).filter((_, j) => move.field !== field || move.index !== j));
          }
          count++;
        }
      }
    }
    expect(count).toBe(13);
  });

  it("uses unique registered formulas and opens every assessment reference on the correct canonical anchor", async () => {
    const packs = await Promise.all(["T1","T2","T3","T4","T5","T6","FINAL"].map(ensureModule));
    const formulas = packs.flatMap(pack => pack.content.formulas);
    expect(new Set(formulas.map(formula => formula.id)).size).toBe(formulas.length);
    for (const id of [...Object.values(skillFormula), ...Object.values(relatedFormulas).flat().map(link => link.id)]) {
      expect(formulas.some(formula => formula.id === id), id).toBe(true);
    }
    const newPacks = packs.filter(pack => pack.id in original);
    for (const pack of newPacks) {
      for (const formula of pack.content.formulas) {
        expect(moduleIdFromRoute("formulas", formula.id)).toBe(pack.id);
        expect(formula.symbols.length).toBeGreaterThan(1);
        expect(formula.domain.length).toBeGreaterThan(0);
        expect(formula.derivation.length).toBeGreaterThan(0);
        expect(pack.registry.sections.filter(section => section.formulaIds.includes(formula.id))).toHaveLength(1);
      }
    }
    const problems = packs.flatMap(pack => pack.registry.problems);
    for (const [id, stages] of Object.entries(linkedTheory)) {
      const problem = problems.find(item => item.id === id);
      for (const [stage, route] of Object.entries(stages)) {
        expect(problem?.stageIds, id).toContain(stage);
        const [page, lessonId, anchor] = route.split("/");
        expect(page).toBe("learn");
        const lesson = packs.flatMap(pack => pack.content.lessons).find(l => l.id === lessonId);
        expect(lesson?.sections.some(section => section.id === anchor || section.formulaIds?.includes(anchor)) || [investmentSupplements, readyT123Sections, readyT456Sections].some(sections => sections[lessonId]?.some(item => item.id === anchor)), route).toBe(true);
      }
    }
  });
});
