import { expect, test, type Locator, type Page } from "@playwright/test";
import type { Problem } from "../../src/content/types";
import { getTopicFlow, nextLessonFlow } from "../../src/exam/lesson-flow";
import t2 from "../../src/runtime/t2-pack";
import t6 from "../../src/runtime/t6-pack";
import { assertNoPageErrors, fillAnswer, readProgress, startIsolated } from "./helpers";

function activate(control: Locator) {
  return test.info().project.use.hasTouch ? control.tap() : control.click();
}

async function enterAnswer(page: Page, problem: Problem, selected = problem.correctOptionIds ?? [],
  values?: Record<string, string>) {
  for (const id of selected) {
    const option = problem.options!.find(candidate => candidate.id === id)!;
    const field = page.getByRole(problem.type === "single" ? "radio" : "checkbox", {
      name: option.label, exact: true,
    });
    if (test.info().project.use.hasTouch) await field.locator("xpath=..").tap();
    else await field.check();
    await expect(field).toBeChecked();
  }
  await fillAnswer(page, problem, { selected: [], values });
}

test("explicit T3 series deferral shows the continuation and still allows every deferred task", async ({ page }) => {
  await startIsolated(page);
  const samples = [["NWC","T3-04"],["LIQ","T3-07"],["RET","T3-08"],["DDM","T3-09"]];
  const block = page.getByRole("region", { name: "Продолжение обучения" });
  for (const [series, lesson] of samples) {
    const current = `#/practice/T3-V-${series}-0/full`;
    await page.goto(current);
    await activate(page.getByRole("button", { name: "Отложить оставшиеся варианты серии", exact: true }));
    await expect(page).toHaveURL(url => url.hash === current);
    await expect(block).toContainText("Отложено · 8 вариантов");
    await expect(block).toContainText("получены ответы на 0 из");
    await expect(block.getByRole("link", { name: /Перейти к T3-/ }).first()).toHaveAttribute(
      "href", `#/learn/${nextLessonFlow(lesson)!.id}/full`,
    );
    await activate(block.getByText("Вернуться к отложенным вариантам", { exact: true }));
    await activate(block.locator(`a[href="${current}"]`));
    await expect(page.getByRole("button", { name: "Отложить оставшиеся варианты серии", exact: true })).toBeVisible();
    expect((await readProgress(page))!.answers).toHaveLength(0);
  }
  await page.goto("#/practice/T3-V-NWC-0/topic");
  await activate(page.getByRole("button", { name: "Отложить оставшиеся варианты серии", exact: true }));
  const onward = block.getByRole("link", { name: /Следующее задание темы/ });
  await expect(onward).toHaveAttribute("href", "#/practice/T3-Q14/topic");
  await activate(onward);
  await expect(page).toHaveURL(/#\/practice\/T3-Q14\/topic$/);
  await assertNoPageErrors(page);
});

test("the topic queue retains its position, draft and separate unfinished exam", async ({ page }) => {
  await startIsolated(page);
  await page.goto("#/exam/T1/course-check");
  await activate(page.getByRole("button", { name: "Начать проверку по теме" }));
  await expect(page.locator(".question-title")).toBeVisible();
  const examId = (await readProgress(page))!.exam!.id;
  await page.goto("#/review/T2");
  await activate(page.getByRole("link", { name: "Все задания T2 · 36" }));
  const queue = getTopicFlow("T2")!.practiceIds;
  for (const id of queue.slice(0, 3)) {
    const problem = t2.content.problems.find(item => item.id === id)!;
    await expect(page).toHaveURL(url => url.hash === `#/practice/${id}/topic`);
    await enterAnswer(page, problem);
    await activate(page.getByRole("button", { name: "Проверить ответ" }));
    await expect.poll(async () => (await readProgress(page))?.answers.at(-1)?.score).toBe(1);
    await activate(page.getByRole("link", { name: /Следующее задание/ }));
  }
  const target = queue[3];
  const draft = page.getByRole("main").locator("input[inputmode=decimal]").first();
  await draft.fill("123,45");
  await page.goto("#/home/FINAL");
  await page.reload();
  const navigation = page.getByRole("navigation", { name: "Маршрут подготовки" });
  await expect(navigation.getByRole("link", { name: "К незавершённой работе" })).toHaveAttribute("href", "#/exam/T1/course-check");
  const resume = navigation.getByRole("link", { name: "Продолжить", exact: true });
  await expect(resume).toHaveAttribute("href", `#/practice/${target}/topic`);
  await activate(resume);
  await expect(draft).toHaveValue("123,45");
  expect((await readProgress(page))?.exam?.id).toBe(examId);
  await assertNoPageErrors(page);
});

for (const pack of [t2, t6]) {
  test(`${pack.id} full check keeps the result and scroll after visiting theory and A4`, async ({ page }) => {
    await startIsolated(page);
    const route = `#/exam/${pack.id}/course-check/full`;
    await page.goto(route);
    await activate(page.getByRole("button", { name: "Начать проверку по теме" }));
    await expect(page.locator(".question-title")).toBeVisible();
    const session = (await readProgress(page))!.exam!;
    const problem = pack.content.problems.find(item => item.id === session.problemIds[0])!;
    const wrong = problem.options?.find(option => !problem.correctOptionIds?.includes(option.id));
    await enterAnswer(page, problem, wrong ? [wrong.id] : [],
      Object.fromEntries(problem.stages.map(stage => [stage.id, "987654321"])));
    await activate(page.getByRole("button", { name: "Завершить и проверить", exact: true }));
    await activate(page.getByRole("button", { name: "Сдать неполную работу", exact: true }));
    await expect(page.getByRole("heading", { name: "Итог проверки по теме" })).toBeVisible();
    for (const source of ["Вернуться к экономической логике", "Открыть A4"]) {
      const link = page.locator(".feedback").first().getByRole("link", { name: source, exact: true });
      await link.evaluate(node => node.scrollIntoView({ block: "center" }));
      const destination = await link.getAttribute("href");
      await activate(link);
      await expect(page).toHaveURL(url => url.hash === destination);
      const context = (await readProgress(page))?.returnContext;
      expect(context?.route).toBe(route.slice(2));
      expect(context?.scrollY).toBeGreaterThan(0);
      await activate(page.getByRole("button", { name: "К результату контрольной", exact: true }));
      await expect(page).toHaveURL(url => url.hash === route);
      await expect(page.getByRole("heading", { name: "Итог проверки по теме" })).toBeVisible();
      await expect.poll(async () => Math.abs(await page.evaluate(() => scrollY) - context!.scrollY!)).toBeLessThan(4);
      expect((await readProgress(page))?.exam?.id).toBe(session.id);
    }
    const continued = page.getByRole("region", { name: "Итог проверки по теме" });
    await expect(continued.getByRole("link").first()).toHaveAttribute(
      "href", pack.id === "T2" ? "#/learn/T3-01/full" : "#/review/FINAL",
    );
    await assertNoPageErrors(page);
  });
}
