"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createAutosave, type SaveStatus } from "@/lib/storage/autosave";
import { createBrowserDraftStore } from "@/lib/storage";
import type { Draft } from "@/types/draft";

export function useDraft(questionId: string) {
  const autosave = useRef<ReturnType<typeof createAutosave> | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [hadDraft, setHadDraft] = useState<boolean | null>(null);
  const [status, setStatus] = useState<SaveStatus>("idle");

  useEffect(() => {
    const store = createBrowserDraftStore();
    setHadDraft(store.get(questionId) !== null);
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

    function refresh() {
      const updated = save.refresh();
      if (updated) setDraft(updated);
    }

    function visibility() {
      if (document.visibilityState === "hidden") save.flush();
      else refresh();
    }

    window.addEventListener("pagehide", save.flush);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("pagehide", save.flush);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", visibility);
      autosave.current = null;
      save.dispose();
    };
  }, [questionId]);

  const change = useCallback((patch: (draft: Draft) => Draft) => {
    const updated = autosave.current?.change(patch);
    if (updated) setDraft(updated);
  }, []);
  const flush = useCallback(() => autosave.current?.flush(), []);

  return { draft, hadDraft, status, change, flush };
}
