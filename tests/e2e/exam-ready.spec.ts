import {test,expect} from '@playwright/test';
import finalPack from '../../src/runtime/final-pack';
import {assessedStages} from '../../src/engine/grading/attempt';
import {isFreeTextProblem,readyObjectiveSummary} from '../../src/exam/ready-answer';
import {readProgress,referenceUnit} from './helpers';
for(const variant of ['FINAL-READY-A-V3','FINAL-READY-B']) {
 test(`${variant}: independent paper, text reload, separate score and persisted rubric`,async({page},info)=>{
  const label = variant === 'FINAL-READY-A-V3' ? 'Начать вариант A' : 'Начать вариант B';
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto('./#/catalog/FINAL');await expect(page.locator('main h1')).toBeVisible();
  await expect(page.locator('a[href^="#/practice/FINAL-READY-"]')).toHaveCount(0);
  await page.goto('#/practice/FINAL');await expect(page.locator('main h1')).toBeVisible();
  await expect(page.locator('a[href^="#/practice/FINAL-READY-"]')).toHaveCount(0);
  await page.goto('#/exam/FINAL');await expect(page.locator('main h1')).toHaveText('Выберите пробный экзамен');
  const template=finalPack.registry.blueprints.find(b=>b.id===variant);expect(template,'Accepted READY blueprint must be actually registered').toBeTruthy();
  await expect(page.getByLabel('Номер набора (seed)',{exact:true})).not.toBeVisible();
  await expect(page.getByRole('button',{name:label,exact:true})).toBeVisible();
  await page.getByRole('button',{name:label,exact:true}).click();await expect(page.locator('.question-title')).toHaveText('Задание 1');
  const session=(await readProgress(page))!.exam!;expect(session.paper!.blueprint).toEqual(template);expect(session.problemIds.length).toBeGreaterThan(2);
  expect(session.seenProblemIds).toEqual([]);
  const bank=session.problemIds.map(id=>finalPack.content.problems.find(p=>p.id===id)!);
  expect(bank.every(Boolean)).toBe(true);expect(bank.some(isFreeTextProblem)).toBe(true);expect(bank.some(p=>p.options)).toBe(true);expect(bank.some(p=>!p.options&&!isFreeTextProblem(p))).toBe(true);
  // Numerical values below are a UI/roundtrip regression, not the independent economic oracle.
  // The content reviewer independently recomputes the author keys before acceptance.
  for(let i=0;i<bank.length;i++){
   const p=bank[i];await page.getByRole('button',{name:`Вопрос ${i+1}`,exact:true}).click();
   await expect(page.locator('.problem-prompt')).toHaveText(p.independent?.prompt??p.prompt);
   await expect(page.locator('.feedback,.hint,.assumptions,.support-card,.rubric-item')).toHaveCount(0);
   if(isFreeTextProblem(p)){
    const text=`Синтетический ответ ${i}: сопоставляю даты, риск и экономическую альтернативу.\nДругие формулировки не должны получать автоматический балл.`;
    await page.getByLabel('Свободный ответ',{exact:true}).fill(text);
    await expect(page.locator('main')).not.toContainText(p.reasoning!.sampleAnswer);
    for(const criterion of p.reasoning!.rubric)await expect(page.locator('main')).not.toContainText(criterion);
    await page.reload();await page.getByRole('button',{name:`Вопрос ${i+1}`,exact:true}).click();await expect(page.getByLabel('Свободный ответ',{exact:true})).toHaveValue(text);
   }else if(p.options){
    for(const id of p.correctOptionIds??[])await page.locator(`.option input[value="${id}"]`).check();
   }else for(const s of assessedStages(p,'exam')){
    await page.locator(`[id="${p.id}-${s.id}"]`).fill(String(s.expected).replace('.',','));
    await page.getByLabel(`Единица ответа: ${s.label}`,{exact:true}).selectOption(referenceUnit(s.unit));
   }
  }
  await page.getByRole('button',{name:'Завершить и проверить',exact:true}).click();await expect(page.locator('main h1')).toContainText('100%');
  await expect.poll(async()=> (await readProgress(page))!.answers.length).toBe(bank.length);
  let data=(await readProgress(page))!,records=data.answers,free=records.filter(r=>isFreeTextProblem(r.problemSnapshot as any));
  expect(readyObjectiveSummary(records).score).toBe(1);expect(free.every(r=>r.objectiveScore===undefined&&r.stageResults.length===0)).toBe(true);
  expect(data.exam!.paper).toEqual(session.paper);expect(data.exam!.finishedAt).toBeTruthy();
  const first=page.locator('.feedback').filter({has:page.getByRole('heading',{name:'Свободный ответ · самопроверка',exact:true})}).first();
  await expect(first).toContainText('Объективный балл за текст не выставляется');await first.getByRole('checkbox').first().check();
  // Rubric marks use the existing asynchronous metadata transaction, not the raw-input journal.
  // Observe the actual canonical record before requiring reload persistence.
  await expect.poll(async()=> (await readProgress(page))?.reasoningReviews?.filter(r=>r.answerId===free[0].id).at(-1)?.checkedIndices.includes(0)).toBe(true);
  await expect(first.getByRole('status',{name:'Сохранение отметок рубрики'})).toHaveText('Отметки сохранены на устройстве.');
  await page.reload();await expect(page.locator('main h1')).toContainText('100%');await expect(first.getByRole('checkbox').first()).toBeChecked();
  await first.getByRole('checkbox').first().uncheck();
  await expect.poll(async()=> (await readProgress(page))?.reasoningReviews?.filter(r=>r.answerId===free[0].id).at(-1)?.checkedIndices.includes(0)).toBe(false);
  await expect(first.getByRole('status',{name:'Сохранение отметок рубрики'})).toHaveText('Отметки сохранены на устройстве.');
  await page.reload();await expect(first.getByRole('checkbox').first()).not.toBeChecked();
  const sheet=page.locator('a[href^="#/sheets/FINAL/sheet-"]').first();await expect(sheet).toBeVisible();
  const sheetHref=(await sheet.getAttribute('href'))!;await sheet.click();await expect(page.locator('main h1')).toHaveText('Рабочие листы A4');
  await expect(page.locator(`[id="${sheetHref.split('/').at(-1)}"]`)).toBeInViewport();
  await page.goBack();await expect(page.locator('main h1')).toContainText('100%');

  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await first.scrollIntoViewIfNeeded();await page.screenshot({path:info.outputPath(`${variant}-free-review.png`),fullPage:false,scale:'css',animations:'disabled'});
  await page.getByRole('button',{name:'Выбрать новый вариант',exact:true}).click();
  // An explicit repeat cannot be represented as unseen.
  await page.getByLabel('Только задания без прежних показов и попыток в этой истории',{exact:true}).uncheck();
  await page.getByRole('button',{name:label,exact:true}).click();await expect(page.locator('.question-title')).toBeVisible();
  expect((await readProgress(page))!.exam!.seenProblemIds?.length).toBeGreaterThan(0);
  expect(errors).toEqual([]);
 });
}

test("the RC.3 paper A can resume its original A2 with an unchanged draft", async ({ page }) => {
  await page.goto("./#/exam/FINAL");
  await page.getByText("Прежние варианты и дополнительные тренировки", { exact: true }).click();
  await page.getByRole("button", { name: "Собрать FINAL-READY-A", exact: true }).click();
  await page.getByRole("button", { name: "Вопрос 2", exact: true }).click();
  const item = finalPack.content.problems.find(problem => problem.id === "FINAL-READY-A2")!;
  const field = page.locator(`[id="${item.id}-${item.stages[0].id}"]`);
  await expect(page.locator(".problem-prompt")).toHaveText(item.independent?.prompt ?? item.prompt);
  await field.fill("12,34");
  await page.reload();
  await page.getByRole("button", { name: "Вопрос 2", exact: true }).click();
  await expect(field).toHaveValue("12,34");
  await expect(page.locator('[id^="FINAL-READY-A2-V2-"]')).toHaveCount(0);
  const session = (await readProgress(page))!.exam!;
  expect(session.paper?.blueprint.version).toBe("1.0.0");
  expect(session.versions[item.id]).toBe("1.0.0");
});
