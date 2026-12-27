import type { Draft } from "@/types/draft";
import { emptyDraft, type DraftStore } from "./index";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

type Options = {
  store: DraftStore;
  questionId: string;
  now: () => Date;
  onStatus: (status: SaveStatus) => void;
};

export function createAutosave({ store, questionId, now, onStatus }: Options) {
  let current: Draft | undefined;
  let dirty = false;
  let status: SaveStatus = "idle";
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let deadline: ReturnType<typeof setTimeout> | undefined;

  function setStatus(next: SaveStatus) {
    if (status === next) return;
    status = next;
    onStatus(next);
  }

  function read() {
    const saved = store.get(questionId);
    current = saved ?? emptyDraft(questionId, now());
    setStatus(saved ? "saved" : "idle");
    return current;
  }

  function load() {
    return current ?? read();
  }

  function cancelTimers() {
    clearTimeout(debounce);
    clearTimeout(deadline);
    debounce = deadline = undefined;
  }

  function flush() {
    cancelTimers();
    if (!dirty || !current) return true;

    if (store.save(current).ok) {
      dirty = false;
      setStatus("saved");
    } else {
      setStatus("error");
    }
    return !dirty;
  }

  function change(patch: (draft: Draft) => Draft) {
    const previous = load();
    const changed = patch(previous);
    if (changed === previous) return previous;

    current = { ...changed, updatedAt: now().toISOString() };
    dirty = true;
    if (status !== "error") setStatus("saving");
    clearTimeout(debounce);
    debounce = setTimeout(flush, 500);
    deadline ??= setTimeout(flush, 5_000);
    return current;
  }

  function changeAndSave(patch: (draft: Draft) => Draft): Draft | null {
    // Check the newest saved draft when another tab may have changed the essay.
    const previous = dirty ? load() : store.get(questionId) ?? load();
    const changed = patch(previous);
    if (changed === previous) return null;
    const next = { ...changed, updatedAt: now().toISOString() };
    if (!store.save(next).ok) return null;
    cancelTimers();
    current = next;
    dirty = false;
    setStatus("saved");
    return current;
  }

  return {
    load,
    change,
    changeAndSave,
    flush,
    refresh: () => dirty ? null : read(),
    dispose: flush,
  };
}
