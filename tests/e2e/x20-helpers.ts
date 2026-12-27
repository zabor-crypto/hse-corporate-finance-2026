import { expect, type Page } from "@playwright/test";
import { x20Paper } from "../../src/exam/x20-bank";
import type { Problem } from "../../src/content/types";
import { unitPolicy } from "../../src/engine/grading/units";
import { readProgress, noPageOverflow } from "./helpers";

export function ask(page: Page, number: number) {
  return page.getByRole("button", { name: new RegExp(`^Вопрос ${number}(?:\\s|$)`) });
}

export async function activate(page: Page, control: ReturnType<Page["locator"]>, touch = false) {
  if (touch) await control.tap();
  else await control.click();
}

export async function startX20(page: Page, number: string, touch = false) {
  await page.goto(`#/exam/FINAL/x20/${number}`);
  await activate(page, page.getByRole("button", { name: /^Начать(?: вариант \d+)?$/ }), touch);
  await expect(page.locator(".exam-navigation button")).toHaveCount(20);
  await expect.poll(async () => (await readProgress(page))?.exam?.paper?.blueprint.id)
    .toBe(`FINAL-X20-${number}`);
}

export async function chooseX20(page: Page, problem: Problem, choice: string, touch = false) {
  const input = page.locator(`input[name="${problem.id}"][value="${choice}"]`);
  if (touch) await input.locator("..").tap();
  else await input.check();
  await expect(input).toBeChecked();
}

export async function fillX20Stage(page: Page, problem: Problem, stage: Problem["stages"][number], value?: string) {
  await page.locator(`[id="${problem.id}-${stage.id}"]`).fill(
    value ?? stage.expected.toFixed(stage.unit === "шт." ? 0 : 2).replace(".", ","),
  );
  const field = page.locator(`[id="${problem.id}-${stage.id}-unit"]`);
  if (await field.count()) await field.selectOption(unitPolicy(stage.unit).referenceUnit);
}

export async function submitX20(page: Page, touch = false) {
  await activate(page, page.getByRole("button", { name: /^Завершить и проверить$/ }), touch);
  const submit = page.getByRole("button", { name: /^Сдать (?:неполную )?работу$/ });
  await expect(submit).toBeVisible();
  await activate(page, submit, touch);
  await expect.poll(async () => Boolean((await readProgress(page))?.exam?.finishedAt)).toBe(true);
}

export async function exerciseX20Paper(page: Page, number: string, touch = false) {
  const paper = x20Paper(number)!;
  expect(paper.problems).toHaveLength(20);
  await startX20(page, number, touch);
  const sessionId = (await readProgress(page))!.exam!.id;
  for (const [index, problem] of paper.problems.entries()) {
    await activate(page, ask(page, index + 1), touch);
    await expect(page.getByRole("main")).toContainText(problem.prompt);
    await expect(page.locator(".solution-explanation, .feedback")).toHaveCount(0);
    if (problem.options) {
      for (const id of problem.correctOptionIds!) await chooseX20(page, problem, id, touch);
    } else if (problem.answerFormat === "free-text") {
      await page.getByRole("textbox", { name: "Свободный ответ" }).fill("Синтетический учебный ответ для браузерной проверки.");
    } else {
      for (const stage of problem.stages) await fillX20Stage(page, problem, stage);
    }
  }
  await submitX20(page, touch);
  const state = (await readProgress(page))!;
  const records = state.answers.filter(answer => answer.id.startsWith(sessionId + ":"));
  expect(records).toHaveLength(20);
  const objective = records.filter(answer => (answer.problemSnapshot as Problem).answerFormat !== "free-text");
  expect(objective).toHaveLength(18);
  expect(objective.every(answer => answer.score === 1)).toBe(true);
  expect(records.filter(record => record.reasoningStatus === "SUBMITTED_NOT_REVIEWED")).toHaveLength(2);
  expect(state.exam?.problemIds).toEqual(paper.problems.map(problem => problem.id));
  await expect(page.getByRole("main")).toContainText(/18\s*(?:из|\/)\s*18/);
  for (const [index, problem] of paper.problems.entries()) {
    if (problem.answerFormat !== "free-text") continue;
    await activate(page, ask(page, index + 1), touch);
    const rubric = page.locator(".rubric-item input");
    await expect(rubric).toHaveCount(2);
    if (touch) await rubric.first().locator("..").tap();
    else await rubric.first().check();
    await expect(rubric.first()).toBeChecked();
  }
  await page.reload();
  await expect(page.getByRole("main")).toContainText(/18\s*(?:из|\/)\s*18/);
  await expect.poll(async () => (await readProgress(page))?.answers.filter(record => record.id.startsWith(sessionId + ":")).length).toBe(20);
  await noPageOverflow(page);
}
