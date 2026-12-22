import { expect, test } from "@playwright/test";
import { readProgress, startIsolated } from "./helpers";

test("topic check opens the exact explanation and returns to the same submitted work", async ({ page }) => {
  await startIsolated(page);
  await page.goto("#/exam/T3/course-check");
  await page.getByRole("button", { name: "Начать проверку по теме" }).click();
  await page.getByRole("radio", { name: /FCFF автоматически равен NOPAT/ }).check();
  await page.getByRole("button", { name: "Завершить и проверить" }).click();
  await page.getByRole("button", { name: "Сдать неполную работу" }).click();
  await expect(page.getByRole("heading", { name: "Итог проверки по теме" })).toBeVisible();
  await expect.poll(async () => (await readProgress(page))?.answers.length).toBe(1);
  const submitted = await readProgress(page);

  await page.getByRole("link", { name: "Вернуться к экономической логике" }).click();
  await expect(page).toHaveURL(/#\/learn\/T3-04\/conditional-and-transfer$/);
  await page.reload();
  await page.getByRole("button", { name: "К результату контрольной" }).click();
  await expect(page).toHaveURL(/#\/exam\/T3\/course-check$/);
  await expect(page.getByText("За расчёты и выбор 0 из 4 баллов · 0%")).toBeVisible();
  const restored = await readProgress(page);
  expect(restored?.exam).toEqual(submitted?.exam);
  expect(restored?.answers).toEqual(submitted?.answers);
});

test("after the inverse case has already been seen, an implied-growth mistake opens the exact explanation and continues to B", async ({ page }) => {
  await startIsolated(page);
  await page.goto("#/practice/T2-EXT-07");
  await expect(page.locator(".problem-prompt")).toBeVisible();
  await expect.poll(async () => !!(await readProgress(page))?.exposures?.["T2-EXT-07@1.0.0"]).toBe(true);
  await page.goto("#/exam/FINAL/variant-a");
  await page.getByRole("button", { name: "Начать вариант A" }).click();
  await page.getByRole("button", { name: "Вопрос 3", exact: true }).click();
  await page.locator('[id="FINAL-READY-A3-growth"]').fill("50");
  await page.locator('[id="FINAL-READY-A3-growth-unit"]').selectOption("percent");
  await page.getByRole("button", { name: "Завершить и проверить" }).click();
  const continuation = page.getByRole("region", { name: "Дальше после варианта A" });
  await continuation.getByRole("link", { name: "Разобрать ошибку в учебнике", exact: true }).click();
  await expect(page).toHaveURL(/#\/learn\/T2-02\/exam-ddm-inverse$/);
  await expect(page.getByRole("heading", { name: "Как проверить рост, подразумеваемый ценой" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("link", { name: "К пробнику B", exact: true }))
    .toHaveAttribute("href", "#/exam/FINAL/variant-b");
  await page.getByRole("button", { name: "К результату варианта A" }).click();
  await expect(page).toHaveURL(/#\/exam\/FINAL\/variant-a$/);
  const progress = await readProgress(page);
  expect(progress?.answers.find(answer => answer.problemId === "FINAL-READY-A3")
    ?.userResponse.values.growth).toBe("50");
  await continuation.getByRole("link", { name: "Перейти к варианту B", exact: true }).click();
  await expect(page).toHaveURL(/#\/exam\/FINAL\/variant-b$/);
  await expect(page.getByRole("button", { name: "Начать вариант B" })).toBeVisible();
});

test("A3 leads to an unseen inverse Gordon case, a new solution and B", async ({ page }) => {
  await startIsolated(page);
  await page.goto("#/exam/FINAL/variant-a");
  await page.getByRole("button", { name: "Начать вариант A" }).click();
  await page.getByRole("button", { name: "Вопрос 3", exact: true }).click();
  await page.locator('[id="FINAL-READY-A3-growth"]').fill("50");
  await page.locator('[id="FINAL-READY-A3-growth-unit"]').selectOption("percent");
  await page.getByRole("button", { name: "Завершить и проверить" }).click();
  await page.getByRole("link", { name: "Практика после варианта A", exact: true }).click();
  await expect(page).toHaveURL(/#\/practice\/T2-EXT-07\/after-a$/);
  const result = (await readProgress(page))?.exam;
  await page.getByRole("link", { name: "К результату варианта A", exact: true }).click();
  await expect(page).toHaveURL(/#\/exam\/FINAL\/variant-a$/);
  expect((await readProgress(page))?.exam).toEqual(result);
  // Opening the task can change the recommendation. Browser Back still returns to this task.
  await page.goBack();
  await expect(page).toHaveURL(/#\/practice\/T2-EXT-07\/after-a$/);
  const fields = page.locator('main input[inputmode="decimal"]');
  await fields.nth(0).fill("9,52");
  await fields.nth(1).fill("6,57");
  await page.getByLabel(/^Единица ответа/).nth(0).selectOption("percent");
  await page.getByLabel(/^Единица ответа/).nth(1).selectOption("rub");
  await page.getByRole("button", { name: "Проверить ответ", exact: true }).click();
  await expect(page.locator(".feedback")).toContainText("100%");
  await page.getByRole("link", { name: "К пробнику B", exact: true }).click();
  await expect(page.getByRole("button", { name: "Начать вариант B" })).toBeVisible();
});
