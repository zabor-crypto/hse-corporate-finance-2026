import { validDraft, validReturnContext, type Draft, type Progress } from "./progress";
export const JOURNAL_PREFIX = "cflos.pending.v2.";
export interface JournalEntry {
  id: string;
  key: string;
  draft: Draft;
  previous?: Draft | null;
}
interface ExamPosition { sessionId: string; index: number }
type Reference = NonNullable<Progress["returnContext"]> | null;
export interface DraftJournal {
  schema: 1;
  writer: string;
  baseRevision: number;
  entries: JournalEntry[];
  examPosition?: ExamPosition;
  reference?: { previous: Reference; current: Reference };
}
let writer =
  globalThis.crypto?.randomUUID?.() ?? `draft-${Date.now()}-${Math.random()}`;
let revision = 0,
  sequence = 0;
let entries: JournalEntry[] = [];
let examPosition: ExamPosition | undefined;
let reference: DraftJournal["reference"];
let journalError = "";
const listeners = new Set<() => void>();
const publish = (message: string) => {
  journalError = message;
  listeners.forEach((f) => f());
};
export const getJournalError = () => journalError;
export const subscribeJournal = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}
function persist() {
  const s = storage();
  if (!s) {
    publish(
      "Журнал черновика недоступен. Экспортируйте сессию перед закрытием.",
    );
    return false;
  }
  try {
    if (!entries.length && !examPosition && !reference) s.removeItem(JOURNAL_PREFIX + writer);
    else
      s.setItem(
        JOURNAL_PREFIX + writer,
        JSON.stringify({ schema: 1, writer, baseRevision: revision, entries, examPosition, reference }),
      );
    publish("");
    return true;
  } catch {
    publish(
      "Не удалось записать журнал черновика. Экспортируйте сессию перед закрытием.",
    );
    return false;
  }
}
/** A small synchronous raw-string journal, separate from immutable legacy v1 bytes. */
export function journalDraft(key: string, draft: Draft, previous?: Draft | null) {
  const pending = entries.find(entry => entry.key === key);
  entries = entries.filter((e) => e.key !== key);
  entries.push({ id: `${writer}:${++sequence}`, key, draft, previous: pending ? pending.previous : previous });
  return persist();
}
export function journalExamPosition(sessionId: string, index: number) {
  examPosition = { sessionId, index };
  return persist();
}
export function journalReturnContext(current: Reference, previous: Reference) {
  if (same(current, previous)) return true;
  reference = { previous: reference ? reference.previous : previous, current };
  return persist();
}
export function setJournalRevision(next: number) {
  revision = next;
}
export function checkpointDraftWrites(before: Progress["drafts"], next: Progress["drafts"]) {
  let changed = false;
  for (const entry of entries) {
    const written = next[entry.key] ?? null;
    if (same(written, before[entry.key] ?? null) || same(written, entry.previous)) continue;
    entry.previous = written;
    changed = true;
  }
  if (changed) persist();
}
export function acknowledgeDrafts(data: Progress, next: number) {
  revision = next;
  entries = entries.filter((e) => !same(data.drafts[e.key], e.draft));
  if (examPosition && examPosition.sessionId === data.exam?.id && examPosition.index === data.exam.questionIndex) examPosition = undefined;
  if (reference && same(reference.current, data.returnContext ?? null)) reference = undefined;
  persist();
}
export function validJournal(value: unknown): value is DraftJournal {
  if (!value || typeof value !== "object") return false;
  const j = value as DraftJournal;
  return (
    j.schema === 1 &&
    typeof j.writer === "string" &&
    Number.isSafeInteger(j.baseRevision) &&
    j.baseRevision >= 0 &&
    (j.examPosition === undefined || (!!j.examPosition && typeof j.examPosition.sessionId === "string" &&
      Number.isSafeInteger(j.examPosition.index) && j.examPosition.index >= 0)) &&
    (j.reference === undefined || (!!j.reference &&
      (j.reference.previous === null || validReturnContext(j.reference.previous)) &&
      (j.reference.current === null || validReturnContext(j.reference.current)))) &&
    Array.isArray(j.entries) &&
    j.entries.every(
      (e) =>
        !!e &&
        typeof e.id === "string" &&
        typeof e.key === "string" &&
        validDraft(e.draft) && (e.previous === undefined || e.previous === null || validDraft(e.previous)),
    )
  );
}
export function readJournals(s: Storage) {
  const result: { key: string; raw: string; journal: DraftJournal | null }[] =
    [];
  for (let i = 0; i < s.length; i++) {
    const key = s.key(i);
    if (!key?.startsWith(JOURNAL_PREFIX)) continue;
    const raw = s.getItem(key);
    if (raw === null) continue;
    let j: unknown;
    try {
      j = JSON.parse(raw);
    } catch {}
    result.push({ key, raw, journal: validJournal(j) ? j : null });
  }
  return result;
}
/** Remove only exact acknowledged preimages; a concurrently edited journal stays intact. */
export function clearRecoveredJournals(
  s: Storage,
  items: ReturnType<typeof readJournals>,
) {
  for (const item of items)
    if (s.getItem(item.key) === item.raw) s.removeItem(item.key);
}
