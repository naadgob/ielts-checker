"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createSyncEngine, type SyncStatus } from "@/lib/sync/engine";
import { studentPrefix, syncStore } from "@/lib/sync/store";

let status: SyncStatus = "saved";
let overdue = new Set<string>();
let pending = new Set<string>();
function recordStatus(id: string) {
  if (status === "unauthorized" || status === "switched") return status;
  if (overdue.has(id)) return "offline";
  return pending.has(id) ? "pending" : "saved";
}
const subscribe = (notify: () => void) => {
  window.addEventListener("ielts:sync-status", notify);
  return () => window.removeEventListener("ielts:sync-status", notify);
};
export function useSyncStatus(id: string) {
  return useSyncExternalStore(subscribe, () => recordStatus(id), () => "saved" as const);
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
      // A request that hangs would hold back all the next ones.
      signal: AbortSignal.timeout(30_000),
    }),
    editing: id => !window.dispatchEvent(new CustomEvent("ielts:editing", { detail: id, cancelable: true })),
    onPull: () => window.dispatchEvent(new Event("ielts:sync")),
    onSynced: () => window.dispatchEvent(new Event("ielts:synced")),
    onStatus: (next, ids = [], waiting = []) => {
      if (status !== next || ids.length !== overdue.size || ids.some(id => !overdue.has(id)) ||
          waiting.length !== pending.size || waiting.some(id => !pending.has(id))) {
        pending = new Set(waiting);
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
  const online = () => engine.retry();
  const close = () => {
    window.dispatchEvent(new Event("ielts:flush"));
    void engine.run(true);
  };
  // Phones often close a hidden page without "pagehide".
  const visible = () => { if (document.visibilityState === "visible") run(); else close(); };
  // For "Sign out": send now, and later stop, so that a late answer cannot bring back removed work.
  const stop = () => engine.dispose();
  run();
  window.addEventListener("ielts:send-now", online);
  window.addEventListener("ielts:stop-sync", stop);
  window.addEventListener("ielts:local-save", saved);
  window.addEventListener("focus", run);
  window.addEventListener("online", online);
  window.addEventListener("pagehide", close);
  document.addEventListener("focusout", run);
  document.addEventListener("visibilitychange", visible);
  return () => {
    engine.dispose();
    window.removeEventListener("ielts:send-now", online);
    window.removeEventListener("ielts:stop-sync", stop);
    window.removeEventListener("ielts:local-save", saved);
    window.removeEventListener("focus", run);
    window.removeEventListener("online", online);
    window.removeEventListener("pagehide", close);
    document.removeEventListener("focusout", run);
    document.removeEventListener("visibilitychange", visible);
  };
}

export function DraftSync() {
  useEffect(() => startDraftSync(document.documentElement.dataset.student), []);
  return null;
}
