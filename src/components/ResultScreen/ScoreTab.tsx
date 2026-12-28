"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import type { FeedbackState } from "@/lib/review/analysis-wait";
import type { taskCriteria } from "@/lib/review/criteria";
import { criterionIds, type CriterionId, type Review } from "@/types/review";
import { Button } from "../Button/Button";
import { Fold } from "../Fold/Fold";
import { QuoteLink, type Places } from "./parts";
import css from "./ResultScreen.module.css";

const answered = { fully: "fully", partly: "partly", no: "no" };

export function ScoreTab({ review, feedback, retry, info, places, showChart }: {
  review: Review; feedback: FeedbackState; retry: () => void;
  info: (typeof taskCriteria)[1];
  places: Places;
  /** Only with a Task 1 drawing. */
  showChart?: () => void;
}) {
  const { analysis } = review;
  const [criterion, setCriterion] = useState<CriterionId | null>(null);
  const [priority, setPriority] = useState<number | null>(0);
  const [asked, setAsked] = useState(false);

  function openCriterion(id: CriterionId) {
    flushSync(() => setCriterion(id));
    const row = document.querySelector<HTMLElement>('[aria-controls="criterion-' + id + '"]');
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "start" });
  }

  const band = (id: CriterionId) => <span className={css.mark}>
    <span aria-hidden="true">{review.bands[id]}</span><span className="sr-only">Band {review.bands[id]}</span>
  </span>;

  return <div className={css.scores}>
    <section className={css.bands}>
      <h2>Band scores</h2>
      {criterionIds.map(id => {
        if (!analysis) return <h3 key={id} className={css.bandRow}><span>{info[id].name}</span> {band(id)}</h3>;
        const { why, strengths, weaknesses, next } = analysis.criteria[id];
        return <Fold key={id} id={"criterion-" + id} title={info[id].name} note={band(id)} open={criterion === id}
          onToggle={() => setCriterion(criterion === id ? null : id)}>
          <div className={css.more}>
            <p>{why}</p>
            {strengths.length > 0 && <>
              <h4><span className={css.tag}>What works</span></h4>
              {strengths.map((note, index) => <div key={index}>
                <p>{note.text}</p>
                {note.at && <QuoteLink at={note.at} places={places} />}
              </div>)}
            </>}
            {weaknesses.length > 0 && <>
              <h4><span className={css.tag} data-tone="fix">What holds you back</span></h4>
              {weaknesses.map((note, index) => <div key={index}>
                <p>{note.text}</p>
                {note.at && <QuoteLink at={note.at} places={places} />}
                {note.fix && <p><strong className={css.try}>Try this</strong>{note.fix}</p>}
              </div>)}
            </>}
            <h4>For the next band</h4>
            <p>{next}</p>
          </div>
        </Fold>;
      })}
    </section>

    <section className={css.priorities}>
      {analysis ? <>
        <h2>What to improve first</h2>
        {analysis.priorities.map((item, index) => <Fold key={index} id={"priority-" + index}
          title={<><span className={css.index} data-open={priority === index}>{index + 1}</span>{item.title}</>}
          open={priority === index} onToggle={() => setPriority(priority === index ? null : index)}>
          <div className={css.more + " " + css.indented}>
            <p>{item.what}</p>
            <p><strong className={css.try}>Try this</strong>{item.how}</p>
            <Button primary className={css.action} onClick={() => openCriterion(item.criterion)}>See {info[item.criterion].name}</Button>
          </div>
        </Fold>)}
      </> : <>
        {/* Takes the focus when the button under it goes. */}
        <h2 id="feedback-state" tabIndex={-1}>{feedback === "waiting" ? "Preparing your review…" : "Your scores are ready"}</h2>
        {feedback === "waiting" && <p>You can read your scores while you wait.</p>}
        {feedback === "failed" && <>
          <p>We couldn’t load the feedback. Your scores will stay the same.</p>
          <Button primary className={css.action} onClick={() => {
            flushSync(retry);
            document.getElementById("feedback-state")?.focus({ preventScroll: true });
          }}>Retry feedback</Button>
        </>}
        {feedback === "none" && <p>We could not prepare the feedback for this essay.</p>}
      </>}
    </section>

    {analysis && analysis.question.length > 0 && <section className={css.asked}>
      <h2>The question</h2>
      <Fold id="answered" title="Did you answer every part?" open={asked} onToggle={() => setAsked(!asked)}>
        <div className={css.more}>
          <p className={css.soft}>{review.question}</p>
          {analysis.question.map((item, index) => <div key={index}>
            <h4>{item.part} <span className={css.tag} data-tone={item.answered === "fully" ? undefined : "fix"}>{answered[item.answered]}</span></h4>
            <p>{item.comment}</p>
          </div>)}
          {showChart && <Button className={css.action} onClick={showChart}>See the chart</Button>}
        </div>
      </Fold>
    </section>}
  </div>;
}
