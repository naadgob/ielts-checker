"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "../Button/Button";
import { When } from "../When/When";
import { submissionMinWords, submissionText } from "@/lib/submissions";
import type { Submission, SubmitResult } from "@/types/submission";
import css from "./CheckScreen.module.css";

const unavailable = "Not submitted. Check your connection and try again.";
const messages = {
  "too-short": "Write at least 20 words first.",
  "too-long": "Your essay is too long to submit. Make it shorter and try again.",
  limit: "You have submitted many essays today. Try again tomorrow.",
  unavailable,
};

type Props = {
  initial: Submission | null; questionId: string; promptVersion: string;
  essay: string; count: number; target: number; flush: () => void;
};

export function SubmitEssay({ initial, questionId, promptVersion, essay, count, target, flush }: Props) {
  const [sent, setSent] = useState<{ submission: Submission; previous: string | undefined } | null>(null);
  // Refreshing the page data can bring a review or a newer attempt from another device.
  const latest = sent && initial?.id === sent.previous && initial?.id !== sent.submission.id ? sent.submission : initial;
  const same = latest?.essay === submissionText(essay);
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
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
        headers: { "Content-Type": "application/json", "If-Match": promptVersion },
        body: JSON.stringify({ questionId, essay }),
      });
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
    {latest && same ? <p role="status">{latest.reviewedAt
      ? <>Reviewed by your teacher <When iso={latest.reviewedAt} day />.</>
      : <>Submitted <When iso={latest.submittedAt} />. Your teacher has not reviewed it yet.</>}</p>
      : <>
        <p>{latest ? "You changed your essay after you submitted it." : "Your teacher will see that this essay is ready."}</p>
        {count >= submissionMinWords && count < target && <p className={css.submitHint}>{count} of {target} words. You can still submit it.</p>}
        <Button onClick={submit} disabled={pending}>{pending ? "Submitting…" : latest ? "Submit again" : "Submit my essay"}</Button>
      </>}
    {error && <p role="alert" className={css.submitError}>{error}</p>}
  </>;
}
