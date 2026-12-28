import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { startDraftSync } from "@/components/DraftSync/DraftSync";
import { oldReview, testAnalysis, testReview } from "@/lib/review/test-review";
import { clearStudent, createLocalDraftStore, emptyDraft } from "@/lib/storage";
import { syncRequestSchema, syncResponseSchema, type SyncChange, type SyncItem, type SyncRequest } from "@/types/sync";
import { createSyncEngine } from "./engine";
import { resolve } from "./resolve";
import { recordId, syncStore } from "./store";

function memory(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; }, clear: () => data.clear(),
    getItem: key => data.get(key) ?? null, setItem: (key, value) => { data.set(key, value); },
    removeItem: key => { data.delete(key); }, key: i => [...data.keys()][i] ?? null,
  };
}
const draft = (essay: string, time = 1000, key = "crime-1") => ({ ...emptyDraft(key, new Date(time)), essay });
const change = (essay: string, time = 1000, base = 0): SyncChange =>
  ({ kind: "draft", key: "crime-1", value: draft(essay, time), base });
const response = (items: SyncItem[], status = 200) => ({ status, json: async () => ({ items }) });
function server() {
  const rows = new Map<string, SyncItem>(), backup: (SyncItem | SyncChange)[] = [];
  const send = vi.fn(async (request: SyncRequest) => {
    syncRequestSchema.parse(request);
    for (const entry of request.changes) {
      const id = recordId(entry);
      const { item, lost, replaced } = resolve(rows.get(id) ?? null, entry);
      if (lost || replaced) backup.push((lost || replaced)!);
      rows.set(id, item);
    }
    return response([...rows].filter(([id, item]) => item.version > (request.known[id] ?? 0) ||
      request.changes.some(entry => recordId(entry) === id)).map(([, item]) => item));
  });
  return { rows, backup, send };
}
function device(send: ReturnType<typeof server>["send"], storage = memory()) {
  const store = syncStore(storage, "a");
  const editing = vi.fn(() => false), onStatus = vi.fn();
  const engine = createSyncEngine({ store, send, now: Date.now, editing, onStatus });
  const local = createLocalDraftStore(storage, "a");
  return { ...engine, storage, ...local, store, editing, onStatus };
}
beforeEach(() => vi.useFakeTimers());
afterEach(() => { vi.useRealTimers(); });

it("does not start a transport or touch browser storage for guests", () => {
  expect(startDraftSync(undefined)).toBeUndefined();
});

it("resolves version, identity, timestamps, ties and phrase removal versus addition", () => {
  const initial = resolve(null, change("first")).item;
  expect(initial.version).toBe(1);
  expect(resolve(initial, change("first")).item).toBe(initial);
  expect(resolve(initial, change("edit", 100, 1))).toMatchObject({ replaced: initial, item: { version: 2 } });
  expect(resolve(initial, change("late", 2000)).replaced).toBe(initial);
  for (const time of [500, 1000]) expect(resolve(initial, change("other", time)).lost).toEqual(change("other", time));
  const current = { kind: "phrases", key: "crime", version: 2, value: ["b", "c"] } as const;
  expect(resolve({ ...current, value: [...current.value] }, { ...current, base: 1, value: ["a", "b"] }).item.value)
    .toEqual(["b", "c", "a"]);
});

it("round trips across two devices, including a restart with an unacknowledged save", async () => {
  const remote = server(), a = device(remote.send), b = device(remote.send);
  a.save(draft("phone"));
  a.dispose();
  const reopened = device(remote.send, a.storage);
  await reopened.run(); await b.run();
  expect(b.get("crime-1")?.essay).toBe("phone");
  b.save(draft("laptop", 2000)); await b.run(); await reopened.run();
  expect(reopened.get("crime-1")?.essay).toBe("laptop");
});

it.each([true, false])("converges after offline editing in either delivery order (%s)", async lateFirst => {
  const remote = server(), a = device(remote.send), b = device(remote.send);
  a.save(draft("start")); await a.run(); await b.run();
  a.save(draft("earlier", 2000)); b.save(draft("later", 3000));
  await (lateFirst ? b : a).run(); await (lateFirst ? a : b).run();
  await a.run(); await b.run();
  expect(a.get("crime-1")?.essay).toBe("later");
  expect(b.get("crime-1")?.essay).toBe("later");
  expect(remote.backup.some(item => item.kind === "draft" && item.value.essay === "earlier")).toBe(true);
});

it("syncs reviews by createdAt and unions stale phrase edits in server order", async () => {
  const remote = server(), a = device(remote.send), b = device(remote.send);
  const review = testReview();
  a.saveReview(review); a.toggleSavedPhrase("crime", "original"); await a.run(); await b.run();
  a.toggleSavedPhrase("crime", "original"); a.toggleSavedPhrase("crime", "new on A");
  b.toggleSavedPhrase("crime", "new on B");
  a.saveReview({ ...review, createdAt: new Date(3000).toISOString(), question: "later" });
  b.saveReview({ ...review, createdAt: new Date(2000).toISOString(), question: "earlier" });
  await a.run(); await b.run(); await a.run();
  expect(b.getReview("crime-1")?.question).toBe("later");
  expect(remote.backup.some(row => row.kind === "review" && row.value.question === "earlier")).toBe(true);
  expect(a.getSavedPhrases("crime")).toEqual(["new on A", "original", "new on B"]);
  expect(b.getSavedPhrases("crime")).toEqual(a.getSavedPhrases("crime"));
});

it("keeps edits made in flight and sends them with the new base", async () => {
  const remote = server(), a = device(remote.send);
  a.save(draft("sent"));
  const answer = remote.send.getMockImplementation()!;
  remote.send.mockImplementationOnce(async request => {
    const result = await answer(request);
    a.save(draft("typing", 2000));
    return result;
  });
  await a.run();
  expect(a.get("crime-1")?.essay).toBe("typing");
  await vi.advanceTimersByTimeAsync(0);
  expect(remote.send.mock.calls[1]?.[0].changes[0]).toMatchObject({ base: 1, value: { essay: "typing" } });
});

it("does not erase without a trace a newer text that arrives while the student types", async () => {
  const remote = server(), phone = device(remote.send), laptop = device(remote.send);
  phone.save(draft("start")); await phone.run(); await laptop.run();
  laptop.save(draft("start, a paragraph from the laptop", 2000)); await laptop.run();
  const answer = remote.send.getMockImplementation()!;
  remote.send.mockImplementationOnce(async request => {
    const result = await answer(request);
    phone.save(draft("start, typed on the phone", 3000));
    return result;
  });
  await phone.run();
  expect(phone.get("crime-1")?.essay).toBe("start, typed on the phone");
  await vi.advanceTimersByTimeAsync(0);
  expect(remote.send.mock.calls.at(-1)?.[0].changes[0]).toMatchObject({ base: 1 });
  expect(remote.rows.get("draft:crime-1")?.value).toMatchObject({ essay: "start, typed on the phone" });
  // The other text lost as a disagreement, so the server keeps it.
  expect(remote.backup.at(-1)).toMatchObject({ version: 2, value: { essay: "start, a paragraph from the laptop" } });
  expect(phone.store.snapshot().changes).toEqual([]);
});

it("defers replacement while an editor is focused, including pauses after autosave", async () => {
  const remote = server(), a = device(remote.send), b = device(remote.send);
  a.save(draft("local")); await a.run(); await b.run();
  b.save(draft("remote", 2000)); await b.run();
  a.editing.mockReturnValue(true); await a.run();
  expect(a.get("crime-1")?.essay).toBe("local");
  a.editing.mockReturnValue(false); await a.run();
  expect(a.get("crime-1")?.essay).toBe("remote");
});

it.each([429, 503, 0])("backs off 5, 15, 60, 60 seconds after %s", async code => {
  const remote = server(), a = device(remote.send);
  remote.send.mockImplementation(async () => { if (!code) throw Error(); return response([], code); });
  a.save(draft("pending")); await a.run();
  let count = 1;
  for (const delay of [5000, 15000, 60000, 60000]) {
    await vi.advanceTimersByTimeAsync(delay - 1);
    expect(remote.send).toHaveBeenCalledTimes(count);
    await vi.advanceTimersByTimeAsync(1); count++;
  }
  expect(remote.send).toHaveBeenCalledTimes(count);
  expect(a.onStatus).toHaveBeenCalledWith("offline", ["draft:crime-1"], ["draft:crime-1"]);
});

it.each([401, 409])("stops after %s", async code => {
  const remote = server(), a = device(remote.send);
  remote.send.mockResolvedValue(response([], code));
  await a.run(); a.changed(); await a.run(); await vi.advanceTimersByTimeAsync(61000);
  expect(remote.send).toHaveBeenCalledTimes(1);
  expect(a.onStatus).toHaveBeenLastCalledWith(code === 401 ? "unauthorized" : "switched");
});

it("lists a local edit as pending until the server acknowledges it", async () => {
  const a = device(server().send);
  a.save(draft("local"));
  a.changed("draft:crime-1");
  expect(a.onStatus).toHaveBeenLastCalledWith("saved", [], ["draft:crime-1"]);
  await a.run();
  expect(a.onStatus).toHaveBeenLastCalledWith("saved", [], []);
  a.dispose();
});

it("blocks a rejected batch until a member changes, allowing unrelated new edits", async () => {
  const remote = server(), a = device(remote.send);
  a.save(draft("one")); a.save(draft("two", 2000, "two"));
  remote.send.mockResolvedValueOnce(response([], 400)); await a.run(); await a.run();
  expect(remote.send).toHaveBeenCalledTimes(1);
  const reopened = device(remote.send, a.storage);
  await reopened.run();
  expect(remote.send).toHaveBeenCalledTimes(1);
  reopened.dispose();
  a.save(draft("three", 3000, "three")); await a.run();
  expect(remote.send.mock.calls[1]?.[0].changes.map(row => row.key)).toEqual(["three"]);
  a.save(draft("amended")); await a.run();
  expect(remote.send.mock.calls[2]?.[0].changes).toHaveLength(2);
});

it("validates the entire envelope before applying any item", async () => {
  const remote = server(), a = device(remote.send);
  const good = resolve(null, change("ok")).item;
  remote.send.mockResolvedValueOnce(response([good, { ...good, key: "wrong" }]));
  await a.run(); expect(a.get("crime-1")).toBeNull();
  expect(syncResponseSchema.safeParse({ items: [good], extra: true }).success).toBe(false);
  await vi.advanceTimersByTimeAsync(5000); expect(remote.send).toHaveBeenCalledTimes(2);
});

it("leaves local content and version intact when storage is full", async () => {
  const remote = server(), a = device(remote.send), b = device(remote.send);
  a.save(draft("before")); await a.run(); await b.run();
  b.save(draft("after", 2000)); await b.run();
  vi.spyOn(a.storage, "setItem").mockImplementation(() => { throw Error("QuotaExceededError"); });
  await a.run();
  expect(a.get("crime-1")?.essay).toBe("before");
  expect(a.store.snapshot().known["draft:crime-1"]).toBe(1);
});

it("rolls back a download if there is room for the draft but not its metadata", async () => {
  const remote = server(), a = device(remote.send), b = device(remote.send);
  a.save(draft("before")); await a.run(); await b.run();
  b.save(draft("after", 2000)); await b.run();
  const original = a.storage.setItem.bind(a.storage);
  vi.spyOn(a.storage, "setItem").mockImplementation((key, value) => {
    if (key.includes(":sync:")) throw Error("quota");
    original(key, value);
  });
  await a.run();
  expect(a.get("crime-1")?.essay).toBe("before");
  expect(a.store.snapshot().known["draft:crime-1"]).toBe(1);
});

it("syncs the rest when one record is damaged, and restores that one from the server", async () => {
  const remote = server(), a = device(remote.send), b = device(remote.send);
  a.save(draft("good copy")); await a.run();
  const key = "ielts:v2:a:draft:crime-1";
  b.storage.setItem(key, "{broken"); b.save(draft("other", 1000, "crime-2"));
  expect(clearStudent("a", b.storage)).toBe(false);
  await b.run();
  expect(remote.rows.get("draft:crime-2")?.value).toMatchObject({ essay: "other" });
  expect(b.get("crime-1")?.essay).toBe("good copy");
  expect(b.storage.getItem("ielts:v2:a:broken:" + key)).toBe("{broken");
  // The same after an earlier sync, when the version is already known.
  b.storage.setItem(key, "{broken again"); await b.run();
  expect(b.get("crime-1")?.essay).toBe("good copy");
});

it("tries at once when the connection is back", async () => {
  const remote = server(), a = device(remote.send);
  a.save(draft("offline"));
  remote.send.mockRejectedValueOnce(Error("network")); await a.run();
  await a.run(); expect(remote.send).toHaveBeenCalledTimes(1);
  a.retry(); await vi.advanceTimersByTimeAsync(0);
  expect(remote.send).toHaveBeenCalledTimes(2);
  expect(remote.rows.size).toBe(1);
});

it("isolates student lists, legacy data and an unsent sign-out", async () => {
  const remote = server(), a = device(remote.send), b = createLocalDraftStore(a.storage, "a:b");
  const legacy = createLocalDraftStore(a.storage);
  b.save(draft("other")); legacy.save(draft("legacy")); a.save(draft("mine"));
  expect(a.list().map(d => d.essay)).toEqual(["mine"]);
  expect(clearStudent("a", a.storage)).toBe(false);
  expect(a.get("crime-1")?.essay).toBe("mine");
  await a.run(); expect(clearStudent("a", a.storage)).toBe(true);
  expect(a.list()).toEqual([]); expect(b.list()[0]?.essay).toBe("other");
  expect(legacy.list()[0]?.essay).toBe("legacy");
});

it("limits keepalive by encoded byte count and leaves oversized work queued", async () => {
  const remote = server(), a = device(remote.send);
  a.save(draft("small")); await a.run(true);
  expect(remote.send.mock.calls[0]).toHaveLength(2);
  a.save(draft("я".repeat(32000))); await a.run(true);
  expect(remote.send).toHaveBeenCalledTimes(1);
  expect(clearStudent("a", a.storage)).toBe(false);
  await a.run(); expect(a.store.snapshot().changes).toHaveLength(0);
});

it("debounces saves and enforces the ten-second deadline", async () => {
  const remote = server(), a = device(remote.send);
  for (let i = 0; i < 10; i++) {
    a.save(draft(String(i))); a.changed();
    await vi.advanceTimersByTimeAsync(1000);
  }
  expect(remote.send).toHaveBeenCalledTimes(1);
  a.changed(); await vi.advanceTimersByTimeAsync(1999);
  expect(remote.send).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1); expect(remote.send).toHaveBeenCalledTimes(2);
});

const checked = () => testReview({ source: "ai", checkId: crypto.randomUUID() });

it.each([true, false])("keeps the analysis when two devices disagree, bands first: %s", async bandsFirst => {
  const remote = server(), a = device(remote.send), b = device(remote.send);
  const bands = checked(), full = { ...bands, analysis: testAnalysis() };
  a.saveReview(bands); b.saveReview(full);
  await (bandsFirst ? a : b).run(); await (bandsFirst ? b : a).run();
  await a.run(); await b.run();
  expect(a.getReview("crime-1")).toEqual(full);
  expect(b.getReview("crime-1")).toEqual(full);
});

it("sends an analysis that came after the bands had synced", async () => {
  const remote = server(), a = device(remote.send), b = device(remote.send);
  const bands = checked();
  a.saveReview(bands); await a.run(); await b.run();
  expect(b.saveAnalysis("crime-1", bands.checkId!, testAnalysis())).toEqual({ ok: true });
  await b.run(); await a.run();
  expect(a.getReview("crime-1")?.analysis).toEqual(testAnalysis());
});

it("leaves the time rule alone for another check and for two analyses", () => {
  const bands = checked(), full = { ...bands, analysis: testAnalysis() };
  const row = (value: ReturnType<typeof testReview>) => ({ kind: "review" as const, key: "crime-1", value, base: 0 });
  const stored = resolve(null, row(full)).item;
  const later = { ...checked(), createdAt: new Date(2000).toISOString() };
  expect(resolve(stored, row(later)).item.value).toEqual(later);
  const other = { ...bands, analysis: testAnalysis("Another.") };
  expect(resolve(stored, row(other)).lost).toEqual(row(other));
});

it("does not stop on a record of the old form", async () => {
  const remote = server(), a = device(remote.send);
  remote.rows.set("review:crime-2", { kind: "review", key: "crime-2", version: 1, value: oldReview("crime-2") });
  a.save(draft("text"));
  await a.run();
  expect(a.onStatus).not.toHaveBeenCalledWith("offline", expect.anything(), expect.anything());
  expect(a.getReview("crime-2")).toBeNull();
  expect(a.storage.getItem("ielts:v2:a:review:crime-2")).not.toBeNull();
  expect(a.store.snapshot().changes).toEqual([]);
});
