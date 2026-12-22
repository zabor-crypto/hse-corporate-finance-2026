import { courseProgram } from "../../src/exam/course-program";
import { blankProgress } from "../../src/storage/progress";
import { expect, test, type Page } from "@playwright/test";
import { assertNoPageErrors, importProgress, noPageOverflow, readProgress, startIsolated } from "./helpers";

const formatExamples = [
  { topic: "T1", single: ["S1", "c"], multi: ["M2", "ac"], open: "O1", chain: ["N1", ["112,65", "121.67"], ["thousand-rub", "thousand-rub"]], one: ["T1-CP-03", "growth", "20", "percent"] },
  { topic: "T2", single: ["S1", "d"], multi: ["M1", "ac"], open: "O1", chain: ["N1", ["93,60", "80.99"], ["rub", "rub"]], one: ["T2-CP-01", "yield", "10", "percent"] },
  { topic: "T3", single: ["S1", "b"], multi: ["M1", "acd"], open: "O1", chain: ["N1", ["300", "−300", "30"], ["rub", "rub", "rub"]], one: ["T3-Q07", "fcff", "34", "million-rub"] },
  { topic: "T4", single: ["S2", "b"], multi: ["M3", "abd"], open: "O1", chain: ["N2", ["37,50", "22", "1,375"], ["million-rub", "percent", "multiple"]], one: ["T4-A04", "npv", "−97,78", "million-rub"] },
  { topic: "T5", single: ["S1", "c"], multi: ["M1", "ac"], open: "O1", chain: ["N2", ["11,33", "31,25", "14.55"], ["percent", "million-rub", "million-rub"]], one: ["T5-CFX-N1", "f1", "29,32", "million-rub"] },
  { topic: "T6", single: ["S2", "d"], multi: ["M1", "bc"], open: "O1", chain: ["N2", ["−1,64", "9,27", "10.91"], ["million-rub", "million-rub", "million-rub"]], one: ["T6-Q-TV", "answer", "412", "million-rub"] },
] as const;

async function practice(page: Page, id: string) {
  await page.goto(`#/practice/${id}`);
  await expect(page.locator("main")).toHaveAttribute("data-learning-route", `practice/${id}`);
  await expect(page.locator(".problem-prompt")).toBeVisible();
  await expect(page.locator(".feedback")).toHaveCount(0);
}
const submit = (page: Page) => page.getByRole("button", { name: /Проверить ответ/ }).click();

async function returnWithDraft(page: Page) {
  const back = page.getByRole("button", { name: "К заданию · продолжить с черновиком" });
  await expect(back).toBeVisible();
  await back.click();
}

async function reloadWrittenQuestion(page: Page, index: number, answer: string) {
  const question = page.getByRole("button", { name: `Вопрос ${index + 1}`, exact: true });
  await question.click();
  const response = page.getByRole("textbox", { name: "Свободный ответ" });
  await response.fill(answer);
  await page.reload();
  await expect(response).toHaveValue(answer);
  await expect(question).toHaveClass(/\bcurrent\b/);
  await expect(page.getByRole("button", { name: "Восстановить найденный черновик явно" })).toHaveCount(0);
}

for (const example of formatExamples) {
  test(`${example.topic}: five formats render and submit through the shared editor`, async ({ page }) => {
    await startIsolated(page);
    const prefix = `${example.topic}-CFX-`;
    for (const [suffix, key] of [example.single, example.multi]) {
      await practice(page, prefix + suffix);
      const original = await page.locator(".option input").evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).value));
      expect(original).toHaveLength(4);
      const reverse = !!(await page.locator("main strong").filter({ hasText: /^неверных$/ }).count());
      for (const option of key) await page.locator(`.option input[value="${option}"]`).check();
      await page.reload();
      await expect(page.locator(".option")).toHaveCount(4);
      expect(await page.locator(".option input").evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).value))).toEqual(original);
      await submit(page);
      await expect(page.locator(".feedback")).toContainText("100%");
      if (reverse) await expect(page.locator(".feedback li").first()).toContainText(/утверждение (не)?верно/);
    }
    const openId = prefix + example.open;
    const textAnswer = "Мой собственный условный вывод для проверки интерфейса.";
    await practice(page, openId);
    await expect(page.getByText("Пример содержательного объяснения")).toHaveCount(0);
    await page.getByRole("textbox", { name: "Свободный ответ" }).fill(textAnswer);
    await submit(page);
    const feedback = page.locator(".feedback");
    await expect(feedback.getByRole("checkbox")).toHaveCount(3);
    await feedback.getByRole("checkbox").first().check();
    await expect(feedback.getByRole("status", { name: "Сохранение отметок рубрики" })).toContainText("сохранены");
    await expect.poll(async () => {
      const progress = await readProgress(page);
      const answer = progress?.answers.at(-1);
      if (answer?.problemId !== openId) return null;
      return {
        reasoning: answer.userResponse.values.reasoning,
        objectiveScore: answer.objectiveScore ?? null,
        review: progress?.reasoningReviews?.find(review => review.answerId === answer.id)?.checkedIndices,
      };
    }).toEqual({ reasoning: textAnswer, objectiveScore: null, review: [0] });
    await practice(page, prefix + example.chain[0]);
    const numbers = page.locator('main input[inputmode="decimal"]');
    const units = page.getByLabel(/^Единица ответа/);
    await expect(numbers).toHaveCount(example.chain[1].length);
    for (const [index, value] of example.chain[1].entries()) {
      await numbers.nth(index).fill(value);
      await units.nth(index).selectOption(example.chain[2][index]);
    }
    await submit(page);
    await expect(page.locator(".feedback")).toContainText("100%");
    await practice(page, example.one[0]);
    await expect(page.locator('main input[inputmode="decimal"]')).toHaveCount(1);
    await page.locator(`[id="${example.one[0]}-${example.one[1]}"]`).fill(example.one[2]);
    await page.getByLabel(/^Единица ответа/).selectOption(example.one[3]);
    await submit(page);
    await expect(page.locator(".feedback")).toContainText("100%");
    await noPageOverflow(page);
    await assertNoPageErrors(page);
  });
}

test("the six-topic route permits skipping study tasks and submitting incomplete work without diagnosis", async ({ page }, info) => {
  test.setTimeout(240_000);
  await startIsolated(page);
  await page.getByRole("button", { name: "Начать с первой темы" }).click();
  const visited: string[] = [];
  const submitted: string[] = [];
  const skipped: string[] = [];
  for (const [topicIndex, { topic, lessons, check }] of courseProgram.entries()) {
    const routes = [`review/${topic}`, ...lessons.flatMap(l => [`learn/${l.id}`, ...l.practice.map(id => `practice/${id}`)]), `exam/${topic}/course-check`];
    for (const [i, route] of routes.entries()) {
      await expect(page.locator("main")).toHaveAttribute("data-learning-route", route);
      visited.push(route);
      const following = routes[i + 1];
      if (!following) break;
      const firstPractice = route === `practice/${lessons[0].practice[0]}`;
      if (firstPractice) {
        await expect(page.locator(".problem-prompt")).toBeVisible();
        const text = page.getByRole("textbox", { name: "Свободный ответ" });
        const options = page.locator(".option input");
        if (await text.count()) await text.fill("Синтетическое объяснение для репетиции маршрута.");
        else if (await options.count()) await options.first().check();
        else await page.locator('main input[inputmode="decimal"]').first().fill("1");
        await submit(page);
        await expect(page.locator(".feedback")).toBeVisible();
        submitted.push(route);
      }
      const label = route.startsWith("review/") ? "Начать урок" : route.startsWith("learn/") ? "К самостоятельной задаче" :
        !firstPractice ? "Перейти дальше без ответа" : following.startsWith("learn/") ? "Следующий урок" :
        following.startsWith("exam/") ? "Проверить себя по теме" : "Следующая задача";
      const onward = page.getByRole("main").getByRole("link", { name: label, exact: true });
      await expect(onward, `${route} → ${label}`).toHaveCount(1);
      await onward.click();
      await expect(page).toHaveURL(url => url.hash === `#/${following}`);
      if (!firstPractice && route.startsWith("practice/")) skipped.push(route);
    }
    const nextTopic = courseProgram[topicIndex + 1]?.topic;
    const destination = nextTopic ? `review/${nextTopic}` : "review/FINAL";
    const onward = page.locator("main").getByRole("link", {
      name: nextTopic ? "Перейти к следующей теме" : "Продолжить с оглавления", exact: true,
    });
    await page.getByRole("button", { name: "Начать проверку по теме" }).click();
    await expect(page.locator(".exam-navigation button")).toHaveCount(check.length);
    await expect(onward).toHaveCount(0);
    await expect.poll(async () => (await readProgress(page))?.exam?.problemIds).toEqual(check.map(([id]) => id));
    const openIndex = check.findIndex(([, kind]) => kind === "open");
    expect(openIndex, `${topic}: открытое задание в контрольной`).toBeGreaterThanOrEqual(0);
    const openId = check[openIndex][0];
    const textAnswer = "Позиция и ответ должны пережить перезагрузку.";
    await reloadWrittenQuestion(page, openIndex, textAnswer);
    await page.getByRole("button", { name: "Завершить и проверить" }).click();
    const confirmation = page.getByRole("region", { name: "Подтверждение неполной сдачи" });
    await expect(confirmation).toContainText(`Пропущено ${check.length - 1}`);
    await confirmation.getByRole("button", { name: "Сдать неполную работу" }).click();
    await expect(page.getByRole("heading", { name: "Итог проверки по теме" })).toBeVisible();
    await expect.poll(async () => {
      const progress = await readProgress(page);
      return progress?.answers.find(answer => answer.id === `${progress.exam?.id}:${openId}`)?.userResponse.values.reasoning;
    }).toBe(textAnswer);
    await expect(onward).toHaveCount(1);
    await onward.click();
    await expect(page).toHaveURL(url => url.hash === `#/${destination}`);
  }
  await expect(page).toHaveURL(/\/review\/FINAL$/);
  await page.goto("#/exam/FINAL/comprehensive");
  await page.getByRole("button", { name: "Начать комплексную проверку" }).click();
  await expect(page.locator(".exam-navigation button")).toHaveCount(8);
  await page.getByRole("button", { name: "Завершить и проверить" }).click();
  await page.getByRole("link", { name: "К пробнику A" }).click();
  await page.getByRole("button", { name: "Начать вариант A" }).click();
  await expect(page.locator(".exam-navigation button")).toHaveCount(9);
  await expect(page.locator(".feedback")).toHaveCount(0);
  await page.getByRole("button", { name: "Завершить и проверить" }).click();
  const afterA = page.getByRole("region", { name: "Дальше после варианта A" });
  await expect(afterA.getByRole("link", { name: "Практика после варианта A" })).toHaveCount(0);
  await afterA.getByRole("link", { name: "Перейти к варианту B", exact: true }).click();
  await expect(page).toHaveURL(/\/exam\/FINAL\/variant-b$/);
  await page.getByRole("button", { name: "Начать вариант B" }).click();
  await expect(page.locator(".exam-navigation button")).toHaveCount(9);
  const history = await readProgress(page);
  expect(history?.learningPath?.scenario).toBe("course");
  expect(history?.answers.some(answer => /^FINAL-D0/.test(answer.problemId))).toBe(false);
  await assertNoPageErrors(page);
  expect(submitted).toHaveLength(courseProgram.length);
  expect(skipped.length + submitted.length).toBe(courseProgram.reduce((n, topic) => n + topic.lessons.reduce((sum, lesson) => sum + lesson.practice.length, 0), 0));
  await info.attach("course-route", { body: JSON.stringify({ visited, submitted, skipped, B: history?.exam?.problemIds }, null, 2), contentType: "application/json" });
});

test("T1 course overview and lesson offer one visible primary action each", async ({ page }) => {
  await startIsolated(page);
  await page.getByRole("button", { name: "Начать с первой темы", exact: true }).click();
  await expect(page).toHaveURL(/#\/review\/T1$/);
  const main = page.getByRole("main");
  const start = main.getByRole("link", { name: "Начать урок", exact: true });
  await expect(start).toHaveCount(1);
  await expect(start).toBeInViewport();
  await expect(main.getByRole("link", { name: "Открыть урок", exact: true })).toHaveCount(0);
  await expect(main.getByRole("link", { name: "Начать самостоятельную задачу" })).toHaveCount(0);
  await expect(main.getByRole("link", { name: "Дополнительная практика" })).toHaveCount(0);
  for (const [id] of courseProgram[0].check) {
    await expect(main.locator(`a[href="#/practice/${id}"]`)).toHaveCount(0);
  }
  await start.click();
  await expect(page).toHaveURL(/#\/learn\/T1-01$/);
  const brief = main.getByRole("region", { name: "Краткий разбор" });
  await expect(brief.locator("math")).toBeVisible();
  await expect(brief).toContainText("48,70 млн ₽");
  await expect(main.getByRole("link", { name: "Закрепить в практике" })).toHaveCount(0);
  const practice = main.getByRole("link", { name: "К самостоятельной задаче", exact: true });
  await expect(practice).toHaveCount(1);
  await practice.click();
  await expect(page).toHaveURL(/#\/practice\/T1-CFX-M1$/);
  await noPageOverflow(page);
});

test("a correct unaided T4 answer advances the course from S2 through N5 to M5", async ({ page }) => {
  await startIsolated(page);
  const progress = blankProgress();
  const route = "practice/T4-CFX-S2";
  progress.learningPath = { scenario: "course", route, step: route, scroll: 0 };
  await importProgress(page, progress);
  await practice(page, "T4-CFX-S2");
  await page.locator('.option input[value="b"]').check();
  await submit(page);
  const onward = page.getByRole("main").getByRole("link", { name: "Следующая задача", exact: true });
  await expect(onward).toHaveCount(1);
  await onward.click();
  await expect(page).toHaveURL(/#\/practice\/T4-CFX-N5$/);
  for (const [i, value] of ["20", "26", "1"].entries()) {
    await page.locator('main input[inputmode="decimal"]').nth(i).fill(value);
    await page.getByLabel(/^Единица ответа/).nth(i).selectOption(["percent", "percent", "multiple"][i]);
  }
  await submit(page);
  await expect(page.locator(".feedback")).toContainText("100%");
  await expect(page.locator(".feedback")).toContainText("обращение к помощи не отмечено");
  await expect(page.getByRole("link", { name: "Продолжить практику" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Новая задача на этот механизм" })).toHaveCount(0);
  await expect(onward).toHaveCount(1);
  await onward.click();
  await expect(page).toHaveURL(/#\/practice\/T4-CFX-M5$/);
  await expect.poll(async () => {
    const saved = await readProgress(page);
    return { step: saved?.learningPath?.step, openedO2: Object.keys(saved?.exposures ?? {}).some(key => key.startsWith("T4-CFX-O2@")) };
  }).toEqual({ step: "practice/T4-CFX-M5", openedO2: false });
  await assertNoPageErrors(page);
});

test("T3 topic check restores question position and draft on an immediate reload", async ({ page }) => {
  await startIsolated(page);
  await page.goto("#/exam/T3/course-check");
  await page.getByRole("button", { name: "Начать проверку по теме" }).click();
  const check = courseProgram.find(topic => topic.topic === "T3")!.check;
  await expect(page.locator(".exam-navigation button")).toHaveCount(check.length);
  const openIndex = check.findIndex(([, kind]) => kind === "open");
  expect(openIndex).toBeGreaterThan(0);
  const problemId = check[openIndex][0];
  const answer = "Структура продаж сдвинулась в сторону более дешёвого товара.";
  await reloadWrittenQuestion(page, openIndex, answer);
  await expect.poll(async () => {
    const progress = await readProgress(page);
    const session = progress?.exam;
    if (!session) return null;
    const key = `exam:${session.id}:${problemId}@${session.versions[problemId]}`;
    return { index: session.questionIndex, draft: progress?.drafts[key]?.values.reasoning };
  }).toEqual({ index: openIndex, draft: answer });
  await assertNoPageErrors(page);
});

test("D02 returns to the same answer and then tests a new dividend schedule", async ({ page }, info) => {
  test.setTimeout(120_000);
  await startIsolated(page);
  await page.screenshot({ path: info.outputPath("first-entry.png") });
  await page.getByRole("link", { name: "Найти слабые темы" }).click();
  await page.getByRole("button", { name: "Собрать FINAL-DIAGNOSTIC" }).click();
  for (const [index, option] of [1, 0, 0, 1, 2, 2].entries()) {
    await page.getByRole("button", { name: `Вопрос ${index + 1}`, exact: true }).click();
    await page.locator(".option").nth(option).click();
    if (index === 2) await page.locator(".option").nth(1).click();
  }
  await page.getByRole("button", { name: "Завершить и проверить" }).click();
  await page.getByRole("link", { name: "D₀, D₁ и терминальная стоимость в DDM", exact: true }).click();
  await expect(page).toHaveURL(/\/practice\/T2-Q-GORDON\/diagnostic$/);
  const price = page.locator("#T2-Q-GORDON-answer");
  await price.fill("57,14");
  await page.getByLabel(/^Единица ответа/).selectOption("million-rub");
  await submit(page);
  await page.getByRole("link", { name: "Вернуться к экономической логике" }).click();
  await page.reload();
  await returnWithDraft(page);
  await expect(price).toHaveValue("57,14");
  await expect(page.getByLabel(/^Единица ответа/)).toHaveValue("million-rub");
  await expect(price).toBeFocused();
  await expect(price).toBeInViewport({ ratio: 1 });
  await price.fill("60");
  await submit(page);
  await expect(page.locator(".feedback")).toContainText("использовалась помощь");
  await page.getByRole("link", { name: /Задание с другой датой дивиденда .* входит в проверку темы/ }).click();
  await expect(page).toHaveURL(/\/practice\/T2-CFX-N1\/diagnostic$/);
  await expect(page.locator(".feedback")).toHaveCount(0);
  await expect(page.getByText("93,6", { exact: false })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("unassisted-transfer.png"), fullPage: true });
  for (const [i, value] of ["93,60", "80,99"].entries()) {
    await page.locator('main input[inputmode="decimal"]').nth(i).fill(value);
    await page.getByLabel(/^Единица ответа/).nth(i).selectOption("rub");
  }
  await submit(page);
  await expect(page.locator(".feedback")).toContainText("100%");
  await expect(page.locator(".feedback")).toContainText("обращение к помощи не отмечено");
  await expect.poll(async () => (await readProgress(page))?.answers.at(-1)?.problemId).toBe("T2-CFX-N1");
  const history = await readProgress(page);
  expect(history?.learningPath?.scenario).toBe("diagnostic");
  await assertNoPageErrors(page);
  await info.attach("diagnostic-route", { body: JSON.stringify({ scenario: history?.learningPath?.scenario,
    attempts: history?.answers.map(({ problemId, score, assessmentContext }) => ({ problemId, score, assisted: assessmentContext?.assistanceUsed })) }, null, 2), contentType: "application/json" });
});

test("T4 reverse choices, partial chain and nominal cash flow transfer share one mobile-ready history", async ({ page }, info) => {
  test.setTimeout(120_000);
  await startIsolated(page);
  await practice(page, "T4-CFX-M3");
  await expect(page.locator("main strong").filter({ hasText: /^неверных$/ })).toBeVisible();
  await page.locator('.option input[value="c"]').check();
  await submit(page);
  await expect(page.locator(".feedback")).toContainText("лишний выбор");
  await expect(page.locator(".feedback")).toContainText("нужный вариант пропущен");
  await practice(page,"T4-CFX-N2");
  for (const [i, value] of ["37,50", "18", "1,38"].entries()) {
    await page.locator('main input[inputmode="decimal"]').nth(i).fill(value);
    await page.getByLabel(/^Единица ответа/).nth(i).selectOption(["million-rub","percent","multiple"][i]);
  }
  await submit(page);
  await expect(page.locator(".feedback")).toContainText("67%");
  await expect(page.locator("#T4-CFX-N2-f3")).toBeFocused();
  await page.getByRole("link", { name: "Вернуться к экономической логике" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await returnWithDraft(page);
  await expect(page.locator("#T4-CFX-N2-f3")).toBeFocused();
  await expect(page.locator("#T4-CFX-N2-f3")).toBeInViewport({ ratio: 1 });
  await expect(page.locator("#T4-CFX-N2-f4")).toHaveValue("1,38");
  await expect(page.getByLabel(/^Единица ответа/).nth(2)).toHaveValue("multiple");
  await expect.poll(async () => {
    const progress = await readProgress(page);
    const attempt = progress?.answers.filter(answer => answer.problemId === "T4-CFX-N2").at(-1);
    return attempt && progress?.drafts[`practice:${attempt.problemId}@${attempt.version}`]?.assistanceUsed;
  }).toBe(true);
  await page.screenshot({ path: info.outputPath("partial-chain-390.png"), fullPage: true });
  await practice(page,"T4-CFX-S2");
  await page.locator('.option input[value="a"]').check();
  await submit(page);
  await page.getByRole("link", { name: "Вернуться к экономической логике" }).click();
  await expect(page).toHaveURL(/\/learn\/T4-05\/inflation-financing$/);
  await returnWithDraft(page);
  await page.locator('.option input[value="b"]').check();
  await submit(page);
  await page.getByRole("link", { name: /^Следующее задание/ }).click();
  await expect(page).toHaveURL(/\/practice\/T4-CFX-N5$/);
  await page.getByRole("button", { name: "Открыть объяснение · отметить помощь", exact: true }).click();
  await returnWithDraft(page);
  for (const [i, value] of ["20", "26", "1"].entries()) {
    await page.locator('main input[inputmode="decimal"]').nth(i).fill(value);
    await page.getByLabel(/^Единица ответа/).nth(i).selectOption(["percent", "percent", "multiple"][i]);
  }
  await submit(page);
  await expect(page.locator(".feedback")).toContainText("100%");
  await expect(page.locator(".feedback")).toContainText("использовалась помощь");
  await page.getByRole("link", { name: /Дополнительное объяснение/ }).click();
  await expect(page).toHaveURL(/\/practice\/T4-CFX-O2$/);
  await page.getByRole("textbox", { name: "Свободный ответ" }).fill("Приходы растут с ценами, фиксированные расходы сохраняются в номинале. Сначала пересобираю ряд по датам, затем нахожу его корень.");
  await submit(page);
  await page.locator(".feedback").getByRole("checkbox").first().check();
  await expect(page.getByRole("status", { name: "Сохранение отметок рубрики" })).toContainText("сохранены");
  await noPageOverflow(page);
  await assertNoPageErrors(page);
  await info.attach("T4-route", { body: JSON.stringify((await readProgress(page))?.answers.map(({ problemId, score, reasoningStatus }) => ({ problemId, score, reasoningStatus })), null, 2), contentType: "application/json" });
});
