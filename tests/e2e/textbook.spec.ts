import { expect, test, type Page } from "@playwright/test";
import { content as t3 } from "../../src/runtime/t3-data";
import { content as t4 } from "../../src/runtime/t4-data";
import { cardsForTopic } from "../../src/content/textbook/cards";
import { noPageOverflow } from "./helpers";

const routes = [
  { topic: "T1", lesson: "T1-01", anchor: "T1-F-EAR", practice: "T1-Q-EAR", unit: "percent" },
  { topic: "T2", lesson: "T2-01", anchor: "T2-F-BOND", practice: "T2-Q-PRICE", unit: "million-rub" },
  { topic: "T3", lesson: "T3-01", anchor: "income", practice: "T3-Q05", unit: "million-rub" },
  { topic: "T4", lesson: "T4-01", anchor: "T4-F-CF", practice: "T4-L2-01", unit: "million-rub" },
  { topic: "T5", lesson: "T5-01", anchor: "T5-F-AFN", practice: "T5-Q-AFN", unit: "million-rub" },
  { topic: "T6", lesson: "T6-01", anchor: "T6-F-DCF", practice: "T6-Q-TV", unit: "million-rub" },
];

const go = async (page: Page, route: string) => {
  await page.goto(`./#/${route}`);
  await expect(page.getByTestId("build-version")).toBeVisible();
};

for (const route of routes) {
  test(`${route.topic}: full lesson, formula, worked example, independent task and exact return`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await go(page, "home/FINAL");
    await page.locator(`main a[href="#/review/${route.topic}"]`).click();
    await page.getByRole("link", { name: "Открыть урок", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`learn/${route.lesson}(?:/reference-${route.lesson})?$`));
    if (route.topic === "T3") {
      const ref = page.locator(".lesson-reference");
      await expect(ref).not.toHaveAttribute("open", "");
      await ref.locator("summary").click();
    }
    const formula = page.locator(`main article[id="${route.anchor}"]`).first();
    await expect(formula.locator("math")).toBeVisible();
    const example = page.locator("main .worked-example").first();
    await expect(example).toBeVisible();
    const reveal = example.getByRole("button", { name: "Показать пошаговый разбор" });
    if (await reveal.count()) await reveal.click();
    await expect(example).toContainText("ШАГ 1");
    await expect(example.getByRole("button", { name: "Далее", exact: true })).toBeEnabled();
    await example.getByRole("button", { name: "Далее", exact: true }).click();
    await expect(example).toContainText("ШАГ 2");
    if (route.topic === "T1" || route.topic === "T4") {
      await page.screenshot({ path: info.outputPath(`${route.topic}-example.png`) });
    }
    await page.locator(`main a[href="#/practice/${route.practice}"]`).first().click();
    const field = page.locator(".answer-stage input").first();
    await field.fill("9999999");
    await page.getByLabel(/^Единица ответа:/).first().selectOption(route.unit);
    await page.getByRole("button", { name: /Проверить ответ/ }).click();
    await expect(page.locator(".feedback")).toContainText("Первый шаг.");
    const remediation = page.getByRole("link", { name: "Вернуться к экономической логике" });
    const target = await remediation.getAttribute("href");
    expect(target).toMatch(/^#\/learn\/[^/]+\/[^/]+$/);
    await remediation.click();
    const anchor = target!.split("/").at(-1)!;
    await expect(page.locator(`main [id="${anchor}"]`).first()).toBeVisible();
    if (["T1", "T2", "T5", "T6"].includes(route.topic)) expect(anchor).toBe(route.anchor);
    await page.getByRole("button", { name: "К заданию · продолжить с черновиком" }).click();
    await expect(field).toHaveValue("9999999");
    await noPageOverflow(page);
    expect(errors).toEqual([]);
  });
}

test("all 16 legacy full lessons and all canonical formula links remain usable", async ({ page }) => {
  test.setTimeout(125_000);
  const lessons = [...t3.lessons, ...t4.lessons];
  const formulas = [...t3.formulas, ...t4.formulas];
  expect(lessons).toHaveLength(16);
  expect(formulas).toHaveLength(69);
  const newFormulas = ["T1","T2","T5","T6"].flatMap(topic => cardsForTopic(topic).map(card => card.formula));
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  for (const lesson of lessons) {
    await go(page, `learn/${lesson.id}/reference-${lesson.id}`);
    for (const section of lesson.sections) {
      await expect(page.locator(`main section[id="${section.id}"]`)).toBeVisible();
    }
  }
  for (const id of ["exam-calendar-start", "exam-break-even", "exam-scenario-risk"]) {
    await go(page, `review/T4/${id === "exam-calendar-start" ? "starts" : id === "exam-break-even" ? "break-even" : "risk"}`);
    const lesson = id === "exam-calendar-start" ? "T4-04" : "T4-05";
    await page.locator(`main a[href="#/learn/${lesson}/${id}"]`).click();
    const supplement = page.locator(`main section[id="${id}"]`);
    await expect(supplement.locator("math")).toBeVisible();
    await expect(supplement.locator(".worked-example")).toContainText("ШАГ 1");
  }
  for (const formula of [...formulas, ...newFormulas]) {
    await go(page, `formulas/${formula.id}`);
    await expect(page.locator(`main article[id="${formula.id}"] math`)).toBeVisible();
    await expect(page.locator("main .katex-error")).toHaveCount(0);
    if (newFormulas.includes(formula)) {
      await page.getByRole("link", { name: "Разобрать в учебнике" }).click();
      await expect(page.locator(`main article[id="${formula.id}"] math`)).toBeVisible();
    }
  }
  expect(errors).toEqual([]);
});
