"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { formatBand } from "@/lib/review/criteria";
import type { Profile, ProfileWork, WorkStatus } from "@/server/student-profile";
import { Fold } from "../Fold/Fold";
import { Tabs, TabPanel } from "../Tabs/Tabs";
import { When } from "../When/When";
import { criterionLabels, essayHref, statusLabels, WorkList, workCounts } from "./WorkList";
import css from "./StudentProfile.module.css";

export function EssayTabs({ id, works }: { id: string; works: ProfileWork[] }) {
  const [selected, select] = useState<"all" | WorkStatus>("all");
  const counts = workCounts(works);
  const tabs = [
    { id: "all" as const, label: "All", count: works.length },
    ...(["finished", "short", "unwritten"] as const).map(id => ({ id, label: statusLabels[id], count: counts[id] })),
  ];
  return <>
    <Tabs label="Essays" tabs={tabs} selected={selected} onChange={select} />
    {tabs.map(({ id: tab }) => <TabPanel key={tab} id={tab} selected={selected}>
      {selected === tab && <WorkList id={id} works={tab === "all" ? works : works.filter(work => work.status === tab)} />}
    </TabPanel>)}
  </>;
}

export function ScoreCriteria({ id, scores, titles }: {
  id: string; scores: NonNullable<Profile["scores"]>; titles: Profile["titles"];
}) {
  const weakest = scores.criteria.reduce((a, b) => b.band < a.band ? b : a).id;
  const [open, setOpen] = useState<string | null>(weakest);
  return <section>
    <h2>By criterion</h2>
    {scores.criteria.map(({ id: key, band }) => {
      const advice = scores.checks.filter(({ review }) => review.criteria[key].improve);
      return <Fold key={key} id={"criterion-" + key} title={criterionLabels[key]}
        note={<span className={css.count}>{formatBand(band)}</span>} open={open === key}
        onToggle={() => setOpen(open === key ? null : key)}>
        <p className={css.note}>{advice.length ? "What AI advised to improve" : "No advice from AI here."}</p>
        {advice.map(({ review }) => <div className={css.example} key={review.questionId}>
          <p>{review.criteria[key].improve?.text}</p>
          <Link className={css.smallLink} href={essayHref(id, review.questionId)} prefetch={false}>
            {titles[review.questionId]}, <When iso={review.createdAt} day /> · band {review.criteria[key].band}
          </Link>
        </div>)}
      </Fold>;
    })}
  </section>;
}

function More({ count, children }: { count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <>
    {open && children}
    <button className={css.link} type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
      {open ? "Show less" : "Show " + count + " more"}
    </button>
  </>;
}

export function MistakeRules({ id, rules }: { id: string; rules: Profile["mistakes"]["rules"] }) {
  const [open, setOpen] = useState<string | null>(rules[0]?.id ?? null);
  return <section aria-label="Mistake rules">
    {rules.map(({ id: rule, title, examples }, index) => {
      const render = ({ work, before, mark, after, message }: typeof examples[number], i: number) =>
        <div className={css.example} key={i}>
          {message !== examples[0]?.message && <p className={css.sub}>{message}</p>}
          <p className={css.quote}>{before}<mark>{mark}</mark>{after}</p>
          <Link className={css.smallLink} href={essayHref(id, work.questionId)} prefetch={false}>
            {work.title}, <When iso={work.date} day />
          </Link>
        </div>;
      return <Fold key={rule} id={"rule-" + index} title={title}
        note={<span className={css.count}>{examples.length}</span>} open={open === rule}
        onToggle={() => setOpen(open === rule ? null : rule)}>
        <p className={css.sub}>{examples[0]?.message}</p>
        {examples.slice(0, 2).map(render)}
        {examples.length > 2 && <More count={examples.length - 2}>{examples.slice(2).map(render)}</More>}
      </Fold>;
    })}
  </section>;
}
