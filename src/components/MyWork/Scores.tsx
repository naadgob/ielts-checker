"use client";

import Link from "next/link";
import { useState } from "react";
import { formatBand } from "@/lib/review/criteria";
import { resultHref } from "@/lib/steps";
import type { MyWorkData } from "@/server/student-profile";
import { Fold } from "../Fold/Fold";
import { CriterionAdvice } from "../StudentProfile/Details";
import { criterionLabels, essayCount } from "../StudentProfile/WorkList";
import { When } from "../When/When";
import { orderedCriteria } from "./view";
import css from "./MyWork.module.css";

export function Scores({ scores, titles, linked }: {
  scores: NonNullable<MyWorkData["scores"]>; titles: MyWorkData["titles"]; linked: Set<string>;
}) {
  const criteria = orderedCriteria(scores.criteria);
  const [open, setOpen] = useState<string | null>(criteria[0]!.id);
  const href = (questionId: string) =>
    linked.has(questionId) ? resultHref(questionId) : undefined;

  return <>
    <p className={css.note}>{scores.byTask.map(({ task, band, count }) =>
      "Task " + task + ": " + formatBand(band) + ", " + essayCount(count)).join(" · ")}</p>
    <section className={css.group}>
      <h2>Four IELTS criteria</h2>
      {criteria.map(({ id, band, lowest }) => <Fold key={id} id={"criterion-" + id} title={criterionLabels[id]}
        sub={lowest ? "Lowest score" : undefined} note={<span className={css.band}>{formatBand(band)}</span>}
        open={open === id} onToggle={() => setOpen(open === id ? null : id)}>
        <CriterionAdvice criterion={id} checks={scores.checks} titles={titles} href={href} />
      </Fold>)}
    </section>
    <section className={css.group}>
      <h2>From first to latest</h2>
      <ul className={css.checks}>{[...scores.checks].reverse().map(({ review, changed }) => {
        const to = href(review.questionId);
        const row = <>
          <span>
            {titles[review.questionId]} <span className={css.date}><When iso={review.createdAt} day /></span>
            {changed && <span className={css.note}>The essay changed after this check.</span>}
          </span>
          <span className={css.band}>{formatBand(review.band)}</span>
        </>;
        return <li key={review.questionId}>
          {to ? <Link className={css.check} href={to} prefetch={false}>{row}</Link> : <div className={css.check}>{row}</div>}
        </li>;
      })}</ul>
    </section>
  </>;
}
