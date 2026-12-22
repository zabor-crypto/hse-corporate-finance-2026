import { expect, test } from "@playwright/test";
import { assertNoPageErrors, noPageOverflow, startIsolated } from "./helpers";

test("lesson T2-03 preserves order with a foreign draft and a wrong answer", async ({ page }) => {
  await startIsolated(page);
  await page.goto("#/practice/T4-CP-02");
  await page.locator('main input[inputmode="decimal"]').first().fill("12");
  await page.goto("#/learn/T2-03");
  const block = page.getByRole("region", { name: "Продолжение обучения" });
  const start = block.getByRole("link", { name: "Начать практику T2-03 · 16 заданий" });
  await expect(start).toHaveAttribute("href", "#/practice/T2-ED-S3");
  await expect(block.getByRole("link", { name: "Все задания T2 · 36" })).toHaveAttribute("href", "#/practice/T2-Q-PRICE/topic");
  await expect(block.getByRole("link", { name: "Проверка T2 · 4 задания" })).toHaveAttribute("href", "#/exam/T2/course-check");
  await expect(block.getByRole("link", { name: /Перейти к T3-01/ })).toHaveAttribute("href", "#/learn/T3-01");
  await start.click();
  await page.locator('input[name="T2-ED-S3"][value="d"]').check();
  await page.getByRole("button", { name: /Проверить ответ/ }).click();
  const next = page.getByRole("link", { name: /Следующее задание/ });
  await expect(page.getByRole("heading", { name: "Доходность за два года", exact: true })).toBeVisible();
  await expect(next).toHaveAttribute("href", "#/practice/T2-CP-02");
  await expect(next).toContainText("Риск по трём месячным доходностям");
  await next.click();
  await expect(page.getByRole("link", { name: /Пропустить/ })).toHaveAttribute("href", "#/practice/T2-Q-VOL");

  await page.goto("#/practice/T2-Q-CAPM");
  const field = page.locator("#T2-Q-CAPM-answer");
  await field.fill("21,8");
  await page.getByLabel(/^Единица ответа/).first().selectOption("percent");
  await page.getByRole("button", { name: /Проверить ответ/ }).click();
  const feedback = page.locator(".feedback");
  await expect(feedback.getByText("Проверьте, не умножили ли вы на бету все 12%", { exact: false })).toBeVisible();
  await expect(feedback.locator("details.solution-explanation")).toHaveAttribute("open", "");
  await expect(feedback.getByText("Полный разбор и эталон", { exact: true })).toHaveCount(1);
  const solution = feedback.locator(".solution-explanation");
  await expect(solution.getByText(/Требуемая доходность собственного капитала.*14,8%/)).toBeVisible();
  await expect(solution.locator(":scope > ol")).toHaveCount(1);
  await expect(solution.locator(":scope > ol > li")).toHaveCount(3);
  await expect(solution.getByText("Ответ", { exact: true })).toHaveCount(0);
  await expect(solution.getByText("Эталон", { exact: true })).toHaveCount(0);
  await expect(feedback).toContainText("Введено 21,8 %");
  await expect(next).toHaveAttribute("href", "#/practice/T2-ED-O3");
  await expect(next).toContainText("Волатильность акции и бета");

  await feedback.getByRole("link", { name: "Вернуться к экономической логике" }).click();
  await page.getByRole("button", { name: "К заданию · продолжить с черновиком" }).click();
  await expect(field).toHaveValue("21,8");
  await expect(field).toBeFocused();
  await expect(next).toHaveAttribute("href", "#/practice/T2-ED-O3");
  await page.getByRole("button", { name: "Попробовать ещё раз" }).click();
  await expect(feedback).toHaveCount(0);
  await noPageOverflow(page);
  await assertNoPageErrors(page);
});

test("full course enters the lesson queue and leaves check questions available by direct check link", async ({ page }) => {
  await startIsolated(page);
  await page.getByRole("link", { name: "Начать полный курс с T1" }).click();
  await expect(page).toHaveURL(/#\/review\/T1\/full$/);
  await page.getByRole("link", { name: "Начать урок", exact: true }).click();
  await expect(page).toHaveURL(/#\/learn\/T1-01\/full$/);
  const block = page.getByRole("region", { name: "Продолжение обучения" });
  await expect(block).toContainText("0 из 20");
  await expect(block.locator('a[href="#/practice/T1-Q-EAR-SAVINGS/full"]')).toHaveCount(0);
  await block.getByRole("link", { name: "Проверка T1 · 4 задания" }).click();
  await page.getByRole("button", { name: "Начать проверку по теме" }).click();
  await expect(page.locator(".exam-navigation button")).toHaveCount(4);
  await expect(page.locator(".feedback, .solution-explanation")).toHaveCount(0);
  await assertNoPageErrors(page);
});
