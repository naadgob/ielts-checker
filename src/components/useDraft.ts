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
      onStatus: next => {
        if (next !== "saving") setStatus(next);
      },
    });
    autosave.current = save;
    setDraft(save.load());

    let deferred = false;
    const editing = () => !!document.documentElement.dataset.student &&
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
    window.addEventListener("ielts:editing", protect);
    window.addEventListener("ielts:flush", save.flush);

    function visibility() {
      if (document.visibilityState === "hidden") save.flush();
      else refresh();
    }

    window.addEventListener("pagehide", save.flush);
    window.addEventListener("focus", refresh);
    window.addEventListener("ielts:sync", refresh);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("pagehide", save.flush);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("ielts:sync", refresh);
      document.removeEventListener("visibilitychange", visibility);
      document.removeEventListener("focusout", blurred);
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
  const flush = useCallback(() => autosave.current?.flush(), []);

  return { draft, status, change, flush };
}
