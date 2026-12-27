"use client";

import { useEffect, useState } from "react";
import { createBrowserDraftStore } from "@/lib/storage";
import type { Draft } from "@/types/draft";

export function useDraftList() {
  const [drafts, setDrafts] = useState<Draft[] | null>(null);

  useEffect(() => {
    const refresh = () => setDrafts(createBrowserDraftStore().list());
    const events = ["pageshow", "storage", "ielts:sync"] as const;
    refresh();
    for (const event of events) window.addEventListener(event, refresh);
    return () => {
      for (const event of events) window.removeEventListener(event, refresh);
    };
  }, []);

  return drafts;
}
