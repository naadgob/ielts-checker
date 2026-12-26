"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createBrowserDraftStore } from "@/lib/storage";
import { getOpenCategory, getResume, getResumeHref, type ResumeTopic } from "@/lib/storage/resume";
import { stepHref, steps } from "@/lib/steps";
import type { Draft } from "@/types/draft";
import { Fold } from "../Fold/Fold";
import plaque from "../Plaque.module.css";
import { SignOut } from "../SignOut/SignOut";
import css from "./TopicList.module.css";

type CoverTopic = ResumeTopic & { id: string; category: string };

const count = (number: number, noun: string) => `${number} ${noun}${number === 1 ? "" : "s"}`;

function Resume({ resume }: { resume: NonNullable<ReturnType<typeof getResume>> }) {
  const index = steps.findIndex(([step]) => step === resume.step);
  return <Link className={plaque.plaque + " " + css.resume} href={getResumeHref(resume)}>
    <span>
      <span className={plaque.caption}>Continue your essay</span>
      <span className={css.where}>{resume.topicName}: {index + 1} {steps[index]?.[1]}</span>
    </span>
    {resume.words > 0 && <span className={css.words}>{count(resume.words, "word")}</span>}
    <svg aria-hidden width="16" height="16" viewBox="0 0 16 16"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
  </Link>;
}

function TopicRow({ topic, drafts }: { topic: CoverTopic; drafts: Draft[] }) {
  const resume = getResume(drafts, [topic]);
  const href = resume ? getResumeHref(resume)
    : stepHref("read", { topicId: topic.id, questionId: topic.questions[0]!.id });
  return <li>
    <Link href={href} data-started={!!resume}>
      <span className={css.name}>{topic.name}</span>
      {resume ? <span className={css.progress}>{resume.words ? count(resume.words, "word") : "Started"}</span>
        : <span className={css.total}>{count(topic.questions.length, "question")}</span>}
    </Link>
  </li>;
}

export function TopicList({ topics, student }: { topics: CoverTopic[]; student: { id: string; name: string } }) {
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  // Undefined until the student presses a category.
  const [picked, setPicked] = useState<string | null>();

  useEffect(() => {
    function refresh() {
      setDrafts(createBrowserDraftStore().list());
    }
    refresh();
    window.addEventListener("pageshow", refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("ielts:sync", refresh);
    return () => {
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("ielts:sync", refresh);
    };
  }, []);

  const categories = new Map<string, CoverTopic[]>();
  for (const topic of topics) {
    const entries = categories.get(topic.category);
    if (entries) entries.push(topic);
    else categories.set(topic.category, [topic]);
  }

  const resume = drafts && getResume(drafts, topics);
  const open = picked === undefined ? getOpenCategory(drafts, topics) : picked;

  return <main>
    <div className={css.cover}>
      <div className={css.inner}>
        <div className={css.head}>
          <h1>Idea to essay</h1>
          <p>IELTS Writing Task 2, one step at a time</p>
          {drafts && !resume && <div className={css.path}>
            <ol className={css.steps}>
              {steps.map(([step, label], index) => <li key={step}><span>{index + 1}</span> <strong>{label}</strong></li>)}
            </ol>
            <p>New here? Choose a topic below and start with Read.</p>
          </div>}
        </div>
        {resume && <Resume resume={resume} />}
      </div>
    </div>
    <div className={css.topics}>
      <div className={css.column}>
        <h2>Choose a topic</h2>
        <div className={css.categories}>
          {[...categories].map(([category, entries], index) => <Fold key={category} id={`category-${index}`} title={category}
            note={<span className={css.total}>{count(entries.length, "topic")}</span>} wideOpen
            open={open === category} onToggle={() => setPicked(open === category ? null : category)}>
            <ul>{entries.map(topic => <TopicRow key={topic.id} topic={topic} drafts={drafts ?? []} />)}</ul>
          </Fold>)}
        </div>
        <SignOut id={student.id} name={student.name} />
      </div>
    </div>
  </main>;
}
