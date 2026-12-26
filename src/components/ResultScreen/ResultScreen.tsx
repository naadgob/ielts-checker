"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { splitEssay } from "@/lib/essay/pieces";
import { criteriaInfo, formatBand, shortenQuote } from "@/lib/review/criteria";
import { getReview } from "@/lib/storage";
import { practiceHref, type StepIds } from "@/lib/steps";
import type { TextRange } from "@/types/essay";
import { criterionIds, type Review, type ReviewNote } from "@/types/review";
import button from "../Button/Button.module.css";
import { EssayIssueActions, EssayIssues, useEssayIssues } from "../EssayIssues/EssayIssues";
import shared from "../EssayIssues/EssayIssues.module.css";
import { QuestionPanel } from "../QuestionPanel/QuestionPanel";
import { StepHeader } from "../StepHeader/StepHeader";
import { StepIntro } from "../StepIntro/StepIntro";
import { useDraft } from "../useDraft";
import css from "./ResultScreen.module.css";

export function ResultScreen({ topic, ids }: { topic: string; ids: StepIds }) {
  const { draft } = useDraft(ids.questionId);
  const [review, setReview] = useState<Review | null | undefined>();
  useEffect(() => setReview(getReview(ids.questionId)), [ids.questionId]);

  const check = practiceHref("check", ids.questionId);
  return <>
    <StepHeader topic={topic} current="check" ids={ids} />
    {review ? <ReviewDetails review={review} essay={draft?.essay} /> :
      <main className={shared.layout} aria-busy={review === undefined}>
        <div className={shared.main}>
          <StepIntro title="Your result" />
          {review === null && <div className={css.empty}>
            <p>You have no result yet. Go to Check to get your band score.</p>
            <Link className={button.button + " " + button.primary} href={check}>Go to Check</Link>
          </div>}
        </div>
      </main>}
  </>;
}

function ReviewDetails({ review, essay }: { review: Review; essay?: string }) {
  const [highlight, setHighlight] = useState<TextRange | null>(null);
  const { corrections } = review;
  const count = corrections.length;
  // The essay is far below the band, so nothing opens until the student asks.
  const controls = useEssayIssues(count, false);
  const { selected, openIssue, panel, heading, close } = controls;
  const correction = selected === undefined ? undefined : corrections[selected - 1];
  const paragraphs = useMemo(() => splitEssay(review.essay, corrections.map(item => ({
    start: item.start, end: item.end, rule: item.criterion, message: item.why,
  })), highlight ? [highlight] : []), [review.essay, corrections, highlight]);
  const sample = review.source === "sample";
  const unchanged = essay === review.essay;
  const write = practiceHref("write", review.questionId);
  const check = practiceHref("check", review.questionId);
  const band = formatBand(review.band);

  useLayoutEffect(() => {
    if (!highlight) return;
    const fragment = document.querySelector("." + shared.highlight);
    fragment?.scrollIntoView({ block: "center" });
    fragment?.closest("section")?.focus({ preventScroll: true });
  }, [highlight]);

  function showQuote(at: TextRange) {
    if (selected !== undefined) close();
    setHighlight({ ...at });
  }

  function renderNote(label: string, note: ReviewNote | null) {
    if (!note) return null;
    const { at } = note;
    return <div className={css.note}>
      <dt>{label}</dt>
      <dd>
        <p>{note.text}</p>
        {at && <button type="button" className={css.quoteLink} onClick={() => showQuote(at)}>
          “{shortenQuote(review.essay.slice(at.start, at.end))}”
        </button>}
      </dd>
    </div>;
  }

  return <main className={shared.layout} data-open={Boolean(correction)}>
    <div className={shared.main}>
      <StepIntro title={sample ? "Example result" : "Your result"}>{sample ? "This is an example. It is not about your essay." : undefined}</StepIntro>

      <section className={css.band}>
        <div aria-hidden="true">
          <p>Estimated band</p>
          <p className={css.score}>{band}</p>
        </div>
        <span className="sr-only">{"Estimated band " + band}</span>
        <p className={css.caption}>This is an estimate for Task 2, not an official IELTS score.</p>
        {!sample && essay !== undefined && !unchanged && <p>You changed your essay after this check.</p>}
      </section>

      <section className={css.section}>
        <h2>Improve this first</h2>
        <p>{review.next}</p>
      </section>
      <div className={css.question}><QuestionPanel prompt={review.question} fold /></div>

      <section className={css.section}>
        <h2>Four IELTS criteria</h2>
        {criterionIds.map(id => {
          const { name, description } = criteriaInfo[id];
          const { band, good, improve } = review.criteria[id];
          return <section key={id} className={css.criterion}>
            <div className={css.criterionHeading}><h3>{name}</h3><span>Band {band}</span></div>
            <p className={css.caption}>{description}</p>
            <dl>{renderNote("Good", good)}{renderNote("Improve", improve)}</dl>
          </section>;
        })}
      </section>

      <section className={css.section}>
        <h2>{sample ? "Example essay" : "Your essay"}</h2>
        <div className={shared.summary}>
          <p>{count > 1 ? `${count} corrections. Press a number in the text.`
            : count === 1 ? "1 correction." : "No mistakes to correct."}</p>
          {count > 0 && <button type="button" className={shared.first + " " + css.showFirst}
            onClick={event => openIssue(1, event.currentTarget, true)}>Show the first</button>}
        </div>
        <EssayIssues essay={review.essay} paragraphs={paragraphs} controls={controls}
          highlight={highlight} issueLabel="Correction" />
      </section>

      <div className={css.links}>
        <Link className={button.button + " " + button.primary} href={write}>Improve my essay</Link>
        <Link href={check}>Back to Check</Link>
      </div>
    </div>

    {correction && selected !== undefined && <aside className={shared.panel} ref={panel} aria-label="Correction details">
      <div className={shared.panelTop}>
        <h2 ref={heading} tabIndex={-1}>{selected} of {count}</h2>
        <button type="button" onClick={close}>Close</button>
      </div>
      <p>{criteriaInfo[correction.criterion].name}</p>
      <dl className={css.correction}>
        <div className={css.note}>
          <dt>{sample ? "In the essay" : "You wrote"}</dt>
          <dd className={shared.quote}>{review.essay.slice(correction.start, correction.end)}</dd>
        </div>
        <div className={css.note}>
          <dt>Better</dt>
          <dd className={shared.quote}>{correction.corrected}</dd>
        </div>
      </dl>
      <p>{correction.why}</p>
      {!sample && unchanged && <Link href={write + "?at=" + correction.start + "&to=" + correction.end}>Fix it in Write</Link>}
      <EssayIssueActions controls={controls} count={count} />
    </aside>}
  </main>;
}
