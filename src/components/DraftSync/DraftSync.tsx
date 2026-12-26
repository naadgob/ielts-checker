"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createSyncEngine, type SyncStatus } from "@/lib/sync/engine";
import { studentPrefix, syncStore } from "@/lib/sync/store";

let status: SyncStatus = "saved";
let overdue = new Set<string>();
const subscribe = (notify: () => void) => {
  window.addEventListener("ielts:sync-status", notify);
  return () => window.removeEventListener("ielts:sync-status", notify);
};
export function useSyncStatus(id: string) {
  return useSyncExternalStore(subscribe, () => status === "offline" && !overdue.has(id) ? "saved" : status, () => "saved" as const);
}

export function startDraftSync(student: string | undefined) {
  if (!student) return;
  let local: Storage;
  try { local = window.localStorage; } catch { return; }
  const engine = createSyncEngine({
    store: syncStore(local, student), now: Date.now,
    send: (request, keepalive) => fetch("/api/sync", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request), keepalive,
    }),
    editing: id => !window.dispatchEvent(new CustomEvent("ielts:editing", { detail: id, cancelable: true })),
    onPull: () => window.dispatchEvent(new Event("ielts:sync")),
    onStatus: (next, ids = []) => {
      if (status !== next || ids.length !== overdue.size || ids.some(id => !overdue.has(id))) {
        overdue = new Set(ids);
        status = next;
        window.dispatchEvent(new Event("ielts:sync-status"));
      }
    },
  });
  const prefix = studentPrefix(student);
  const saved = (event: Event) => {
    const key = (event as CustomEvent<string>).detail;
    if (key.startsWith(prefix)) engine.changed(key.slice(prefix.length));
  };
  const run = () => void engine.run();
  const visible = () => { if (document.visibilityState === "visible") run(); };
  const close = () => {
    window.dispatchEvent(new Event("ielts:flush"));
    void engine.run(true);
  };
  run();
  window.addEventListener("ielts:local-save", saved);
  window.addEventListener("focus", run);
  window.addEventListener("online", run);
  window.addEventListener("pagehide", close);
  document.addEventListener("focusout", run);
  document.addEventListener("visibilitychange", visible);
  return () => {
    engine.dispose();
    window.removeEventListener("ielts:local-save", saved);
    window.removeEventListener("focus", run);
    window.removeEventListener("online", run);
    window.removeEventListener("pagehide", close);
    document.removeEventListener("focusout", run);
    document.removeEventListener("visibilitychange", visible);
  };
}

export function DraftSync() {
  useEffect(() => startDraftSync(document.documentElement.dataset.student), []);
  return null;
}
