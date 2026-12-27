"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "../Button/Button";
import { Question } from "../ContentEditor/Fields";
import { When } from "../When/When";
import { canStartAttempt } from "@/lib/storage/new-attempt";
import { submissionMinWords } from "@/lib/submissions";
import type { Submission, SubmitResult } from "@/types/submission";
import css from "./CheckScreen.module.css";

/** Asked here and on "My work" before the page is emptied. */
export const newAttemptQuestion = "Your essay stays in My work. The page and the timer start again. Your ideas and plan stay.";
const unavailable = "Could not confirm submission. Check My work before trying again.";
const messages = {
  "too-short": "Write at least 20 words first.",
  "too-long": "Your essay is too long to submit. Make it shorter and try again.",
  limit: "You have submitted many essays today. Try again tomorrow.",
  unavailable,
};

type Props = {
  initial: Submission | null; questionId: string; promptVersion: string;
  essay: string; count: number; target: number; flush: () => void; startAttempt: (saved: Submission) => boolean;
  leave: () => void;
};

export function SubmitEssay({ initial, questionId, promptVersion, essay, count, target, flush, startAttempt, leave }: Props) {
  const [sent, setSent] = useState<{ submission: Submission; previous: string | undefined } | null>(null);
  // Refreshing the page data can bring a review or a newer attempt from another device.
  const latest = sent && initial?.id === sent.previous && initial?.id !== sent.submission.id ? sent.submission : initial;
  const same = canStartAttempt(essay, latest);
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [askAttempt, setAskAttempt] = useState<string>();
  const [attemptError, setAttemptError] = useState(false);
  const router = useRouter();
  useEffect(() => {
    const refresh = () => { if (navigator.onLine) router.refresh(); };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [router]);

  async function submit() {
    if (busy.current) return;
    if (count < submissionMinWords) return setError(messages["too-short"]);
    busy.current = true;
    setPending(true);
    setError("");
    try {
      flush();
      const response = await fetch("/api/submissions", {
        method: "POST",
        signal: AbortSignal.timeout(30_000),
        headers: { "Content-Type": "application/json", "If-Match": promptVersion },
        body: JSON.stringify({ questionId, essay }),
      });
      if (response.status === 401) {
        setError("Not submitted. Copy your work below, then open your personal link again.");
        return;
      }
      if (response.status === 404) {
        setError("This question is no longer available. Copy your work below and contact your teacher.");
        return;
      }
      if (response.status === 412) {
        // The new question comes with the refreshed page, the essay stays.
        setError("Your teacher changed this question. Read it again, then submit.");
        router.refresh();
        return;
      }
      if (!response.ok) {
        setError(unavailable);
        return;
      }
      const result: SubmitResult = await response.json();
      if (result.ok) {
        setSent({ submission: result.submission, previous: initial?.id });
        router.refresh();
      }
      else setError(messages[result.reason] ?? unavailable);
    } catch {
      setError(unavailable);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return <>
    <h2>Submit to your teacher</h2>
    {latest && same ? <>
      <p role="status">{latest.reviewedAt
        ? <>Reviewed by your teacher <When iso={latest.reviewedAt} day />.</>
        : <>Submitted <When iso={latest.submittedAt} />. Your teacher has not reviewed it yet.</>}</p>
      <Link className={css.myWork} href="/my-work" onNavigate={leave}>See it in My work</Link>
    </>
      : <>
        <p>{latest ? "You changed your essay after you submitted it." : "Send a copy to your teacher. Later edits stay in your draft until you submit again."}</p>
        {count >= submissionMinWords && count < target && <p className={css.submitHint}>{count} of {target} words. You can still submit it.</p>}
        {count < submissionMinWords && <p className={css.submitHint}>Write at least {submissionMinWords} words to submit. You have {count}.</p>}
        <Button onClick={submit} disabled={pending || count < submissionMinWords}>{pending ? "Submitting…" : latest ? "Submit again" : "Submit my essay"}</Button>
      </>}
    {latest && same && (askAttempt === latest.id
      ? <Question action="Start again" text={newAttemptQuestion}
        confirm={() => {
          if (!startAttempt(latest)) {
            setAskAttempt(undefined);
            setAttemptError(true);
          }
        }} cancel={() => setAskAttempt(undefined)} />
      : <button className={css.attempt} type="button" onClick={() => {
        setAttemptError(false);
        setAskAttempt(latest.id);
      }}>Start a new attempt</button>)}
    {attemptError && <p role="alert" className={css.submitError}>Could not start a new attempt. Your essay is still here.</p>}
    {error && !same && <p role="alert" className={css.submitError}>{error}</p>}
  </>;
}
