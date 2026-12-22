import { test, expect, type Page } from "@playwright/test";
import { baseline, clone, exportProgress, importProgress, noPageOverflow, readProgress } from "./helpers";

const go = async (page: Page, route: string) => {
  await page.goto(`./#/${route}`);
  await expect(page.locator("main footer")).toBeVisible();
};

async function openPreviousPapers(page: Page) {
  const details = page.locator("details").filter({ has: page.getByText("Прежние варианты и дополнительные тренировки", { exact: true }) });
  if (await details.count() && await details.getAttribute("open") === null) await details.locator("summary").click();
}

async function numericCase(page: Page, question: number, id: string, fields: [string, string, string][]) {
  await page.getByRole("button", { name: `Вопрос ${question}`, exact: true }).click();
  for (const [stage, value, unit] of fields) {
    const input = page.locator(`[id="${id}-${stage}"]`);
    await input.fill(value);
    await page.locator(".answer-stage").filter({ has: input }).getByLabel(/^Единица ответа:/).selectOption(unit);
  }
}

test("compact route, wrong unit, reference return, unseen transfer and legacy storage", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  const saved = clone(baseline);
  await importProgress(page, saved);
  await go(page, "home/FINAL");
  await expect(page.getByRole("heading", { name: "Подготовка к экзамену 28 декабря" })).toBeVisible();
  const topics = page.locator("main .lesson-grid a[href^='#/review/T']");
  await expect(topics).toHaveCount(6);
  // The direct link exercises the legacy quick route. A course tile starts the sequenced program.
  await expect(topics.first()).toHaveAttribute("href", "#/review/T1");
  await go(page, "review/T1");
  expect((await readProgress(page))?.learningPath).toBeUndefined();
  const ratePractice = page.getByRole("link", { name: "Самостоятельная задача", exact: true })
    .and(page.locator('a[href="#/practice/T1-Q-EAR"]'));
  await expect(ratePractice).toBeVisible();
  await ratePractice.click();
  const answer = page.locator('[id="T1-Q-EAR-answer"]');
  await answer.fill("19,56");
  await page.getByLabel(/^Единица ответа:/).selectOption("fraction");
  await page.reload();
  await expect(answer).toHaveValue("19,56");
  await page.getByRole("button", { name: /Проверить ответ/ }).click();
  await expect(page.locator(".feedback")).toContainText("0%");
  await page.getByRole("link", { name: "Справочник по механизму" }).click();
  await expect(page).toHaveURL(/review\/T1\/rates$/);
  await page.getByRole("link", { name: "Открыть урок" }).click();
  await expect(page).toHaveURL(/learn\/T1-01$/);
  await page.getByRole("button", { name: "К заданию · продолжить с черновиком" }).click();
  await expect(answer).toHaveValue("19,56");
  await page.getByRole("button", { name: "Попробовать ещё раз" }).click();
  await expect(page.getByText("Полный разбор и эталон")).toHaveCount(0);
  await page.getByRole("button", { name: /Проверить ответ/ }).click();
  await expect(page.locator(".feedback")).toContainText("использовалась помощь");
  await page.locator(".feedback a").filter({ hasText: "Вернуться к экономической логике" }).click();
  await expect(page).toHaveURL(/learn\/T1-01\/T1-F-EAR$/);
  await page.getByRole("button", { name: "К заданию · продолжить с черновиком" }).click();
  await expect(answer).toHaveValue("19,56");
  await page.getByRole("button", { name: "Попробовать ещё раз" }).click();
  await page.getByRole("button", { name: /Проверить ответ/ }).click();
  const transfer = page.getByRole("link", { name: "Новая задача на этот механизм" });
  await expect(transfer).toHaveAttribute("href", "#/practice/T1-CFX-S2");
  await expect(page.locator('main a[href="#/practice/T1-Q-EAR-SAVINGS"]')).toHaveCount(0);
  await transfer.click();
  await expect(page).toHaveURL(/practice\/T1-CFX-S2$/);
  await page.locator('.option input[value="a"]').check();
  await page.getByRole("button", { name: /Проверить ответ/ }).click();
  await expect(page.locator(".feedback")).toContainText("100%");
  await go(page, "practice/T1-Q-EAR-SAVINGS");
  await page.locator('[id="T1-Q-EAR-SAVINGS-answer"]').fill("0,15");
  await page.getByLabel(/^Единица ответа:/).selectOption("percentage-point");
  await page.getByRole("button", { name: /Проверить ответ/ }).click();
  await expect(page.locator(".feedback")).toContainText("100%");
  await go(page, "practice/T1-Q-EAR");
  await page.getByRole("button", { name: "Обучение с подсказками" }).click();
  await answer.fill("17,01");
  await page.getByLabel(/^Единица ответа:/).selectOption("percent");
  await page.getByRole("button", { name: /Проверить ответ/ }).click();
  await page.getByRole("link", { name: "Справочник по механизму" }).click();
  await page.getByRole("button", { name: "К заданию · продолжить с черновиком" }).click();
  await expect(page).toHaveURL(/practice\/T1-Q-EAR\/study$/);
  await expect(page.getByRole("button", { name: "Обучение с подсказками" })).toHaveClass("selected");
  await expect(answer).toHaveValue("17,01");
  await go(page, "practice/T4-L2-01");
  const cf = [["cf0", "−168"], ["cf1", "45"], ["cf2", "93"]];
  for (const [id, value] of cf) await page.locator(`[id="T4-L2-01-${id}"]`).fill(value);
  for (const field of await page.getByLabel(/^Единица ответа:/).all()) await field.selectOption("million-rub");
  await page.getByRole("button", { name: /Проверить ответ/ }).click();
  await expect(page.locator(".feedback")).toContainText("100%");
  const exported = await exportProgress(page);
  expect(exported.answers.slice(0, saved.answers.length)).toEqual(saved.answers);
  expect(exported.answers.at(-1)?.problemId).toBe("T4-L2-01");
  const restored = await page.context().browser()!.newContext();
  try {
    const fresh = await restored.newPage();
    await fresh.goto(new URL("./#/progress", page.url()).toString());
    await importProgress(fresh, exported);
    await fresh.reload();
    const second = await exportProgress(fresh);
    expect(second.answers).toEqual(exported.answers);
    expect(second.drafts).toEqual(exported.drafts);
    await fresh.getByText(/История всех попыток/).click();
    const oldT4 = fresh.locator("details div").filter({ has: fresh.getByText("T4-L2-01 · v1.0.0", { exact: true }) }).last();
    await oldT4.getByText("Исходный ответ и версия задания").click();
    await expect(oldT4.locator("pre")).toContainText("−168");
    await fresh.getByRole("button", {name: "Контрольная", exact: true}).click();
    const oldT3 = fresh.locator("details div").filter({ has: fresh.getByText(`${saved.answers[0].problemId} · v${saved.answers[0].version}`, { exact: true }) }).last();
    await oldT3.getByText("Исходный ответ и версия задания").click();
    await expect(oldT3.locator("pre")).toContainText(saved.answers[0].problemId);
  } finally { await restored.close(); }
  await go(page, "formulas/FINAL");
  await expect(page.getByRole("heading", { name: "Формулы и условия применения" })).toBeVisible();
  await page.getByRole("link", { name: "Периодическая и эффективная ставка" }).click();
  await expect(page).toHaveURL(/formulas\/T1-F-EAR$/);
  await go(page, "review/T1");
  await noPageOverflow(page);
  await page.screenshot({ path: info.outputPath("topic.png"), fullPage: true });
  expect(errors).toEqual([]);
});

test("diagnostic and both fixed papers keep reserves hidden until submission", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await go(page, "practice/FINAL-B02");
  await expect(page.getByRole("heading", {name: "Экзаменационные задания"})).toBeVisible();
  await expect(page.getByText(/обещанное погашение/)).toHaveCount(0);
  await go(page, "exam/FINAL/diagnostic");
  await page.getByRole("button", { name: "Собрать FINAL-DIAGNOSTIC" }).click();
  await page.getByText("Конец второго года.", { exact: true }).click();
  await page.getByRole("button", { name: "Завершить и проверить" }).click();
  await expect(page.getByRole("heading", { name: "Что потренировать" })).toBeVisible();
  await expect(page.getByRole("link", { name: "D₀, D₁ и терминальная стоимость в DDM", exact: true })).toHaveAttribute("href", "#/practice/T2-Q-GORDON/diagnostic");
  await go(page, "exam/FINAL");
  await page.getByRole("button", { name: "Сохранить в архив и выбрать новый вариант" }).click();
  await openPreviousPapers(page);
  await page.getByRole("button", { name: "Собрать FINAL-FINALS-REHEARSAL", exact: true }).click();
  await expect(page.getByText("Полный разбор и эталон")).toHaveCount(0);
  await page.locator('[id="FINAL-Q01-price"]').fill("98,45");
  await page.getByLabel(/^Единица ответа:/).selectOption("rub");
  await page.reload();
  await expect(page.locator('[id="FINAL-Q01-price"]')).toHaveValue("98,45");
  await numericCase(page, 2, "FINAL-Q02", [["re","16","percent"],["price","52","rub"],["beta","0,95","multiple"]]);
  await numericCase(page, 3, "FINAL-Q03", [["ebit","80","million-rub"],["ni","45","million-rub"],["nwc","5","million-rub"],["fcff","30","million-rub"],["fcfe","22","million-rub"]]);
  await numericCase(page, 4, "FINAL-Q04", [["tv","650","million-rub"],["npv","434,82","million-rub"],["pi","3,90","multiple"]]);
  await numericCase(page, 5, "FINAL-Q05", [["bu","1,07","multiple"],["bl","1,29","multiple"],["re","15","percent"],["wacc","13,44","percent"]]);
  await numericCase(page, 6, "FINAL-Q06", [["ev","532,11","million-rub"],["e","432,11","million-rub"]]);
  await numericCase(page, 7, "FINAL-Q07", [["npv0","−0,64","million-rub"],["npv1","6,30","million-rub"],["option","6,94","million-rub"],["price","6,30","million-rub"]]);
  await page.getByRole("button", { name: "Вопрос 8", exact: true }).click();
  await page.getByText("FCFF и WACC.", { exact: true }).click();
  await page.getByText("FCFE и стоимость собственного капитала.", { exact: true }).click();
  await page.getByRole("button", { name: "Завершить и проверить" }).click();
  await expect(page.getByText("Полный разбор и эталон")).toHaveCount(8);
  await expect.poll(async () => (await readProgress(page))?.answers.length).toBe(14);
  const first = (await readProgress(page))!;
  expect(first.answers.slice(-8).map(answer => answer.score)).toEqual(Array(8).fill(1));
  await page.getByRole("button", { name: "Выбрать новый вариант" }).click();
  await openPreviousPapers(page);
  await page.getByRole("button", { name: "Собрать FINAL-FINALS-REHEARSAL", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("не хватает невиданных");
  await expect(page.getByRole("button", { name: "Разрешить знакомые и собрать FINAL-FINALS-REHEARSAL" })).toBeVisible();
  await openPreviousPapers(page);
  await page.getByRole("button", { name: "Собрать FINAL-REHEARSAL-B" }).click();
  await page.locator('[id="FINAL-B01-fv"]').fill("81,40");
  await page.locator('[id="FINAL-B01-pv"]').fill("67,27");
  for (const field of await page.getByLabel(/^Единица ответа:/).all()) await field.selectOption("thousand-rub");
  await numericCase(page, 2, "FINAL-B02", [["ytm","25","percent"],["expected","17,50","percent"]]);
  await numericCase(page, 3, "FINAL-B03", [["roa","18","percent"],["roe","24","percent"]]);
  await numericCase(page, 4, "FINAL-B04", [["irr","20","percent"],["npv","19,01","million-rub"]]);
  await numericCase(page, 5, "FINAL-B05", [["wd","40","percent"],["wacc","10,80","percent"]]);
  await numericCase(page, 6, "FINAL-B06", [["nii","36","million-rub"],["nim","4","percent"]]);
  await page.getByRole("button", { name: "Вопрос 7", exact: true }).click();
  await page.getByText("Капитал служит буфером для убытков.", { exact: true }).click();
  await page.getByText("Ликвидность помогает выполнять платежи в срок.", { exact: true }).click();
  await page.getByRole("button", { name: "Завершить и проверить" }).click();
  await expect(page.getByText("Полный разбор и эталон")).toHaveCount(7);
  await expect.poll(async () => (await readProgress(page))?.answers.length).toBe(21);
  const second = (await readProgress(page))!;
  expect(second.answers).toHaveLength(21);
  expect(second.answers.slice(-7).map(answer => answer.score)).toEqual(Array(7).fill(1));
  await expect(page.getByRole("link", { name: /^Лист A4 №/ })).toHaveCount(7);
  await noPageOverflow(page);
  await page.screenshot({ path: info.outputPath("exam-feedback.png") });
  expect(errors).toEqual([]);
});
