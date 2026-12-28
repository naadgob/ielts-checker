import { oldReview, testAnalysis, testReview } from "@/lib/review/test-review";
import { expect, it } from "vitest";
import { createLocalDraftStore, emptyDraft, startTimer, remainingMs, resetTimer } from "./index";

function memory(): Storage {
  const data = new Map<string,string>();
  return {
    get length() { return data.size; },
    clear() { data.clear(); },
    key: index => [...data.keys()][index] ?? null,
    getItem: key => data.get(key) ?? null,
    removeItem(key) { data.delete(key); },
    setItem(key,value) { data.set(key,value); },
  };
}

const draft = (id = "crime-1") => emptyDraft(id, new Date(1000));

it("round-trips independent plans, notes and a running timer by question ID", () => {
  const storage = memory();
  const first = createLocalDraftStore(storage);
  const data = draft();
  expect(data.timer).toEqual({remainingMs:2400000, startedAt:null});
  data.plan.body[0].role = "view-1";
  expect(data.plan.body[1].role).toBeNull();
  data.essay = "I think…";
  data.ideaNotes["why"] = "note";
  data.timer = startTimer(data.timer, 1000);
  expect(first.save(data)).toEqual({ok:true});
  const second = createLocalDraftStore(storage);
  expect(second.get("crime-1")).toEqual(data);
  const timer = second.get("crime-1")!.timer;
  expect(remainingMs(timer, 61000)).toBe(2340000);
  expect(remainingMs(timer, 3000000)).toBe(0);
  expect(resetTimer(2)).toEqual(draft().timer);
  expect(second.save(draft("crime-2"))).toEqual({ok:true});
  second.remove("crime-1");
  expect(second.get("crime-1")).toBeNull();
  expect(second.list()).toEqual([draft("crime-2")]);
});

it.each(["{","null","{}",JSON.stringify(draft("other"))])("preserves unreadable entries %s", raw => {
  const storage = memory();
  const store = createLocalDraftStore(storage);
  store.save(draft());
  const key = storage.key(0)!;
  storage.setItem(key,raw);
  storage.setItem("another-app","not JSON");
  store.save(draft("crime-2"));
  expect(store.list()).toEqual([draft("crime-2")]);
  expect(store.get("crime-1")).toBeNull();
  const backup = "ielts:v1:broken:" + key;
  expect(storage.getItem(backup)).toBeNull();
  const fresh = {...draft(), essay:"new work"};
  expect(store.save(fresh)).toEqual({ok:true});
  expect(storage.getItem(backup)).toBe(raw);
  expect(store.get("crime-1")).toEqual(fresh);
  expect(store.list()).toHaveLength(2);
});

it("keeps phrases separate by topic across reloads", () => {
  const storage = memory();
  const store = createLocalDraftStore(storage);
  expect(store.toggleSavedPhrase("crime","deter crime")).toEqual({ok:true});
  expect(createLocalDraftStore(storage).getSavedPhrases("crime")).toEqual(["deter crime"]);
  expect(store.getSavedPhrases("art")).toEqual([]);
  expect(store.list()).toEqual([]);
  store.toggleSavedPhrase("crime","deter crime");
  expect(store.getSavedPhrases("crime")).toEqual([]);
  const key = storage.key(0)!;
  storage.setItem(key,"broken");
  expect(store.toggleSavedPhrase("crime","new")).toEqual({ok:true});
  expect(storage.getItem("ielts:v1:broken:" + key)).toBe("broken");
  expect(store.getSavedPhrases("crime")).toEqual(["new"]);
});

it("reports quota without losing the previous draft", () => {
  const storage = memory();
  const store = createLocalDraftStore(storage);
  store.save(draft());
  storage.setItem = () => { throw new DOMException("full","QuotaExceededError"); };
  expect(store.save({...draft(),essay:"new"})).toEqual({ok:false,reason:"quota"});
  expect(store.get("crime-1")).toEqual(draft());
});

it("handles denied access", () => {
  const store = createLocalDraftStore(new Proxy(memory(), {
    get() { throw new DOMException("blocked","SecurityError"); },
  }));
  expect(store.get("q")).toBeNull();
  expect(store.list()).toEqual([]);
  expect(store.save(draft())).toEqual({ok:false,reason:"unavailable"});
  expect(store.getSavedPhrases("t")).toEqual([]);
  expect(store.toggleSavedPhrase("t","a")).toEqual({ok:false,reason:"unavailable"});
  expect(() => store.remove("q")).not.toThrow();
});

it.each(["draft", "phrases"])("preserves %s if either write fails", type => {
  const storage = memory();
  const store = createLocalDraftStore(storage);
  const save = () => type === "draft" ? store.save(draft()) : store.toggleSavedPhrase("crime","new");
  save();
  const key = storage.key(0)!;
  const backup = "ielts:v1:broken:" + key;
  storage.setItem(key,"bad JSON");
  const set = storage.setItem;
  storage.setItem = (name,value) => {
    if (name === backup) throw new DOMException("blocked","SecurityError");
    set(name,value);
  };
  expect(save()).toEqual({ok:false,reason:"unavailable"});
  expect(storage.getItem(key)).toBe("bad JSON");
  expect(storage.getItem(backup)).toBeNull();
  storage.setItem = (name,value) => {
    if (name === key) throw new DOMException("full","QuotaExceededError");
    set(name,value);
  };
  expect(save()).toEqual({ok:false,reason:"quota"});
  expect(storage.getItem(key)).toBe("bad JSON");
  expect(storage.getItem(backup)).toBe("bad JSON");
  storage.setItem = set;
  expect(save()).toEqual({ok:true});
  expect(storage.length).toBe(2);
});

it("keeps the previous backup after repeated corruption", () => {
  const storage = memory();
  const store = createLocalDraftStore(storage);
  store.save(draft());
  const key = storage.key(0)!;
  const backup = "ielts:v1:broken:" + key;
  for (const raw of ["first","second"]) {
    storage.setItem(key,raw);
    expect(store.save(draft())).toEqual({ok:true});
    expect(storage.getItem(backup)).toBe(raw);
  }
  expect(storage.getItem(backup + ":1")).toBe("first");
  expect(store.list()).toEqual([draft()]);
});

it("stores only the latest valid review independently from its draft", () => {
  const storage = memory();
  const store = createLocalDraftStore(storage);
  const draft = { ...emptyDraft("crime-2", new Date()), essay: "Student text." };
  const key = "ielts:v1:review:crime-2";
  const review = testReview({ questionId: draft.questionId, createdAt: draft.updatedAt });
  expect(store.save(draft)).toEqual({ ok: true });
  storage.setItem(key, "broken");
  expect(store.getReview(draft.questionId)).toBeNull();
  expect(store.saveReview(review)).toEqual({ ok: true });
  expect(storage.getItem("ielts:v1:broken:" + key)).toBe("broken");
  const latest = { ...review, band: 6.5 };
  expect(store.saveReview(latest)).toEqual({ ok: true });
  expect(store.getReview(draft.questionId)).toEqual(latest);
  expect(store.list()).toEqual([draft]);

  const full = createLocalDraftStore(new Proxy(storage, {
    get(target, property, receiver) {
      if (property === "setItem") return () => { throw new DOMException("Full", "QuotaExceededError"); };
      return Reflect.get(target, property, receiver);
    },
  }));
  expect(full.saveReview(review)).toEqual({ ok: false, reason: "quota" });
  expect(full.getReview(draft.questionId)).toEqual(latest);
  expect(full.get(draft.questionId)).toEqual(draft);
});

it("treats a review of the old form as absent and replaces it without calling it damaged", () => {
  const storage = memory();
  const store = createLocalDraftStore(storage);
  storage.setItem("ielts:v1:review:crime-1", JSON.stringify(oldReview()));
  expect(store.getReview("crime-1")).toBeNull();
  expect(store.saveReview(testReview())).toEqual({ ok: true });
  expect(store.getReview("crime-1")).toEqual(testReview());
  expect(storage.length).toBe(1);
});

it("saves an analysis only into the review of its own check", () => {
  const store = createLocalDraftStore(memory());
  const [mine, other] = [crypto.randomUUID(), crypto.randomUUID()];
  const review = testReview({ source: "ai", checkId: mine });
  expect(store.saveAnalysis("crime-1", mine, testAnalysis())).toBeNull();
  store.saveReview(review);
  expect(store.saveAnalysis("crime-1", other, testAnalysis())).toBeNull();
  expect(store.getReview("crime-1")).toEqual(review);
  expect(store.saveAnalysis("crime-1", mine, testAnalysis())).toEqual({ ok: true });
  expect(store.getReview("crime-1")).toEqual({ ...review, analysis: testAnalysis() });
});
