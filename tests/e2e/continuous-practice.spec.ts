import { expect, test } from "@playwright/test";
import { exportProgress, importProgress, readProgress, startIsolated } from "./helpers";

test("a dividend timing error selects the same problem in all three entry points", async ({ page }) => {
  await startIsolated(page);
  await page.goto("#/exam/FINAL/diagnostic");
  await page.getByRole("button", { name: "Собрать FINAL-DIAGNOSTIC" }).click();
  for (const [index, option] of [1, 0, 0, 1, 2, 2].entries()) {
    await page.getByRole("button", { name: `Вопрос ${index + 1}`, exact: true }).click();
    await page.locator(".option").nth(option).click();
    if (index === 2) await page.locator(".option").nth(1).click();
  }
  await page.getByRole("button", { name: "Завершить и проверить" }).click();
  const diagnosis = page.locator("section").filter({ has: page.getByRole("heading", { name: "Что потренировать" }) });
  await expect(diagnosis.locator('a[href="#/practice/T2-Q-GORDON/diagnostic"]')).toBeVisible();
  await page.goto(["#", "home", "FINAL", "weak"].join("/"));
  await expect(page.locator('section[aria-labelledby="weak"] a[href="#/practice/T2-Q-GORDON/mixed"]')).toBeVisible();
  await page.goto("#/practice/FINAL");
  await expect(page.getByRole("link", { name: "Открыть задачу", exact: true })).toHaveAttribute("href", "#/practice/T2-Q-GORDON/mixed");
});

test("an older imported answer keeps the newer correct attempt and retains both records", async ({ page }) => {
  await startIsolated(page);
  await page.goto("#/practice/T1-Q-TAIL");
  await page.locator('input[inputmode="decimal"]').first().fill("180,32");
  await page.getByLabel(/^Единица ответа/).first().selectOption("million-rub");
  await page.getByRole("button", { name: /Проверить ответ/ }).click();
  await expect(page.locator(".feedback")).toBeVisible();
  const original = await exportProgress(page);
  const older = structuredClone(original);
  const answer = older.answers[0];
  expect(answer.score).toBe(1);
  answer.id = "synthetic-older-tail";
  answer.timestamp = "2025-12-19T00:00:00.000Z";
  answer.score = 0;
  answer.objectiveScore = 0;
  answer.stageResults[0].score = 0;
  answer.stageResults[0].correct = false;
  answer.stageResults[0].errorCode = "VALUE";
  answer.userResponse.values.answer = "163,92";
  await importProgress(page, older);
  expect((await readProgress(page))?.answers).toHaveLength(2);
  await page.goto(["#", "home", "FINAL", "weak"].join("/"));
  await expect(page.locator('section[aria-labelledby="weak"]')).toContainText("По последним ответам актуальных версий: 1 из 40 навыков.");
});

test("FCFF error survives help, reload and return before a fresh transfer", async ({ page }) => {
  await startIsolated(page);
  await page.goto("#/practice/T3-Q07");
  await expect(page.locator("#T3-Q07-nopat, #T3-Q07-delta-nwc")).toHaveCount(0);
  await page.locator("#T3-Q07-fcff").fill("0");
  await page.locator("#T3-Q07-fcff-unit").selectOption("million-rub");
  await page.getByRole("button", { name: /Проверить ответ/ }).click();
  await expect(page.locator(".feedback")).toContainText("0%");
  await expect(page.locator("#T3-Q07-fcff")).toBeFocused();
  await page.getByRole("link", { name: "Вернуться к экономической логике" }).click();
  await expect(page).toHaveURL(/#\/learn\/T3-04\/firm-cash$/);
  await page.reload();
  await page.getByRole("button", { name: "К заданию · продолжить с черновиком" }).click();
  await expect(page.locator("#T3-Q07-fcff")).toBeFocused();
  await expect(page.locator("#T3-Q07-fcff")).toHaveValue("0");
  await expect(page.locator("#T3-Q07-fcff-unit")).toHaveValue("million-rub");
  await expect(page.locator(".feedback")).toContainText("0%");
  await page.locator("#T3-Q07-fcff").fill("34");
  await page.getByRole("button", { name: /Проверить ответ/ }).click();
  await expect(page.locator(".feedback")).toContainText("100%");
  await expect(page.locator(".feedback")).toContainText("использовалась помощь");
  await page.getByRole("link", { name: /^Следующее задание/ }).click();
  await expect(page).toHaveURL(/#\/practice\/C3-Q04$/);
});

test("partial numeric answer keeps correct fields and focuses the first wrong field", async ({ page }) => {
  await startIsolated(page);
  await page.goto("#/practice/T4-CP-01");
  for (const [id, value] of [["sale","38"],["terminal","0"],["npv","12,91"]]) {
    await page.locator(`#T4-CP-01-${id}`).fill(value);
    await page.locator(`#T4-CP-01-${id}-unit`).selectOption("million-rub");
  }
  await page.getByRole("button", { name: /Проверить ответ/ }).click();
  await expect(page.locator(".feedback")).toContainText("67%");
  await expect(page.locator("#T4-CP-01-terminal")).toBeFocused();
  await expect(page.locator("#T4-CP-01-sale")).toHaveValue("38");
  await expect(page.locator("#T4-CP-01-npv")).toHaveValue("12,91");
});

test("new C3 theory option order persists, score keys and original order remain in snapshots", async ({ page }) => {
  await startIsolated(page);
  await page.goto("#/exam/T3");
  await page.getByRole("button", { name: "Собрать C3-THEORY-40", exact: true }).click();
  await expect(page.locator(".option")).toHaveCount(4);
  const session = (await readProgress(page))?.exam;
  expect(Object.keys(session?.choiceOrder ?? {})).toHaveLength(40);
  const first = session!.problemIds[0];
  const firstOrder = session!.choiceOrder![first];
  const inputs = page.locator(".option input");
  expect(await inputs.evaluateAll(nodes => nodes.map(node => (node as HTMLInputElement).value))).toEqual(firstOrder);
  await page.getByRole("button", { name: "Вопрос 2", exact: true }).click();
  await page.getByRole("button", { name: "Вопрос 1", exact: true }).click();
  expect(await inputs.evaluateAll(nodes => nodes.map(node => (node as HTMLInputElement).value))).toEqual(firstOrder);
  await page.reload();
  await expect(inputs).toHaveCount(4);
  expect(await inputs.evaluateAll(nodes => nodes.map(node => (node as HTMLInputElement).value))).toEqual(firstOrder);
  await page.getByRole("button", { name: "Завершить и проверить", exact: true }).click();
  await expect(page.locator(".feedback")).toHaveCount(40);
  expect((await readProgress(page))?.exam?.choiceOrder).toEqual(session!.choiceOrder);
  const captured = (await readProgress(page))?.answers[0].problemSnapshot as {options:{id:string}[]};
  expect(captured.options.map(option => option.id)).toEqual(["a","b","c","d"]);
  await page.getByRole("button", { name: "Выбрать новый вариант", exact: true }).click();
  expect((await readProgress(page))?.archives).toContainEqual(expect.objectContaining({
    kind: "exam-session", session: expect.objectContaining({ choiceOrder: session!.choiceOrder }),
  }));
});
