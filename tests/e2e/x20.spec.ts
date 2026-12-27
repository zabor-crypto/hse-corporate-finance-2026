import { expect, test } from "@playwright/test";
import { x20Papers, x20Paper } from "../../src/exam/x20-bank";
import { assertNoPageErrors, baseline, clone, exportProgress, importProgress, noPageOverflow, readProgress, startIsolated } from "./helpers";
import { activate, ask, chooseX20, exerciseX20Paper, fillX20Stage, startX20, submitX20 } from "./x20-helpers";

test.beforeEach(async ({ page }) => startIsolated(page));
test.afterEach(async ({ page }) => assertNoPageErrors(page));

for (const paper of x20Papers) {
  test(`X20 ${paper.id} scores every fixed task in browser and restores the result`, async ({ page }) => {
    test.setTimeout(120_000);
    await exerciseX20Paper(page, paper.id.slice(-2), Boolean(test.info().project.use.hasTouch));
  });
}

test("X20 list, direct addresses, print sheet and unknown variant", async ({ page }) => {
  await page.goto("#/exam/FINAL/x20");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Экзаменационные варианты" })).toBeVisible();
  await noPageOverflow(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth + 1),
  );
  for (const paper of x20Papers) {
    await expect(main.locator(`a[href="#/exam/FINAL/x20/${paper.id.slice(-2)}"]`).first()).toBeVisible();
  }
  await page.goto("#/exam/FINAL/x20/99");
  await expect(main.locator('a[href="#/exam/FINAL/x20"]').first()).toBeVisible();
  await page.goto("#/sheets/FINAL");
  const a4 = main.getByRole("link", { name: "Формулы для печати · один лист A4, две стороны" });
  await expect(a4).toHaveAttribute("href", "/hse-corporate-finance-2026/print/cflos-a4-v2.pdf");
  const pdf = await page.request.get((await a4.getAttribute("href"))!);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
});

test("X20 scoring retains the 18 denominator for blanks, wrong selections, partial fields and free text", async ({ page }) => {
  test.setTimeout(90_000);
  const touch = Boolean(test.info().project.use.hasTouch);
  const paper = x20Paper("01")!;
  await startX20(page, "01", touch);
  await submitX20(page, touch);
  await expect(page.getByRole("main")).toContainText(/0\s*(?:из|\/)\s*18/);
  const repeat = async () => {
    await activate(page, page.getByRole("button", { name: "Повторить вариант 01" }), touch);
    await activate(page, page.getByRole("button", { name: "Начать новую попытку" }), touch);
  };
  await repeat();
  const single = paper.problems.find(problem => problem.type === "single")!;
  await activate(page, ask(page, single.x20.number), touch);
  await chooseX20(page, single, single.correctOptionIds![0], touch);
  await submitX20(page, touch);
  await expect(page.getByRole("main")).toContainText(/1\s*(?:из|\/)\s*18/);
  await repeat();
  await activate(page, ask(page, single.x20.number), touch);
  await chooseX20(page, single, single.correctOptionIds![0], touch);
  const multi = paper.problems.find(problem => problem.type === "multi")!;
  await activate(page, ask(page, multi.x20.number), touch);
  for (const choice of [...multi.correctOptionIds!, multi.options!.find(option => !multi.correctOptionIds!.includes(option.id))!.id]) {
    await chooseX20(page, multi, choice, touch);
  }
  const numeric = paper.problems.find(problem => problem.stages.length === 2)!;
  await activate(page, ask(page, numeric.x20.number), touch);
  await fillX20Stage(page, numeric, numeric.stages[0]);
  const written = paper.problems.find(problem => problem.answerFormat === "free-text")!;
  await activate(page, ask(page, written.x20.number), touch);
  await page.getByRole("textbox", { name: "Свободный ответ" }).fill("Длинный синтетический ответ ".repeat(250));
  await submitX20(page, touch);
  const state = (await readProgress(page))!;
  const records = state.answers.filter(answer => answer.id.startsWith(state.exam!.id + ":"));
  expect(records.find(answer => answer.problemId === single.id)?.score).toBe(1);
  expect(records.find(answer => answer.problemId === multi.id)?.score).toBe(0);
  expect(records.find(answer => answer.problemId === numeric.id)?.score).toBe(0.5);
  expect(records.find(answer => answer.problemId === written.id)?.score).toBe(0);
  expect(records.reduce((sum, record) => sum + record.score, 0)).toBe(1.5);
  await expect(page.getByRole("main")).toContainText(/1,5\s*(?:из|\/)\s*18/);
  expect(state.answers.length).toBe(60);
  await page.goto("#/progress");
  await expect(page.getByRole("link", { name: "Ошибки экзаменационных вариантов · к сохранённым разборам" })).toBeVisible();
  await expect(page.locator('a[href^="#/practice/FINAL-X20-"]')).toHaveCount(0);
});

test("X20 imports preserve old 1000 attempts and dedicated session identity", async ({ page }) => {
  const profile = clone(baseline);
  profile.answers = Array.from({ length: 1000 }, (_, index) => ({
    ...clone(baseline.answers[index % baseline.answers.length]), id: `X20-SYNTHETIC-${index}`,
  }));
  await importProgress(page, profile);
  await importProgress(page, profile);
  expect((await exportProgress(page)).answers).toEqual(profile.answers);
  const touch = Boolean(test.info().project.use.hasTouch);
  await startX20(page, "01", touch);
  const session = (await readProgress(page))!.exam!;
  const q = x20Paper("01")!.problems.find(problem => problem.type === "multi")!;
  await activate(page, ask(page, q.x20.number), touch);
  await chooseX20(page, q, q.options![0].id, touch);
  await chooseX20(page, q, q.options![1].id, touch);
  await page.reload();
  await expect(page.locator(`input[name="${q.id}"]:checked`)).toHaveCount(2);
  await startX20(page, "02", touch);
  await page.goto("#/exam/FINAL/x20/01");
  await expect.poll(async () => (await readProgress(page))?.exam?.id).toBe(session.id);
  await expect(page.locator(`input[name="${q.id}"]:checked`)).toHaveCount(2);
  expect((await readProgress(page))!.answers).toEqual(profile.answers);
});

test("X20 zero and both tolerance boundaries are graded independently", async ({ page }) => {
  const touch = Boolean(test.info().project.use.hasTouch);
  const paper = x20Paper("08")!;
  await startX20(page, "08", touch);
  const zero = paper.problems.find(p => p.id === "FINAL-X20-08-14")!;
  const atBoundary = paper.problems.find(p => p.id === "FINAL-X20-08-20")!;
  const outside = paper.problems.find(p => p.id === "FINAL-X20-08-11")!;
  await activate(page, ask(page, zero.x20.number), touch);
  await fillX20Stage(page, zero, zero.stages[1], "0");
  await activate(page, ask(page, atBoundary.x20.number), touch);
  await fillX20Stage(page, atBoundary, atBoundary.stages[0], "0,005");
  await activate(page, ask(page, outside.x20.number), touch);
  await fillX20Stage(page, outside, outside.stages[0], (outside.stages[0].expected + 0.005001).toFixed(8));
  await submitX20(page, touch);
  const state = (await readProgress(page))!;
  const result = (id: string, field: string) => state.answers.find(a => a.problemId === id)!.stageResults.find(s => s.id === field)?.correct;
  expect(result(zero.id, zero.stages[1].id)).toBe(true);
  expect(result(atBoundary.id, atBoundary.stages[0].id)).toBe(true);
  expect(result(outside.id, outside.stages[0].id)).toBe(false);
});

test("X20 switching restores a previous A draft and returns from theory to the exact result", async ({ page }) => {
  test.setTimeout(90_000);
  const touch = Boolean(test.info().project.use.hasTouch);
  await page.goto("#/exam/FINAL/variant-a");
  await activate(page, page.getByRole("button", { name: "Начать вариант A", exact: true }), touch);
  const field = page.locator("main .answer-stage input[inputmode=decimal]").first();
  await field.fill("123,45");
  const oldId = (await readProgress(page))!.exam!.id;
  await startX20(page, "01", touch);
  const x20Id = (await readProgress(page))!.exam!.id;
  const problem = x20Paper("01")!.problems.find(p => p.stages.length > 1)!;
  await activate(page, ask(page, problem.x20.number), touch);
  await fillX20Stage(page, problem, problem.stages[0], "99");
  await startX20(page, "02", touch);
  await page.goto("#/exam/FINAL/variant-a");
  await activate(page, page.getByRole("button", { name: "Сохранить текущую и открыть сохранённую работу", exact: true }), touch);
  await expect(field).toHaveValue("123,45");
  expect((await readProgress(page))!.exam?.id).toBe(oldId);
  await page.goto("#/exam/FINAL/x20/01");
  await expect.poll(async () => (await readProgress(page))?.exam?.id).toBe(x20Id);
  await expect(page.locator(`[id="${problem.id}-${problem.stages[0].id}"]`)).toHaveValue("99");
  await submitX20(page, touch);
  await activate(page, ask(page, problem.x20.number), touch);
  await activate(page, page.getByRole("link", { name: "К уроку для разбора" }), touch);
  await expect(page).toHaveURL(new RegExp(`#/learn/${problem.lessonId}$`));
  await activate(page, page.getByRole("button", { name: "К результату контрольной" }), touch);
  await expect(page).toHaveURL(/#\/exam\/FINAL\/x20\/01$/);
  await expect(ask(page, problem.x20.number)).toHaveAttribute("aria-current", "step");
  await expect.poll(async () => (await readProgress(page))?.exam?.id).toBe(x20Id);
});
