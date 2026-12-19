import { expect, test } from "@playwright/test";
import { noPageOverflow, readProgress } from "./helpers";

test("exam overview opens the short chapters and expands only the requested reference", async ({ page }) => {
  await page.goto("./#/home/FINAL");
  const prep = page.getByRole("navigation", { name: "Маршрут подготовки" });
  await expect(prep.getByRole("link", { name: "Пройти диагностику" })).toBeVisible();
  await expect(prep.getByRole("link", { name: "Пробник A" })).toHaveAttribute("href", "#/exam/FINAL/variant-a");
  await expect(prep.getByRole("link", { name: "Пробник B" })).toHaveAttribute("href", "#/exam/FINAL/variant-b");
  await expect(page.locator('.sidebar a[href="#/review/FINAL"]')).toHaveText(/Учебник/);
  await page.goto("#/review/FINAL");
  await expect(page.getByRole("heading", { name: "Оглавление учебника" })).toBeVisible();
  await page.locator('main a[href="#/review/T3"]').click();
  for (const [lesson, anchor, example] of [
    ["T3-02", "inventory-chain", "Восстанавливаем путь затрат завода"],
    ["T3-05", "roa-framings", "Простой пример: один баланс, три ROA"],
    ["T3-09", "policies-and-market-return", "Цепочка роста «Маяка»"],
  ]) {
    const root = page.locator('main section ul a[href="#/learn/' + lesson + '"]');
    await root.click();
    const reference = page.locator("details.lesson-reference");
    await expect(reference).not.toHaveAttribute("open", "");
    await expect(page.getByRole("heading", { name: example, exact: true })).toHaveCount(1);
    const legacy = `learn/${lesson}/${anchor}`;
    await page.goto("#/" + legacy);
    await expect(reference).toHaveAttribute("open", "");
    await expect(page.locator(`main [id="${anchor}"]`)).toBeInViewport();
    await expect(page.getByRole("heading", { name: example, exact: true })).toHaveCount(1);
    await page.goBack();
    await expect(reference).not.toHaveAttribute("open", "");
    await page.goForward();
    await expect(reference).toHaveAttribute("open", "");
    await noPageOverflow(page);
    await page.goto("#/review/T3");
  }
});

test("investment chapter prioritizes flows and risk; field order matches the comparison", async ({ page }) => {
  await page.goto("./#/learn/T4-05");
  const extra = page.locator("details#reference-T4-05");
  await expect(extra).not.toHaveAttribute("open", "");
  await expect(page.locator("section#project-bridge")).toBeVisible();
  await expect(page.locator("section#exam-scenario-risk")).toBeVisible();
  await page.goto("#/learn/T4-05/inflation-financing");
  await expect(extra).toHaveAttribute("open", "");
  await expect(page.locator("section#inflation-financing")).toBeInViewport();
  await page.goto("#/practice/T4-A09");
  await expect(page.locator(".answer-stage input")).toHaveCount(4);
  expect(await page.locator(".answer-stage input").evaluateAll(inputs => inputs.map(input => input.id))).toEqual([
    "T4-A09-eaa-long","T4-A09-eaa-short","T4-A09-chain-long","T4-A09-chain-short",
  ]);
});

test("a rejected rubric write does not replace a confirmed criterion or the attempt", async ({ page }) => {
  await page.goto("./#/practice/T4-READY-CHOICE");
  const response = page.getByRole("textbox", { name: "Свободный ответ" });
  await response.fill("При новом сигнале сравню отказ и продолжение на одной дате.");
  await page.getByRole("button", { name: /Проверить ответ/ }).click();
  const feedback = page.locator(".feedback");
  const status = feedback.getByRole("status", { name: "Сохранение отметок рубрики" });
  const marks = feedback.getByRole("checkbox");
  await marks.nth(0).check();
  await expect(status).toHaveText("Отметки сохранены на устройстве.");
  const stored = await readProgress(page);
  const answer = stored!.answers.at(-1)!;
  expect(stored!.reasoningReviews?.at(-1)?.checkedIndices).toEqual([0]);
  // A test-only storage fault in a synthetic browser context.
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === "state") throw new DOMException("Synthetic unavailable write", "QuotaExceededError");
      return put.apply(this, args);
    };
  });
  await marks.nth(1).check();
  await expect(status).toHaveText("Отметки не сохранены.");
  expect((await readProgress(page))!.reasoningReviews?.at(-1)?.checkedIndices).toEqual([0]);
  await page.reload();
  await expect(response).toHaveValue(answer.userResponse.values.reasoning);
  await expect(marks.nth(0)).toBeChecked();
  await expect(marks.nth(1)).not.toBeChecked();
  expect((await readProgress(page))!.answers.at(-1)).toEqual(answer);
});
