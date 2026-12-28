"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { feedbackState, freshest, joinWait, needsAnalysis, type Failed } from "@/lib/review/analysis-wait";
import { getReview, saveAnalysis } from "@/lib/storage";
import type { Review } from "@/types/review";

/** In this order: the first one still under the sticky bars is what the student is looking at. */
const anchors = ["[data-band]", "[role=tabpanel]:not([hidden]) section[id^=essay-paragraph-]", "[role=tabpanel]:not([hidden])"];

/** The page grows when the analysis arrives: what is being read stays where it is. */
function keepInPlace(update: () => void) {
  const anchor = anchors.flatMap(selector => [...document.querySelectorAll(selector)])
    .find(element => element.getBoundingClientRect().bottom > 110);
  const top = anchor?.getBoundingClientRect().top ?? 0;
  flushSync(update);
  if (anchor && window.scrollY > 0) {
    window.scrollBy({ top: anchor.getBoundingClientRect().top - top, behavior: "instant" });
  }
}

/** The stored result, and the second request for its analysis. */
export function useReview(questionId: string) {
  const [review, setReview] = useState<Review | null | undefined>();
  const [failed, setFailed] = useState<Failed | null>(null);
  const shown = useRef(review);
  shown.current = review;

  const show = useCallback((next: Review | null) => {
    const before = shown.current;
    shown.current = next;
    if (next?.analysis && before && !before.analysis) keepInPlace(() => setReview(next));
    else setReview(next);
  }, []);

  useEffect(() => {
    const refresh = () => show(freshest(shown.current, getReview(questionId)));
    refresh();
    window.addEventListener("ielts:sync", refresh);
    return () => window.removeEventListener("ielts:sync", refresh);
  }, [questionId, show]);

  const gaveUp = Boolean(review && failed && failed.checkId === review.checkId);
  const wanted = gaveUp ? null : needsAnalysis(review);

  useEffect(() => {
    if (!wanted) return;
    const wait = joinWait(wanted);
    let left = false;
    void wait.result.then(outcome => {
      if (left || !outcome) return;
      if (!outcome.ok) {
        setFailed({ checkId: wanted, reason: outcome.reason });
        return;
      }
      const saved = saveAnalysis(questionId, wanted, outcome.analysis);
      const current = shown.current;
      // Another check is stored by now: this result is dropped.
      if (!saved) show(getReview(questionId));
      // Shown even when the browser had no room for it.
      else if (current?.checkId === wanted) show({ ...current, analysis: outcome.analysis });
    });
    return () => {
      left = true;
      wait.leave();
    };
  }, [wanted, questionId, show]);

  const retry = useCallback(() => setFailed(null), []);
  return { review, feedback: review ? feedbackState(review, failed) : null, retry };
}
