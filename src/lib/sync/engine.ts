import { syncResponseSchema, type SyncRequest, type SyncChange } from "@/types/sync";
import { equalValue } from "./resolve";
import { recordId, type syncStore } from "./store";

export type SyncStatus = "saved" | "offline" | "unauthorized" | "switched";
type Options = {
  store: ReturnType<typeof syncStore>;
  send: (request: SyncRequest, keepalive: boolean) => Promise<{ status: number; json(): Promise<unknown> }>;
  now: () => number;
  editing?: (id: string) => boolean;
  onPull?: () => void;
  onStatus?: (status: SyncStatus, overdue?: string[], pending?: string[]) => void;
  /** The server has answered and the answer is stored. */
  onSynced?: () => void;
};
export function createSyncEngine({ store, send, now, editing, onPull, onStatus, onSynced }: Options) {
  let busy = false, stopped = false, again = false, failures = 0;
  const pending = new Map<string, number>();
  let firstEdit: number | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined, notice: ReturnType<typeof setTimeout> | undefined;
  let retryAt = 0;
  let blocked: SyncChange[][] | undefined;
  let emptyRejected = false;

  function notify() {
    clearTimeout(notice);
    const overdue: string[] = [];
    let next = Infinity;
    for (const [id, since] of pending) {
      const wait = since + 10000 - now();
      if (wait <= 0) overdue.push(id);
      else next = Math.min(next, wait);
    }
    onStatus?.(overdue.length ? "offline" : "saved", overdue, [...pending.keys()]);
    if (Number.isFinite(next)) notice = setTimeout(notify, next);
  }
  function status(changes: SyncChange[]) {
    const ids = new Set(changes.map(recordId));
    for (const id of pending.keys()) if (!ids.has(id)) pending.delete(id);
    for (const id of ids) if (!pending.has(id)) pending.set(id, now());
    notify();
  }
  function schedule(delay: number) {
    clearTimeout(timer);
    timer = setTimeout(() => void run(), Math.max(delay, retryAt - now()));
  }
  function changed(id?: string) {
    if (stopped) return;
    if (busy) again = true;
    firstEdit ??= now();
    if (id && !pending.has(id)) pending.set(id, now());
    notify();
    schedule(Math.min(2000, Math.max(0, firstEdit + 10000 - now())));
  }
  async function run(keepalive = false) {
    if (stopped) return;
    if (busy) { again = true; return; }
    if (retryAt > now() && !keepalive) { schedule(0); return; }
    busy = true;
    clearTimeout(timer);
    firstEdit = undefined;
    try {
      const before = store.snapshot();
      blocked ??= store.rejectedBatches();
      const previousCount = blocked.length;
      blocked = blocked.filter(batch => batch.every(change =>
        equalValue(before.entries.get(recordId(change))?.value, change.value)));
      if (blocked.length !== previousCount) store.rememberRejected(blocked);
      const held = new Set(blocked.flat().map(recordId));
      const changes = before.changes.filter(change => !held.has(recordId(change)));
      status(before.changes);
      if (!changes.length && (blocked.length || emptyRejected)) return;
      const request = { student: before.student, database: before.database, known: before.known, changes };
      if (keepalive && new TextEncoder().encode(JSON.stringify(request)).length > 60000) return;
      const res = await send(request, keepalive);
      if (stopped) return;
      if (res.status === 401 || res.status === 409) {
        dispose();
        onStatus?.(res.status === 401 ? "unauthorized" : "switched");
        return;
      }
      if (res.status === 400) {
        if (changes.length) {
          blocked.push(changes);
          store.rememberRejected(blocked);
        }
        else emptyRejected = true;
        return;
      }
      if (res.status < 200 || res.status >= 300) throw Error();
      const { database, items } = syncResponseSchema.parse(await res.json());
      if (stopped) return;
      if (database !== undefined && database !== before.database) {
        store.useDatabase(database);
        // The server has not looked at the changes: send everything again, now without the old versions.
        if (Object.keys(before.known).length) {
          failures = retryAt = 0;
          again = true;
          return;
        }
      }
      const ids = new Set(items.map(recordId));
      if (ids.size !== items.length || changes.some(change => !ids.has(recordId(change)))) throw Error();
      let pulled = false;
      try {
        for (const item of items) {
          const id = recordId(item);
          if (store.apply(item, before.entries.get(id), held.has(id) || (editing?.(id) ?? false))) pulled = true;
        }
      } finally { if (pulled) onPull?.(); }
      failures = retryAt = 0;
      emptyRejected = false;
      const after = store.snapshot();
      status(after.changes);
      if (after.changes.some(change => !equalValue(change, before.entries.get(recordId(change))))) again = true;
      onSynced?.();
    } catch {
      if (stopped) return;
      const delay = [5000, 15000, 60000][Math.min(failures++, 2)]!;
      retryAt = now() + delay;
      schedule(delay);
    } finally {
      busy = false;
      if (again && !stopped) { again = false; schedule(0); }
    }
  }
  /** The connection is back: no need to wait for the next try. */
  function retry() { retryAt = 0; void run(); }
  function dispose() { stopped = true; clearTimeout(timer); clearTimeout(notice); }
  return { run, changed, retry, dispose };
}
