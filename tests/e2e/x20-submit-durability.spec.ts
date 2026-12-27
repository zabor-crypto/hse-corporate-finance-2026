import { expect, test } from "@playwright/test";
import { x20Paper } from "../../src/exam/x20-bank";
import { assertNoPageErrors, readProgress, startIsolated } from "./helpers";
import { activate, chooseX20, startX20 } from "./x20-helpers";

type Probe = Window & {
  holdX20Submission?: boolean;
  heldX20Transaction?: IDBTransaction;
  releaseX20Ack?: () => void;
  abortX20Submission?: boolean;
};

test("X20 waits for the submission acknowledgement before displaying a durable result", async ({page}) => {
  // Withhold only the acknowledgement for the finished X20 transaction. This
  // isolates the interval between the in-memory update and durable acceptance.
  await page.addInitScript(() => {
    const probe = window as Probe;
    const complete = Object.getOwnPropertyDescriptor(IDBTransaction.prototype,"oncomplete")!;
    Object.defineProperty(IDBTransaction.prototype,"oncomplete",{
      ...complete,
      set(callback: ((event: Event)=>void) | null) {
        complete.set!.call(this, callback && function(this: IDBTransaction,event: Event) {
          if (this === probe.heldX20Transaction && probe.holdX20Submission) {
            probe.releaseX20Ack = () => {
              probe.holdX20Submission = false;
              callback.call(this,event);
            };
            return;
          }
          callback.call(this,event);
        });
      },
    });
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(value,...args) {
      const exam = (value as {data?:{meta?:{exam?:{finishedAt?:string;paper?:{blueprint?:{id?:string}}}}}})?.data?.meta?.exam;
      if (probe.holdX20Submission && exam?.finishedAt && exam.paper?.blueprint?.id === "FINAL-X20-01") {
        probe.heldX20Transaction = this.transaction;
      }
      return put.call(this,value,...args);
    };
  });
  await startIsolated(page);
  const touch = Boolean(test.info().project.use.hasTouch);
  await startX20(page,"01",touch);
  const p = x20Paper("01")!.problems[0];
  await chooseX20(page,p,p.correctOptionIds![0],touch);
  await page.evaluate(() => {(window as Probe).holdX20Submission = true;});
  await activate(page,page.getByRole("button",{name:"Завершить и проверить",exact:true}),touch);
  await activate(page,page.getByRole("button",{name:"Сдать неполную работу",exact:true}),touch);
  await expect(page.getByRole("status").filter({hasText:"Сохраняется результат"})).toBeVisible();
  await expect(page.getByRole("region",{name:"Итог варианта"})).toHaveCount(0);
  await expect.poll(()=>page.evaluate(()=>typeof (window as Probe).releaseX20Ack === "function")).toBe(true);
  await expect.poll(async()=>Boolean((await readProgress(page))?.exam?.finishedAt)).toBe(true);
  await expect(page.getByRole("region",{name:"Итог варианта"})).toHaveCount(0);
  await activate(page,page.getByRole("link",{name:"К списку вариантов",exact:true}),touch);
  const card = page.locator(".x20-list-card").filter({has:page.getByRole("heading",{name:"Вариант 01",exact:true})});
  await expect(card).toContainText("Сохраняется результат");
  await expect(card.getByRole("link",{name:"Разбор · Вариант 01",exact:true})).toHaveCount(0);
  await activate(page,card.getByRole("link",{name:"Открыть · Вариант 01",exact:true}),touch);
  await expect(page.getByRole("status").filter({hasText:"Сохраняется результат"})).toBeVisible();
  await expect(page.getByRole("region",{name:"Итог варианта"})).toHaveCount(0);
  await page.evaluate(() => (window as Probe).releaseX20Ack!());
  await expect(page.getByRole("region",{name:"Итог варианта"})).toContainText("1 из 18");
  await page.reload();
  await expect(page.getByRole("region",{name:"Итог варианта"})).toContainText("1 из 18");
  const profile = (await readProgress(page))!;
  expect(profile.answers.filter(answer=>answer.id.startsWith(profile.exam!.id + ":"))).toHaveLength(20);
  await assertNoPageErrors(page);
});


test("X20 preserves the failed submission state across list navigation and retries the same write", async ({page}) => {
  await page.addInitScript(() => {
    const probe = window as Probe;
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(value,...args) {
      const exam = (value as {data?:{meta?:{exam?:{finishedAt?:string;paper?:{blueprint?:{id?:string}}}}}})?.data?.meta?.exam;
      const request = put.call(this,value,...args);
      if (probe.abortX20Submission && exam?.finishedAt && exam.paper?.blueprint?.id === "FINAL-X20-01") {
        probe.abortX20Submission = false;
        this.transaction.abort();
      }
      return request;
    };
  });
  await startIsolated(page);
  const touch = Boolean(test.info().project.use.hasTouch);
  await startX20(page,"01",touch);
  const p = x20Paper("01")!.problems[0];
  await chooseX20(page,p,p.correctOptionIds![0],touch);
  await page.evaluate(() => {(window as Probe).abortX20Submission = true;});
  await activate(page,page.getByRole("button",{name:"Завершить и проверить",exact:true}),touch);
  await activate(page,page.getByRole("button",{name:"Сдать неполную работу",exact:true}),touch);
  const failure = page.getByRole("alert").filter({hasText:"Сохранение результата не подтверждено"});
  await expect(failure).toBeVisible();
  await expect(page.getByRole("region",{name:"Итог варианта"})).toHaveCount(0);
  await activate(page,page.getByRole("link",{name:"К списку вариантов",exact:true}),touch);
  const card = page.locator(".x20-list-card").filter({has:page.getByRole("heading",{name:"Вариант 01",exact:true})});
  await expect(card).toContainText("Сохранение результата не подтверждено");
  await expect(card.getByRole("link",{name:"Разбор · Вариант 01",exact:true})).toHaveCount(0);
  await activate(page,card.getByRole("link",{name:"Открыть · Вариант 01",exact:true}),touch);
  await expect(failure).toBeVisible();
  await expect(page.getByRole("region",{name:"Итог варианта"})).toHaveCount(0);
  await activate(page,page.getByRole("button",{name:"Повторить сохранение результата",exact:true}),touch);
  await expect(page.getByRole("region",{name:"Итог варианта"})).toContainText("1 из 18");
  await page.reload();
  await expect(page.getByRole("region",{name:"Итог варианта"})).toContainText("1 из 18");
  const profile=(await readProgress(page))!;
  expect(profile.answers.filter(answer=>answer.id.startsWith(profile.exam!.id+":"))).toHaveLength(20);
  await assertNoPageErrors(page);
});
