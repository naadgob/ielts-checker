import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Draft } from "@/types/draft";
import { createAutosave } from "./autosave";
import { emptyDraft, type DraftStore, type SaveResult } from "./index";

function setup() {
  let saved: Draft | null = null;
  const get = vi.fn(() => saved);
  const save = vi.fn((draft: Draft): SaveResult => {
    saved = draft;
    return { ok: true };
  });
  const store: DraftStore = {
    get, save, list: () => [], remove: () => {},
    getSavedPhrases: () => [], toggleSavedPhrase: () => ({ ok: true }),
  };
  const onStatus = vi.fn();
  const autosave = createAutosave({ store, questionId: "crime-1", now: () => new Date(), onStatus });
  const write = (essay: string) => autosave.change(draft => ({ ...draft, essay }));

  return { ...autosave, get, save, write, onStatus };
}

describe("autosave", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("reports a failed navigation flush and retries the same text", () => {
    const draft = setup();
    expect(draft.flush()).toBe(true);
    draft.write("still here");
    draft.save.mockReturnValueOnce({ ok: false, reason: "quota" });
    expect(draft.flush()).toBe(false);
    expect(draft.refresh()).toBeNull();
    expect(draft.flush()).toBe(true);
    expect(draft.get()?.essay).toBe("still here");
  });

  it("leaves an untouched draft out of storage", () => {
    const draft = setup();
    expect(draft.load().essay).toBe("");
    draft.dispose();
    expect(draft.save).not.toHaveBeenCalled();
  });

  it("waits for 500 ms of quiet and sets updatedAt when the text changes", () => {
    const draft = setup();
    draft.write("first");
    vi.advanceTimersByTime(499);
    const changed = draft.write("second");
    expect(changed.updatedAt).toBe(new Date().toISOString());
    vi.advanceTimersByTime(499);
    expect(draft.save).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(draft.save).toHaveBeenCalledExactlyOnceWith(changed);
  });

  it("writes after five seconds of continuous typing", () => {
    const draft = setup();
    for (let index = 0; index < 20; index++) {
      draft.write(String(index));
      vi.advanceTimersByTime(250);
    }
    expect(draft.save).toHaveBeenCalledTimes(1);
    expect(draft.get()?.essay).toBe("19");
    vi.advanceTimersByTime(500);
    expect(draft.save).toHaveBeenCalledTimes(1);
  });

  it("keeps unsaved work and the error until a successful retry", () => {
    const draft = setup();
    draft.save.mockReturnValueOnce({ ok: false, reason: "quota" });
    draft.write("first");
    draft.flush();
    expect(draft.onStatus).toHaveBeenLastCalledWith("error");
    draft.write("second");
    expect(draft.onStatus).toHaveBeenLastCalledWith("error");
    expect(draft.load().essay).toBe("second");
    draft.dispose();
    expect(draft.onStatus).toHaveBeenLastCalledWith("saved");
    expect(draft.get()?.essay).toBe("second");
  });

  it("only replaces the current essay when the immediate local write succeeds", () => {
    const draft = setup();
    draft.write("my submitted essay");
    draft.flush();
    const clear = (value: Draft) => ({ ...value, essay: "" });
    draft.save.mockReturnValueOnce({ ok: false, reason: "quota" });
    expect(draft.changeAndSave(clear)).toBeNull();
    expect(draft.load().essay).toBe("my submitted essay");
    expect(draft.get()?.essay).toBe("my submitted essay");
    expect(draft.changeAndSave(clear)?.essay).toBe("");
    expect(draft.get()?.essay).toBe("");
  });

  it("passes the newest saved text to a guarded immediate edit", () => {
    const draft = setup();
    const original = draft.write("submitted essay");
    draft.flush();
    draft.get.mockReturnValue({ ...original, essay: "newer essay in another tab" });
    expect(draft.changeAndSave(value => value.essay === original.essay ? { ...value, essay: "" } : value)).toBeNull();
    expect(draft.save).toHaveBeenCalledOnce();
  });

  it("refreshes clean drafts and retains pending changes", () => {
    const draft = setup();
    draft.load();
    const external = { ...emptyDraft("crime-1", new Date()), essay: "other tab" };
    draft.get.mockReturnValue(external);
    expect(draft.refresh()).toBe(external);
    draft.write("this tab");
    expect(draft.refresh()).toBeNull();
    expect(draft.load().essay).toBe("this tab");
  });
});
