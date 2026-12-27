"use client";

import { useEffect, useRef, useState } from "react";
import { allSent, clearStudent } from "@/lib/sync/store";
import { Button } from "../Button/Button";
import css from "./SignOut.module.css";

const wait = 5000;

async function send(id: string) {
  // This browser's own notes are not enough: the database may have been restored from an older copy.
  let answered = false;
  const synced = () => { answered = true; };
  window.addEventListener("ielts:synced", synced);
  try {
    window.dispatchEvent(new Event("ielts:send-now"));
    const until = Date.now() + wait;
    while (!answered || !allSent(id)) {
      if (Date.now() >= until) return false;
      await new Promise(done => setTimeout(done, 100));
    }
    return true;
  } finally { window.removeEventListener("ielts:synced", synced); }
}

async function endSession() {
  try {
    // "manual": the answer is the 303 itself, the start page is loaded below.
    const response = await fetch("/api/sign-out", { method: "POST", redirect: "manual", signal: AbortSignal.timeout(10_000) });
    return response.type === "opaqueredirect";
  } catch {
    return false;
  }
}

export function SignOut({ id, name }: { id: string; name: string }) {
  const [busy, setBusy] = useState(false);
  // "unsent": some work is only here. "failed": the server did not sign us out.
  const [problem, setProblem] = useState<"unsent" | "failed">();
  const [unsent, setUnsent] = useState(false);
  const retry = useRef<HTMLButtonElement>(null);

  useEffect(() => { if (problem && !busy) retry.current?.focus(); }, [problem, busy]);

  async function signOut(anyway: boolean) {
    if (busy) return;
    setBusy(true);
    if (!anyway && !await send(id)) {
      setUnsent(true);
      setProblem("unsent");
      return setBusy(false);
    }
    if (!await endSession()) {
      setProblem("failed");
      return setBusy(false);
    }
    if (!anyway) {
      window.dispatchEvent(new Event("ielts:stop-sync"));
      // Removes nothing if something is unsent after all.
      clearStudent(id);
    }
    window.location.assign("/");
  }

  if (!problem) return <p className={css.line}>
    <span>Signed in as {name}.</span>
    <button className={css.link} aria-disabled={busy} onClick={() => signOut(false)}>{busy ? "Signing out…" : "Sign out"}</button>
  </p>;

  return <div className={css.question}>
    <p role="alert">{problem === "unsent" ? "Some work may be saved only here. Try again before signing out. If you sign out anyway, local copies stay on this device."
      : "You are still signed in. Connect to the internet and try again."}</p>
    <div className={css.buttons}>
      <Button ref={retry} aria-disabled={busy} onClick={() => signOut(false)}>{busy ? "Signing out…" : "Try again"}</Button>
      {unsent && <Button aria-disabled={busy} onClick={() => signOut(true)}>Sign out anyway</Button>}
    </div>
  </div>;
}
