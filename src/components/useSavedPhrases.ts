"use client";

import { useEffect, useState } from "react";
import { phraseKey } from "@/lib/content/reading";
import { createBrowserDraftStore } from "@/lib/storage";

export function useSavedPhrases(topicId: string) {
  const [phrases, setPhrases] = useState<string[]>([]);
  const [error, setError] = useState(false);

  useEffect(() => {
    function refresh() { setPhrases(createBrowserDraftStore().getSavedPhrases(topicId)); }
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("ielts:sync", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("ielts:sync", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [topicId]);

  function toggle(phrase: string) {
    const store = createBrowserDraftStore();
    const key = phraseKey(phrase);
    const matching = store.getSavedPhrases(topicId).find(saved => phraseKey(saved) === key);
    const result = store.toggleSavedPhrase(topicId, matching ?? phrase);
    if (result.ok) setPhrases(store.getSavedPhrases(topicId));
    setError(!result.ok);
  }

  return { phrases, error, toggle, saved: new Set(phrases.map(phraseKey)) };
}
