"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createAutosave, type SaveStatus } from "@/lib/storage/autosave";
import { createBrowserDraftStore } from "@/lib/storage";
import type { Draft } from "@/types/draft";

export function useDraft(questionId: string) {
  const autosave = useRef<ReturnType<typeof createAutosave> | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [status, setStatus] = useState<SaveStatus>("idle");

  useEffect(() => {
    const store = createBrowserDraftStore();
    const save = createAutosave({
      store,
      questionId,
      now: () => new Date(),
      onStatus: setStatus,
    });
    autosave.current = save;
    setDraft(save.load());

    let deferred = false;
    // A cursor left in the field is not typing: back from another device, the student must see the newer text.
    let typed = false;
    const typing = () => { typed = true; };
    const away = () => { typed = false; };
    const editing = () => typed && !!document.documentElement.dataset.student &&
      !!document.activeElement?.closest("textarea, input, [contenteditable=true]");
    function refresh() {
      if (editing()) { deferred = true; return; }
      deferred = false;
      const updated = save.refresh();
      if (updated) setDraft(updated);
    }

    function protect(event: Event) {
      if ((event as CustomEvent<string>).detail === "draft:" + questionId && editing()) {
        save.flush();
        event.preventDefault();
      }
    }
    const blurred = () => { if (deferred) refresh(); };
    document.addEventListener("focusout", blurred);
    document.addEventListener("input", typing, true);
    window.addEventListener("blur", away);
    window.addEventListener("ielts:editing", protect);
    window.addEventListener("ielts:flush", save.flush);

    function visibility() {
      if (document.visibilityState === "hidden") {
        save.flush();
        away();
      } else refresh();
    }

    function warn(event: BeforeUnloadEvent) {
      if (!save.flush()) event.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    window.addEventListener("pagehide", save.flush);
    window.addEventListener("focus", refresh);
    window.addEventListener("ielts:sync", refresh);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("pagehide", save.flush);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("ielts:sync", refresh);
      document.removeEventListener("visibilitychange", visibility);
      document.removeEventListener("focusout", blurred);
      document.removeEventListener("input", typing, true);
      window.removeEventListener("blur", away);
      window.removeEventListener("ielts:editing", protect);
      window.removeEventListener("ielts:flush", save.flush);
      autosave.current = null;
      save.dispose();
    };
  }, [questionId]);

  const change = useCallback((patch: (draft: Draft) => Draft) => {
    const updated = autosave.current?.change(patch);
    if (updated) setDraft(updated);
  }, []);
  const changeAndSave = useCallback((patch: (draft: Draft) => Draft) => {
    const updated = autosave.current?.changeAndSave(patch);
    if (updated) setDraft(updated);
    return Boolean(updated);
  }, []);
  const flush = useCallback((event?: { preventDefault(): void }) => {
    if (autosave.current?.flush() === false && event &&
        !window.confirm("Your changes could not be saved. Leave and lose them? Cancel to stay and copy your work.")) {
      event.preventDefault();
    }
  }, []);

  return { draft, status, change, changeAndSave, flush };
}
