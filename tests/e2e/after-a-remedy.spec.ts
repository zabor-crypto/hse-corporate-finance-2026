import { expect, test, type Page } from "@playwright/test";
import { assessedStages } from "../../src/engine/grading/attempt";
import { unitPolicy } from "../../src/engine/grading/units";
import { isExamReserve } from "../../src/exam/coverage";
import { isCourseCheckPractice } from "../../src/exam/lesson-flow";
import finalPack from "../../src/runtime/final-pack";
import { assertCourseTarget } from "./course-targets";
import { assertNoPageErrors, readProgress, startIsolated } from "./helpers";

const paper = finalPack.registry.blueprints.find(blueprint => blueprint.id === "FINAL-READY-A-V3")!;
const numericRoutes: Record<string, Record<string, string>> = {
  "FINAL-READY-A1": { balance0: "learn/T1-01/exam-dated-balance", payment: "practice/T1-CP-02/after-a", balance1: "learn/T1-01/exam-dated-balance" },
  "FINAL-READY-A2-V2": { "max-default": "learn/T2-01/exam-debt-expected", ytm: "practice/T2-Q-READY-CREDIT/after-a" },
  "FINAL-READY-A3": { growth: "practice/T2-EXT-07/after-a", dividend: "practice/T2-EXT-07/after-a", tsr: "practice/T2-ED-N3/after-a" },
  "FINAL-READY-A4-V2": { collections: "learn/T3-04/direct-cfo", "advances-received": "learn/T3-04/direct-cfo", "customer-cash": "learn/T3-04/direct-cfo", cfo: "learn/T3-04/direct-cfo" },
  "FINAL-READY-A6": { early: "learn/T4-05/project-bridge", terminal: "learn/T4-05/T4-F-PROJECT-CASH", npv: "practice/T4-L2-02/after-a" },
  "FINAL-READY-A7": { debt: "learn/T2-01/T2-F-SPOT", beta: "practice/T5-ED-N2/after-a", wacc: "practice/T5-CP-01/after-a" },
  "FINAL-READY-A8-V2": { "explicit-pv": "learn/T6-01/finite-fcfe", "implied-liquidation": "learn/T6-01/finite-fcfe", "revised-price": "learn/T6-01/finite-fcfe" },
};

async function openVariantQuestion(page: Page, problemId: string) {
  await startIsolated(page);
  await page.goto("#/exam/FINAL/variant-a");
  await page.getByRole("button", { name: "Начать вариант A", exact: true }).click();
  const position = paper.slots.findIndex(slot => slot.problemIds?.[0] === problemId) + 1;
  await page.getByRole("button", { name: `Вопрос ${position}`, exact: true }).click();
}

function continuation(page: Page) {
  return page.getByRole("region", { name: "Дальше после варианта A" });
}

async function openRemedy(page: Page, route: string, skill: string) {
  const guide = continuation(page);
  const isPractice = route.startsWith("practice/");
  const action = isPractice ? "Практика после варианта A" : "Разобрать ошибку в учебнике";
  const target = guide.getByRole("link", { name: action, exact: true });
  await expect(guide).toContainText(skill);
  await expect(target).toHaveAttribute("href", `#/${route}`);
  await expect(guide.getByRole("link", { name: "Перейти к варианту B" })).toHaveAttribute("href", "#/exam/FINAL/variant-b");
  await expect.poll(async () => (await readProgress(page))?.answers.length).toBe(paper.slots.length);
  const submitted = await readProgress(page);
  await target.click();
  await assertCourseTarget(page, route);
  const [, , anchor] = route.split("/");
  const content = isPractice ? page.locator(".problem-prompt") : page.locator(`main [id="${anchor}"]`);
  await expect(content).toBeVisible();
  const opened = await content.innerText();
  if (isPractice) {
    await expect(page.getByRole("link", { name: "К пробнику B без отработки" })).toBeVisible();
    await page.getByRole("link", { name: "К результату варианта A", exact: true }).click();
  } else {
    await expect(page.getByRole("link", { name: "К пробнику B", exact: true })).toHaveAttribute("href", "#/exam/FINAL/variant-b");
    await page.getByRole("button", { name: "К результату варианта A", exact: true }).click();
  }
  await expect(guide).toBeVisible();
  expect((await readProgress(page))?.answers).toEqual(submitted?.answers);
  await assertNoPageErrors(page);
  return { skill, action, href: `#/${route}`, opened: opened.slice(0, 450) };
}

test("after A numbers route every assessed stage", async () => {
  const assessed = finalPack.content.problems.filter(problem => paper.slots.some(slot => slot.problemIds?.[0] === problem.id));
  expect(Object.keys(numericRoutes).sort()).toEqual(assessed.filter(problem => problem.stages.length > 0).map(problem => problem.id).sort());
  for (const problem of assessed.filter(problem => problem.stages.length > 0))
    expect(Object.keys(numericRoutes[problem.id]).sort()).toEqual(assessedStages(problem, "exam").map(stage => stage.id).sort());
});

for (const [problemId, stages] of Object.entries(numericRoutes)) {
  const problem = finalPack.content.problems.find(candidate => candidate.id === problemId)!;
  for (const [stageId, route] of Object.entries(stages)) {
    test(`after A ${problemId}/${stageId}`, async ({ page }, testInfo) => {
      await openVariantQuestion(page, problemId);
      const stage = problem.stages.find(item => item.id === stageId)!;
      await page.locator(`[id="${problemId}-${stageId}"]`).fill(String(stage.expected + 31));
      await page.locator(`[id="${problemId}-${stageId}-unit"]`).selectOption(unitPolicy(stage.unit).referenceUnit);
      await page.getByRole("button", { name: "Завершить и проверить" }).click();
      if (route.startsWith("practice/")) {
        const problemId = route.split("/")[1];
        expect(problemId).not.toMatch(/^FINAL-/);
        expect(isExamReserve(problemId)).toBe(false);
        expect(isCourseCheckPractice(problemId)).toBe(false);
      }
      const witness = await openRemedy(page, route, stage.label);
      if (route.endsWith("/direct-cfo")) expect(witness.opened).toContain("обязательств по полученным авансам");
      if (route.endsWith("/finite-fcfe")) expect(witness.opened).toContain("FCFE");
      await testInfo.attach("after-A remediation", { contentType: "application/json", body: JSON.stringify(witness) });
    });
  }
}

const riskKey = "FINAL-READY-A5-V2";
const riskCases = [
  { wrong: "a", selected: ["c"], route: "learn/T2-03/exam-scenario-beta", skill: "линии рынка капитала (CML)" },
  { wrong: "b", selected: ["a", "c", "b"], route: "learn/T2-03/T2-F-CAPM", skill: "отдельной акции и требуемая доходность по CAPM" },
  { wrong: "c", selected: ["a"], route: "learn/T2-03/T2-F-PORTFOLIO", skill: "Взвешенная бета и ковариация" },
  { wrong: "d", selected: ["a", "c", "d"], route: "learn/T2-01/exam-debt-expected", skill: "Ожидаемая доходность рискованной облигации" },
];

for (const item of riskCases) {
  test(`after A ${riskKey} differing option ${item.wrong}`, async ({ page }, testInfo) => {
    await openVariantQuestion(page, riskKey);
    for (const id of item.selected) await page.locator(`input[name="${riskKey}"][value="${id}"]`).check();
    await page.getByRole("button", { name: "Завершить и проверить" }).click();
    await expect(page.locator('[id^="exam-answer-"]').getByRole("link", { name: "Вернуться к экономической логике" }))
      .toHaveAttribute("href", `#/${item.route}`);
    const witness = await openRemedy(page, item.route, item.skill);
    await testInfo.attach("after-A remediation", { contentType: "application/json", body: JSON.stringify(witness) });
  });
}

test("after A multiple selection errors open the complete explanation without guessing a skill", async ({ page }) => {
  await openVariantQuestion(page, riskKey);
  await page.locator(`input[name="${riskKey}"][value="d"]`).check();
  await page.getByRole("button", { name: "Завершить и проверить" }).click();
  const guide = continuation(page);
  const solution = page.locator('[id^="exam-answer-"] details.solution-explanation');
  await expect(guide.getByRole("link", { name: "Разобрать ошибку в учебнике" })).toHaveCount(0);
  await expect(solution).not.toHaveAttribute("open", "");
  await guide.getByRole("button", { name: "Разобрать все утверждения" }).click();
  await expect(solution).toHaveAttribute("open", "");
  await expect(solution.locator("summary").first()).toBeFocused();
  await expect(solution.locator(":scope > ul > li")).toHaveCount(4);
  await expect(solution).toContainText("Ожидаемая выплата равна");
  await guide.getByRole("link", { name: "Перейти к варианту B" }).click();
  await expect(page.getByRole("button", { name: "Начать вариант B" })).toBeVisible();
});

test("after A a previously opened practice task is labelled as a repeat", async ({ page }) => {
  await startIsolated(page);
  await page.goto("#/practice/T1-CP-02");
  await expect(page.locator(".problem-prompt")).toBeVisible();
  await expect.poll(async () => Object.keys((await readProgress(page))?.exposures ?? {})).toContain("T1-CP-02@1.0.0");
  await page.goto("#/exam/FINAL/variant-a");
  await page.getByRole("button", { name: "Начать вариант A", exact: true }).click();
  await page.locator('[id="FINAL-READY-A1-payment"]').fill("5");
  await page.locator('[id="FINAL-READY-A1-payment-unit"]').selectOption("rub");
  await page.getByRole("button", { name: "Завершить и проверить" }).click();
  const guide = continuation(page);
  await expect(guide).toContainText("Повтор знакомого условия");
  await expect(guide.getByRole("link", { name: "Практика после варианта A" })).toHaveAttribute("href", "#/practice/T1-CP-02/after-a");
});
