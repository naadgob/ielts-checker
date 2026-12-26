import { syncChangeSchema, syncItemSchema, type SyncChange, type SyncItem } from "@/types/sync";
import { equalValue } from "./resolve";

export function studentPrefix(id: string) { return "ielts:v2:" + encodeURIComponent(id) + ":"; }

export const recordId = (row: SyncChange | SyncItem) => row.kind + ":" + row.key;

export function syncStore(storage: Storage, student: string) {
  const prefix = studentPrefix(student);
  const read = (key: string) => {
    const raw = storage.getItem(prefix + key);
    return raw === null ? null : JSON.parse(raw);
  };
  function snapshot() {
    const entries = new Map<string, SyncChange>();
    const known: Record<string, number> = {};
    const changes: SyncChange[] = [];
    for (let i = 0; i < storage.length; i++) {
      const full = storage.key(i);
      if (!full?.startsWith(prefix)) continue;
      const id = full.slice(prefix.length);
      const split = id.indexOf(":");
      const kind = id.slice(0, split), key = id.slice(split + 1);
      if (!["draft", "review", "phrases"].includes(kind)) continue;
      const meta = syncItemSchema.safeParse(read("sync:" + id)).data;
      const previous = meta && recordId(meta) === id ? meta : null;
      const entry = syncChangeSchema.parse({ kind, key, value: read(id), base: previous?.version ?? 0 });
      entries.set(id, entry);
      if (previous) known[id] = previous.version;
      if (!previous || !equalValue(entry.value, previous.value)) changes.push(entry);
    }
    return { student, entries, known, changes };
  }

  function apply(item: SyncItem, original: SyncChange | undefined, editing: boolean) {
    const id = recordId(item);
    const previous = syncItemSchema.safeParse(read("sync:" + id)).data;
    if (previous && previous.version >= item.version) return false;
    const oldRaw = storage.getItem(prefix + id);
    const local: unknown = oldRaw === null ? null : JSON.parse(oldRaw);
    const changed = !equalValue(local, original?.value ?? null);
    // A focused editor can already have keystrokes that haven't reached storage.
    if (!changed && editing && !equalValue(local, item.value)) return false;
    const replace = !changed && !equalValue(local, item.value);
    if (replace) storage.setItem(prefix + id, JSON.stringify(item.value));
    try {
      storage.setItem(prefix + "sync:" + id, JSON.stringify(item));
    } catch (error) {
      if (replace) {
        if (oldRaw === null) storage.removeItem(prefix + id);
        else storage.setItem(prefix + id, oldRaw);
      }
      throw error;
    }
    return replace;
  }
  function rejectedBatches(): SyncChange[][] {
    const result = syncChangeSchema.array().array().safeParse(read("rejected"));
    return result.data ?? [];
  }
  function rememberRejected(batches: SyncChange[][]) {
    if (batches.length) storage.setItem(prefix + "rejected", JSON.stringify(batches));
    else storage.removeItem(prefix + "rejected");
  }
  return { snapshot, apply, rejectedBatches, rememberRejected };
}

export function clearStudent(id: string, storage?: Storage): boolean {
  if (!id) return false;
  try {
    const local = storage ?? window.localStorage;
    if (syncStore(local, id).snapshot().changes.length) return false;
    const prefix = studentPrefix(id);
    const keys = Array.from({ length: local.length }, (_, i) => local.key(i));
    for (const key of keys) if (key?.startsWith(prefix)) local.removeItem(key);
    return true;
  } catch { return false; }
}
