import { test, expect } from "@playwright/test";

test("all four new modules teach, grade and assemble a topic practice paper", async ({ page }) => {
  const scenarios = [
    ["T1", "EAR", "19.561817", "percent"],
    ["T2", "PRICE", "96.528926", "million-rub"],
    ["T5", "AFN", "17", "million-rub"],
    ["T6", "TV", "412", "million-rub"],
  ];
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));

  for (const [moduleId, task, answer, unit] of scenarios) {
    const problemId = `${moduleId}-Q-${task}`;
    await page.goto(`./#/learn/${moduleId}-01`);
    const taskLink = page.locator(`a[href="#/practice/${problemId}"]`).first();
    await expect(taskLink).toBeVisible();
    await taskLink.click();
    const answerField = page.locator(`[id="${problemId}-answer"]`);
    await answerField.fill("0");
    const unitField = page.getByLabel(/^Единица ответа:/).first();
    await unitField.selectOption(unit);
    await page.getByRole("button", { name: /Проверить ответ/ }).click();
    await expect(page.locator(".feedback")).toContainText("0%");
    await answerField.fill(answer);
    await page.getByRole("button", { name: /Проверить ответ/ }).click();
    await expect(page.locator(".feedback")).toContainText("100%");
  }
  await page.goto("./#/exam/T6");
  await expect(page.getByText("Тренировочная работа по теме", { exact: true })).toBeVisible();
  await page.goto("./#/exam/FINAL");
  const previous = page.getByText("Прежние варианты и дополнительные тренировки", { exact: true });
  await previous.click();
  await page.getByRole("button", { name: "Собрать FINAL-FINALS-REHEARSAL" }).click();
  await expect(page.getByText(/через два/).first()).toBeVisible();
  expect(errors).toEqual([]);
});
