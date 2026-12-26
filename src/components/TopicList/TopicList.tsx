"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createBrowserDraftStore } from "@/lib/storage";
import { getResume, getResumeHref, type ResumeTopic } from "@/lib/storage/resume";
import { stepHref, steps } from "@/lib/steps";
import type { Draft } from "@/types/draft";
import plaque from "../Plaque.module.css";
import css from "./TopicList.module.css";

type CoverTopic = ResumeTopic & { id: string; category: string };

const count = (number: number, noun: string) => `${number} ${noun}${number === 1 ? "" : "s"}`;

function Resume({ drafts, topics }: { drafts: Draft[]; topics: CoverTopic[] }) {
  const resume = getResume(drafts, topics);
  if (!resume) return <p>New here? Choose a topic below and start with Read.</p>;
  const index = steps.findIndex(([step]) => step === resume.step);
  return <Link className={plaque.plaque} href={getResumeHref(resume)}>
    <span>
      <span className={plaque.caption}>Continue your essay</span>
      <span className={css.where}>{resume.topicName}: {index + 1} {steps[index]?.[1]}</span>
    </span>
    {resume.words > 0 && <span className={css.words}>{resume.words} / 250 words</span>}
  </Link>;
}

function TopicRow({ topic, drafts }: { topic: CoverTopic; drafts: Draft[] }) {
  const resume = getResume(drafts, [topic]);
  const href = resume ? getResumeHref(resume)
    : stepHref("read", { topicId: topic.id, questionId: topic.questions[0]!.id });
  return <li>
    <Link href={href}>
      <span className={css.name}>{topic.name}</span>
      {resume ? <span className={css.progress}>{resume.words ? count(resume.words, "word") : "Started"}</span>
        : <span className={css.total}>{count(topic.questions.length, "question")}</span>}
    </Link>
  </li>;
}

export function TopicList({ topics }: { topics: CoverTopic[] }) {
  const [drafts, setDrafts] = useState<Draft[] | null>(null);

  useEffect(() => {
    function refresh() {
      setDrafts(createBrowserDraftStore().list());
    }
    refresh();
    window.addEventListener("pageshow", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const categories = new Map<string, CoverTopic[]>();
  for (const topic of topics) {
    const entries = categories.get(topic.category);
    if (entries) entries.push(topic);
    else categories.set(topic.category, [topic]);
  }

  return <main>
    <div className={css.cover}>
      <div className={css.inner}>
        <h1>Idea to essay</h1>
        <p>IELTS Writing Task 2, one step at a time</p>
        <ol className={css.steps}>
          {steps.map(([step, label], index) => <li key={step}><span>{index + 1}</span> <strong>{label}</strong></li>)}
        </ol>
        <div className={css.resume}>{drafts && <Resume drafts={drafts} topics={topics} />}</div>
      </div>
    </div>
    <div className={css.topics}>
      <div className={css.column}>
        <h2>Choose a topic</h2>
        {[...categories].map(([category, entries], index) => <section key={category} aria-labelledby={`category-${index}`}>
          <div className={css.category}>
            <h3 id={`category-${index}`}>{category}</h3>
            <p>{count(entries.length, "topic")}</p>
          </div>
          <ul>{entries.map(topic => <TopicRow key={topic.id} topic={topic} drafts={drafts ?? []} />)}</ul>
        </section>)}
      </div>
    </div>
  </main>;
}
