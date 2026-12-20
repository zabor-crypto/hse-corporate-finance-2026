import { expect, test } from "@playwright/test";
import { noPageOverflow, readProgress } from "./helpers";

const activeCases = [
  { skill: "credit", topic: "T2", id: "T2-Q-READY-CREDIT", field: "ytm", unit: "percent", destination: "learn/T2-01/exam-debt-expected" },
  { skill: "starts", topic: "T4", id: "T4-READY-START", field: "now", unit: "million-rub", destination: "learn/T4-04/exam-calendar-start" },
  { skill: "risk", topic: "T4", id: "T4-READY-RISK", field: "weak", unit: "million-rub", destination: "learn/T4-05/exam-scenario-risk" },
];

for (const item of activeCases) {
  test(`${item.skill}: active question, exact reference and retained answer on return`, async ({ page }) => {
    await page.goto(`./#/review/${item.topic}/${item.skill}`);
    const entry = page.locator(`section#${item.skill}`);
    await entry.getByRole("link", { name: "Самостоятельная задача" }).click();
    const field = page.locator(`[id="${item.id}-${item.field}"]`);
    await field.fill("−999,99");
    await page.locator(".answer-stage").filter({ has: field }).getByLabel(/^Единица ответа/).selectOption(item.unit);
    const help = page.getByRole("button", { name: "Открыть объяснение · отметить помощь" });
    await help.scrollIntoViewIfNeeded();
    const initialY = await page.evaluate(() => scrollY);
    await help.click();
    // The question's first field has the same mechanism as all other fields in these cases.
    await expect(page).toHaveURL(new RegExp(`${item.destination}$`));
    await expect(page.locator(`section[id="${item.destination.split("/").at(-1)}"]`)).toBeVisible();
    await page.reload();
    await page.getByRole("button", { name: "К заданию · продолжить с черновиком" }).click();
    await expect(field).toHaveValue("−999,99");
    await expect(field).toBeFocused();
    await expect(page.locator(".answer-stage").filter({ has: field }).getByLabel(/^Единица ответа/)).toHaveValue(item.unit);
    // Preserve the previous position when it still shows the field. On narrow screens,
    // the old help link can be far below the editor, so the field must be revealed.
    await expect.poll(() => field.evaluate((node, position) => {
      const max = document.documentElement.scrollHeight - innerHeight;
      const restoredY = Math.min(position, max);
      const box = node.getBoundingClientRect();
      const initialFieldTop = box.top + scrollY - restoredY;
      const fitsAtPreviousPosition = initialFieldTop >= 0 && initialFieldTop + box.height <= innerHeight;
      return fitsAtPreviousPosition ? Math.abs(scrollY - restoredY) < 16 : box.top >= 0 && box.bottom <= innerHeight;
    }, initialY)).toBe(true);
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`${item.destination}$`));
    await page.goForward();
    await expect(field).toHaveValue("−999,99");
    await page.getByRole("button", { name: /Проверить ответ/ }).click();
    await expect(page.locator(".feedback")).toBeVisible();
    await noPageOverflow(page);
  });
}

test("active written response survives reload without counting as an objective result", async ({ page }) => {
  await page.goto("./#/practice/T4-READY-CHOICE");
  const field = page.getByRole("textbox", { name: "Свободный ответ", exact: true });
  const response = "В дату решения сопоставлю стоимость продолжения с выручкой от продажи. Затраты входа оплачены.";
  await field.fill(response);
  await page.reload();
  await expect(field).toHaveValue(response);
  await expect(page.getByText("Пример содержательного объяснения")).toHaveCount(0);
  await page.getByRole("button", { name: /Проверить ответ/ }).click();
  const criteria = page.getByRole("group", { name: /Критерии самопроверки/ });
  await criteria.getByRole("checkbox").first().check();
  await expect.poll(async () => {
    const data = await readProgress(page);
    const record = data?.answers.filter(answer => answer.problemId === "T4-READY-CHOICE").at(-1);
    return data?.reasoningReviews?.filter(review => review.answerId === record?.id).at(-1)?.checkedIndices.includes(0);
  }).toBe(true);
  await expect(page.getByRole("group", { name: "Состояние локального сохранения", exact: true })).not.toContainText("Сохранение…");
  await page.reload();
  await expect(criteria.getByRole("checkbox").first()).toBeChecked();
  await page.goto("#/progress");
  await expect(page.getByText("Сохранены свободные ответы для самопроверки")).toBeVisible();
  await noPageOverflow(page);
});
