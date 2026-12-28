"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { splitEssay } from "@/lib/essay/pieces";
import type { FeedbackState } from "@/lib/review/analysis-wait";
import { taskCriteria, formatBand } from "@/lib/review/criteria";
import { practiceHref, type StepIds } from "@/lib/steps";
import { taskOf } from "@/lib/tasks";
import type { Task1 } from "@/types/content";
import type { TextRange } from "@/types/essay";
import type { Correction, Review } from "@/types/review";
import button from "../Button/Button.module.css";
import { Button } from "../Button/Button";
import { Fold } from "../Fold/Fold";
import { EssayIssueActions, EssayIssues, useEssayIssues } from "../EssayIssues/EssayIssues";
import shared from "../EssayIssues/EssayIssues.module.css";
import { QuestionPanel } from "../QuestionPanel/QuestionPanel";
import { StepHeader } from "../StepHeader/StepHeader";
import { StepIntro } from "../StepIntro/StepIntro";
import { TabPanel, Tabs } from "../Tabs/Tabs";
import { useDraft } from "../useDraft";
import { useInlinePanel } from "../useInlinePanel";
import { ChartFold } from "../Visual/ChartPage";
import { ImproveLink, type Places } from "./parts";
import { PracticeTab } from "./PracticeTab";
import css from "./ResultScreen.module.css";
import { ScoreTab } from "./ScoreTab";
import { useReview } from "./useReview";

export function ResultScreen({ topic, ids, chart, sampleChart }: {
  topic: string; ids: StepIds;
  /** The Task 1 drawing, and the one which the example essay describes. */
  chart?: Task1; sampleChart?: Task1;
}) {
  const { draft } = useDraft(ids.questionId);
  const { review, feedback, retry } = useReview(ids.questionId);

  const check = practiceHref("check", ids.questionId);
  return <>
    <StepHeader topic={topic} current="check" ids={ids} />
    {review && feedback ? <ReviewDetails key={review.checkId ?? review.createdAt} review={review} feedback={feedback} retry={retry}
      essay={draft?.essay} chart={review.source === "sample" ? sampleChart : chart} /> :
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

const noCorrections: Correction[] = [];
const announcements: Record<FeedbackState, string> = {
  ready: "Your review is ready.",
  waiting: "Preparing your review…",
  failed: "We couldn’t load the feedback.",
  none: "We could not prepare the feedback for this essay.",
};

function ReviewDetails({ review, feedback, retry, essay, chart }: {
  review: Review; feedback: FeedbackState; retry: () => void; essay?: string; chart?: Task1;
}) {
  const task = taskOf(review.questionId);
  const info = taskCriteria[task];
  const { analysis } = review;
  const corrections = analysis?.corrections ?? noCorrections;
  const count = corrections.length;
  const [tab, setTab] = useState<"score" | "essay" | "practice">("score");
  const [highlight, setHighlight] = useState<TextRange | null>(null);
  const [chartOpen, setChartOpen] = useState(false);
  // The essay is far below the band, so nothing opens until the student asks.
  const controls = useEssayIssues(count, false);
  const { selected, panel, heading, close, closeStrip } = controls;
  const correction = selected === undefined ? undefined : corrections[selected - 1];
  // The notes about paragraphs take the same place as a correction: one of the two is open.
  const notes = useInlinePanel<number | "all">();
  const [note, setNote] = useState<number | null>(null);
  const issues = {
    ...controls,
    openIssue(number: number, trigger: HTMLElement, scroll?: boolean) {
      notes.setActive(null);
      controls.openIssue(number, trigger, scroll);
    },
  };
  const paragraphs = useMemo(() => splitEssay(review.essay, corrections.map(item => ({
    start: item.start, end: item.end, rule: item.criterion, message: item.why,
  })), highlight ? [highlight] : [], task), [review.essay, corrections, highlight, task]);
  // Said only after there was something to wait for.
  const first = useRef(feedback);
  const [announce, setAnnounce] = useState("");
  useEffect(() => {
    if (feedback !== "ready" || first.current !== "ready") setAnnounce(announcements[feedback]);
  }, [feedback]);

  const sample = review.source === "sample";
  const unchanged = essay === review.essay;
  const write = practiceHref("write", review.questionId);
  const check = practiceHref("check", review.questionId);
  const band = formatBand(review.band);
  const changed = !sample && essay !== undefined && !unchanged;
  const noteOf = (number: number) => analysis?.paragraphs.find(item => item.number === number);
  const labelOf = (number: number) => paragraphs[number - 1]?.label ?? "Paragraph " + number;
  const paragraphOf = (at: TextRange) => paragraphs.findIndex(item => at.start < item.end) + 1;

  function showQuote(at: TextRange) {
    controls.setActive(null);
    flushSync(() => {
      notes.setActive(null);
      setTab("essay");
      setHighlight({ ...at });
    });
    const fragment = document.querySelector<HTMLElement>("#essay-panel ." + shared.highlight);
    if (!fragment) return;
    fragment.scrollIntoView({ block: "center" });
    const number = paragraphOf(at);
    if (!noteOf(number)) return fragment.focus({ preventScroll: true });
    setNote(number);
    notes.setActive({ value: number, trigger: fragment });
  }

  const places: Places = { text: at => review.essay.slice(at.start, at.end), paragraph: at => labelOf(paragraphOf(at)), show: showQuote };

  function showChart() {
    flushSync(() => {
      setTab("essay");
      setChartOpen(true);
    });
    const row = document.querySelector<HTMLElement>("#essay-panel [data-chart] button");
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "start" });
  }

  function openNotes(trigger: HTMLElement) {
    controls.setActive(null);
    setNote(analysis!.paragraphs[0]!.number);
    notes.setActive({ value: "all", trigger });
  }

  function toggleNote(number: number) {
    const next = note === number ? null : number;
    setNote(next);
    if (next !== null) document.getElementById("essay-paragraph-" + (next - 1))?.scrollIntoView({ block: "start" });
  }

  const noted = typeof notes.selected === "number" ? noteOf(notes.selected) : undefined;
  const open = Boolean(correction) || notes.selected !== undefined;

  return <main className={shared.layout + " " + css.page} data-open={open}>
    <div className={shared.main + " " + css.main}>
      <div className={css.hero} data-short={tab !== "score"}>
        <div className={css.score}>
          <p className={css.big} aria-hidden="true" data-band>{band}</p>
          <div className={css.about}>
            <h1>{sample ? "Example result" : "Estimated band"}</h1>
            <span className="sr-only">{"Estimated band " + band}</span>
            {sample && <p>It is not about your essay.</p>}
            <p>Task {task}{!sample && " · AI estimate"}</p>
            <p>Not an official IELTS score</p>
            {changed && <p className={css.changed}>You changed your essay after this check.</p>}
          </div>
        </div>
        <p className={css.summary}>{analysis ? analysis.summary : "Your estimated band is based on four IELTS criteria."}</p>
      </div>
      <p role="status" className="sr-only">{announce}</p>

      <Tabs label="Result sections" sticky selected={tab} onChange={next => {
        closeStrip();
        if (matchMedia("(width < 1100px)").matches) notes.setActive(null);
        setTab(next);
      }} tabs={[
        { id: "score", label: "Score" },
        { id: "essay", label: "Essay", count: count || undefined, tone: "fix" },
        ...(analysis ? [{ id: "practice" as const, label: "Practice" }] : []),
      ]} />

      <TabPanel id="score" selected={tab}>
        <ScoreTab review={review} feedback={feedback} retry={retry} info={info} places={places}
          showChart={chart ? showChart : undefined} />
      </TabPanel>

      <TabPanel id="essay" selected={tab}>
        <section className={shared.split + " " + css.essay}>
          <div>
            {analysis && <div className={css.tools}>
              {count ? <button type="button" onClick={event => issues.openIssue(1, event.currentTarget, true)}>
                {count === 1 ? "1 correction" : count + " corrections"}
              </button> : <p>No mistakes to correct.</p>}
              {analysis.paragraphs.length > 0 && <button type="button" onClick={event => openNotes(event.currentTarget)}>
                Paragraph notes
              </button>}
            </div>}
            <h2>{sample ? "Example essay" : "Your essay"}</h2>
            <QuestionPanel prompt={review.question} fold />
            <div data-chart>
              <ChartFold chart={chart} always open={chartOpen} onToggle={() => setChartOpen(!chartOpen)} />
            </div>
            <EssayIssues essay={review.essay} paragraphs={paragraphs} controls={issues}
              highlight={highlight} issueLabel="Correction" />
          </div>
          {correction && selected !== undefined ? <aside className={shared.panel} ref={panel} aria-label="Correction details">
            <div className={shared.panelTop}>
              <h2 ref={heading} tabIndex={-1}>Correction {selected} of {count}</h2>
              <button type="button" onClick={close}>Close</button>
            </div>
            <p className={css.change}>
              <span className="sr-only">{sample ? "In the essay" : "You wrote"}: </span>
              <del>{places.text(correction)}</del>
              <span aria-hidden> → </span>
              <span className="sr-only">Better: </span>
              <strong>{correction.corrected}</strong>
            </p>
            <p>{correction.why}</p>
            {correction.serious && <p><span className={css.tag} data-tone="fix">Makes the meaning unclear</span></p>}
            <p className={css.type}>{correction.type}</p>
            {!sample && unchanged && <Link href={write + "?at=" + correction.start + "&to=" + correction.end}>Fix it in Write</Link>}
            <EssayIssueActions controls={issues} count={count} />
          </aside> : notes.selected !== undefined ? <aside className={shared.panel} ref={notes.panel} aria-label="Paragraph notes">
            <div className={shared.panelTop}>
              <h2 ref={notes.heading} tabIndex={-1}>{noted ? labelOf(noted.number) : "Paragraph notes"}</h2>
              <button type="button" onClick={notes.close}>Close</button>
            </div>
            {noted ? <div className={css.more}>
              <p>{noted.comment}</p>
              {noted.todo && <p><strong>{noted.todo}</strong></p>}
            </div> : analysis?.paragraphs.map(item => <Fold key={item.number} id={"note-" + item.number}
              title={labelOf(item.number)} open={note === item.number} onToggle={() => toggleNote(item.number)}>
              <div className={css.more}>
                <p>{item.comment}</p>
                {item.todo && <p><strong>{item.todo}</strong></p>}
              </div>
            </Fold>)}
          </aside> : count > 0 && <aside className={shared.panel + " " + css.hint}>
            <h2>Corrections</h2>
            <p>Select an orange phrase to see the rule.</p>
            <Button primary className={css.action} onClick={event => issues.openIssue(1, event.currentTarget, true)}>First correction</Button>
          </aside>}
        </section>
      </TabPanel>

      {analysis && <TabPanel id="practice" selected={tab}>
        <PracticeTab analysis={analysis} places={places} write={write} />
      </TabPanel>}

      <div className={css.links}>
        <ImproveLink href={write} />
        <Link href={check}>Back to Check</Link>
      </div>
    </div>
  </main>;
}
