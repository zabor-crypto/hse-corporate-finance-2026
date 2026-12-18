import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { lessons } from "../../src/content";
import { LessonSections } from "../../src/components/LessonSections";

it.each(lessons)("$id keeps one reference card per formula and links subsequent mentions", (lesson) => {
  const html = renderToStaticMarkup(createElement(LessonSections, { sections: lesson.sections }));
  const formulaIds = lesson.sections.flatMap(section => section.formulaIds ?? []);
  const articleTags = [...html.matchAll(/<article\b[^>]*class="formula-card"[^>]*>/g)].map(match => match[0]);
  const uniqueIds = [...new Set(formulaIds)];
  const repeated = formulaIds.filter((id, index) => formulaIds.indexOf(id) !== index);
  expect(articleTags).toHaveLength(uniqueIds.length);
  expect([...html.matchAll(/data-repeated-formula="([^"]+)"/g)].map(match => match[1])).toEqual(repeated);
  for (const id of repeated) expect(html).toContain(`href="#/formulas/${id}"`);
  const anchors = articleTags.flatMap(tag => [...tag.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]));
  expect(anchors).toEqual([...new Set(formulaIds)]);
  for (const section of lesson.sections) expect(html).toContain(`id="${section.id}"`);
});
