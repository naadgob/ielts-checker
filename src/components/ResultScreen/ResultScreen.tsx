"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { splitEssay } from "@/lib/essay/pieces";
import { taskCriteria, formatBand, shortenQuote, weakestCriterion } from "@/lib/review/criteria";
import { getReview } from "@/lib/storage";
import { practiceHref, type StepIds } from "@/lib/steps";
import { taskOf } from "@/lib/tasks";
import type { Task1 } from "@/types/content";
import type { TextRange } from "@/types/essay";
import { criterionIds, type CriterionId, type Review, type ReviewNote } from "@/types/review";
import button from "../Button/Button.module.css";
import { Fold } from "../Fold/Fold";
import { EssayIssueActions, EssayIssues, useEssayIssues } from "../EssayIssues/EssayIssues";
import shared from "../EssayIssues/EssayIssues.module.css";
import plaque from "../Plaque.module.css";
import { QuestionPanel } from "../QuestionPanel/QuestionPanel";
import { StepHeader } from "../StepHeader/StepHeader";
import { StepIntro } from "../StepIntro/StepIntro";
import { TabPanel, Tabs } from "../Tabs/Tabs";
import { useDraft } from "../useDraft";
import { ChartFold } from "../Visual/ChartPage";
import css from "./ResultScreen.module.css";

export function ResultScreen({ topic, ids, chart, sampleChart }: {
  topic: string; ids: StepIds;
  /** The Task 1 drawing, and the one which the example essay describes. */
  chart?: Task1; sampleChart?: Task1;
}) {
  const { draft } = useDraft(ids.questionId);
  const [review, setReview] = useState<Review | null | undefined>();
  useEffect(() => {
    const refresh = () => setReview(getReview(ids.questionId));
    refresh();
    window.addEventListener("ielts:sync", refresh);
    return () => window.removeEventListener("ielts:sync", refresh);
  }, [ids.questionId]);

  const check = practiceHref("check", ids.questionId);
  return <>
    <StepHeader topic={topic} current="check" ids={ids} />
    {review ? <ReviewDetails review={review} essay={draft?.essay} chart={review.source === "sample" ? sampleChart : chart} /> :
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

function ReviewDetails({ review, essay, chart }: { review: Review; essay?: string; chart?: Task1 }) {
  const task = taskOf(review.questionId);
  const criteriaInfo = taskCriteria[task];
  const [highlight, setHighlight] = useState<TextRange | null>(null);
  const { corrections } = review;
  const count = corrections.length;
  // The essay is far below the band, so nothing opens until the student asks.
  const controls = useEssayIssues(count, false);
  const { selected, openIssue, panel, heading, close, closeStrip } = controls;
  const correction = selected === undefined ? undefined : corrections[selected - 1];
  const paragraphs = useMemo(() => splitEssay(review.essay, corrections.map(item => ({
    start: item.start, end: item.end, rule: item.criterion, message: item.why,
  })), highlight ? [highlight] : [], task), [review.essay, corrections, highlight, task]);
  const sample = review.source === "sample";
  const unchanged = essay === review.essay;
  const write = practiceHref("write", review.questionId);
  const check = practiceHref("check", review.questionId);
  const band = formatBand(review.band);
  const changed = !sample && essay !== undefined && !unchanged;
  const [tab, setTab] = useState<"score" | "mistakes" | "essay">("score");
  const [openCriterion, setOpenCriterion] = useState<CriterionId | null>(() => weakestCriterion(review.criteria));

  useLayoutEffect(() => {
    if (!highlight) return;
    const fragment = document.querySelector("." + shared.highlight);
    fragment?.scrollIntoView({ block: "center" });
    fragment?.closest("section")?.focus({ preventScroll: true });
  }, [highlight]);

  function showQuote(at: TextRange) {
    if (selected !== undefined) close();
    setTab("essay");
    setHighlight({ ...at });
  }

  function showCorrection(number: number) {
    flushSync(() => setTab("essay"));
    const trigger = controls.triggers.current.get(number);
    if (trigger) openIssue(number, trigger, true);
  }

  function renderNote(label: string, note: ReviewNote | null) {
    if (!note) return null;
    const { at } = note;
    return <div className={css.advise} data-kind={label}>
      <dt>{label}</dt>
      <dd>
        <p>{note.text}</p>
        {at && <button type="button" className={css.quoteLink} onClick={() => showQuote(at)}>
          “{shortenQuote(review.essay.slice(at.start, at.end))}”
        </button>}
      </dd>
    </div>;
  }

  const advice = (className?: string) => <section className={plaque.plaque + " " + className}>
    <h2 className={plaque.caption}>Improve this first</h2>
    <p>{review.next}</p>
    <Link href={write}>Improve my essay
      <svg aria-hidden width="16" height="16" viewBox="0 0 16 16"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
    </Link>
  </section>;

  return <main className={shared.layout + " " + css.page} data-open={Boolean(correction)}>
    <div className={shared.main}>
      <div className={css.hero} data-short={tab !== "score"}>
        <div className={css.title}>
          <h1>{sample ? "Example result" : "Your result"}</h1>
          {sample && <p className={css.about}>It is not about your essay.</p>}
          {tab === "score" && <div className={css.estimate}>
            <p aria-hidden="true">Estimated band</p>
            <p>This is an estimate for Task {task}, not an official IELTS score.</p>
          </div>}
          {changed && <p>You changed your essay after this check.</p>}
        </div>
        <p className={css.big} aria-hidden="true">{band}</p>
        <span className="sr-only">{"Estimated band " + band}</span>
        {tab === "score" && advice(css.heroAdvice)}
      </div>

      <Tabs label="Result sections" sticky selected={tab} onChange={next => {
        closeStrip();
        setTab(next);
      }} tabs={[
        { id: "score", label: "Score" },
        { id: "mistakes", label: "Mistakes", count: count || undefined, tone: "fix" },
        { id: "essay", label: "Essay" },
      ]} />

      <TabPanel id="score" selected={tab}>
        {advice(css.advice)}

        <section className={css.section}>
          <h2>Four IELTS criteria</h2>
          <div className={css.criteria}>{criterionIds.map(id => {
            const { name, description } = criteriaInfo[id];
            const { band, good, improve } = review.criteria[id];
            return <Fold key={id} id={"criterion-" + id} title={name} wideOpen open={openCriterion === id}
              onToggle={() => setOpenCriterion(openCriterion === id ? null : id)}
              note={<span className={css.mark}><span aria-hidden="true">{band}</span><span className="sr-only">Band {band}</span></span>}>
              <p className={css.caption}>{description}</p>
              <dl>{renderNote("Improve", improve)}{renderNote("Good", good)}</dl>
            </Fold>;
          })}</div>
        </section>
      </TabPanel>

      <TabPanel id="mistakes" selected={tab}>
        <h2 className="sr-only">Mistakes</h2>
        {count ? <ol className={css.mistakes}>{corrections.map((item, index) => <li key={item.start}>
          <span className={css.number} aria-hidden>{index + 1}</span>
          <div>
            <p className={css.change}>
              <button type="button" className={css.was} onClick={() => showCorrection(index + 1)}>
                <span className="sr-only">{sample ? "In the essay" : "You wrote"}: </span>
                <span className={css.wrong}>{review.essay.slice(item.start, item.end)}</span>
              </button>
              <span aria-hidden> → </span>
              <span className="sr-only">Better: </span>
              <strong>{item.corrected}</strong>
            </p>
            <p className={css.why}>{item.why}</p>
          </div>
        </li>)}</ol> : <p className={css.none}>No mistakes to correct.</p>}
      </TabPanel>

      <TabPanel id="essay" selected={tab}>
        <div className={css.question}><QuestionPanel prompt={review.question} fold /></div>
        <ChartFold chart={chart} always />
        <section className={shared.split + " " + css.essay}>
          <div>
          <h2 className="sr-only">{sample ? "Example essay" : "Your essay"}</h2>
          <div className={shared.summary}>
            <p>{count > 1 ? `${count} corrections. Press a number in the text.`
              : count === 1 ? "1 correction." : "No mistakes to correct."}</p>
            {count > 0 && <button type="button" className={shared.first + " " + css.showFirst}
              onClick={event => openIssue(1, event.currentTarget, true)}>Show the first</button>}
          </div>
          <EssayIssues essay={review.essay} paragraphs={paragraphs} controls={controls}
            highlight={highlight} issueLabel="Correction" />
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
        </section>
      </TabPanel>

      <div className={css.links}>
        <Link href={check}>Back to Check</Link>
      </div>
    </div>

  </main>;
}
