import { expect, test, type Page } from "@playwright/test";

const problemId = "T6-CFX-M1";
const draftKey = "practice:T6-CFX-M1@1.1.0";
const recoveryLabel = "Восстановить найденный черновик явно";

type Draft = { selected: string[]; values: Record<string, string> };
type Envelope = { revision: number; data: { meta: { drafts: Record<string, Draft> } } };
type ProbeWindow = Window & {
  holdDraftAcknowledgement?: boolean;
  heldTransaction?: IDBTransaction;
  heldAcknowledgements?: number;
};

async function readDraft(page: Page) {
  return page.evaluate(async (key) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("cflos.progress.v2");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      const envelope = await new Promise<Envelope>((resolve, reject) => {
        const request = db.transaction("state").objectStore("state").get("current");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const journal = Object.keys(localStorage)
        .filter(name => name.startsWith("cflos.pending.v2."))
        .map(name => JSON.parse(localStorage.getItem(name)!))
        .find(journal => journal.entries.some((entry: { key: string }) => entry.key === key));
      return {
        selected: envelope.data.meta.drafts[key]?.selected ?? [],
        revision: envelope.revision,
        journalSelected: journal?.entries.find((entry: { key: string }) => entry.key === key)?.draft.selected,
        journalRevision: journal?.baseRevision,
        held: (window as ProbeWindow).heldAcknowledgements ?? 0,
      };
    } finally {
      db.close();
    }
  }, draftKey);
}

async function leaveSecondChoiceInJournal(page: Page) {
  await page.addInitScript((key) => {
    const probe = window as ProbeWindow;
    const complete = Object.getOwnPropertyDescriptor(IDBTransaction.prototype, "oncomplete")!;
    Object.defineProperty(IDBTransaction.prototype, "oncomplete", {
      ...complete,
      set(callback: ((event: Event) => void) | null) {
        complete.set!.call(this, callback && function(this: IDBTransaction, event: Event) {
          if (this === probe.heldTransaction) {
            // IndexedDB has committed. Simulate unloading the page before the app acknowledges it.
            probe.heldAcknowledgements = (probe.heldAcknowledgements ?? 0) + 1;
            return;
          }
          callback.call(this, event);
        });
      },
    });
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(value, ...args) {
      const selected = (value as Envelope)?.data?.meta?.drafts?.[key]?.selected;
      if (probe.holdDraftAcknowledgement && selected?.length === 1 && selected[0] === "b") {
        probe.heldTransaction = this.transaction;
      }
      return put.call(this, value, ...args);
    };
  }, draftKey);
  await page.goto(`./#/practice/${problemId}`);
  const first = page.locator(`input[name="${problemId}"][value="b"]`);
  const second = page.locator(`input[name="${problemId}"][value="c"]`);
  await first.waitFor({ state: "visible" });
  await page.evaluate(() => { (window as ProbeWindow).holdDraftAcknowledgement = true; });
  await first.check();
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await expect.poll(async () => (await readDraft(page)).held).toBe(1);
  await second.check();
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  const current = await readDraft(page);
  expect(current.selected).toEqual(["b"]);
  expect(current.journalSelected).toEqual(["b", "c"]);
  expect(current.journalRevision).toBeLessThan(current.revision);
  return { first, second };
}

test("reload restores both choices when an older draft was committed before acknowledgement", async ({ page }) => {
  const { first, second } = await leaveSecondChoiceInJournal(page);
  await page.reload();
  await expect(first).toBeChecked();
  await expect(second).toBeChecked();
  await expect(page.getByRole("button", { name: recoveryLabel })).toHaveCount(0);
  expect(await readDraft(page)).toMatchObject({ selected: ["b", "c"], journalSelected: undefined });
});

test("reload keeps a divergent draft from another tab and offers explicit journal recovery", async ({ page, context }) => {
  await leaveSecondChoiceInJournal(page);
  const other = await context.newPage();
  await other.route("**/storage-probe.html", route =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Storage probe</title>" }),
  );
  await other.goto("./storage-probe.html");
  await other.evaluate(async (key) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("cflos.progress.v2");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction("state", "readwrite");
        const state = transaction.objectStore("state");
        const request = state.get("current");
        request.onsuccess = () => {
          const envelope = request.result as Envelope;
          const draft = envelope.data.meta.drafts[key];
          envelope.data.meta.drafts[key] = { ...draft, selected: ["d"] };
          state.put({ ...envelope, revision: envelope.revision + 1 }, "current");
        };
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(transaction.error);
      });
    } finally {
      db.close();
    }
  }, draftKey);
  await other.close();
  await page.reload();
  const explicitRecovery = page.getByRole("button", { name: recoveryLabel });
  await expect(explicitRecovery).toBeVisible();
  expect(await readDraft(page)).toMatchObject({ selected: ["d"], journalSelected: ["b", "c"] });
  await explicitRecovery.click();
  await expect(explicitRecovery).toHaveCount(0);
  expect(await readDraft(page)).toMatchObject({ selected: ["b", "c"], journalSelected: undefined });
});
