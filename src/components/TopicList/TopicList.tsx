"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createBrowserDraftStore } from "@/lib/storage";
import { getResume, type ResumeTopic } from "@/lib/storage/resume";
import { stepHref } from "@/lib/steps";
import css from "./TopicList.module.css";

type CoverTopic = ResumeTopic & { id: string; category: string };

export function TopicList({ topics }: { topics: CoverTopic[] }) {
  const [resume, setResume] = useState<ReturnType<typeof getResume>>(null);

  useEffect(() => {
    function refresh() {
      setResume(getResume(createBrowserDraftStore().list(), topics));
    }
    refresh();
    window.addEventListener("pageshow", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [topics]);

  const categories = new Map<string, CoverTopic[]>();
  for (const topic of topics) {
    const entries = categories.get(topic.category);
    if (entries) entries.push(topic);
    else categories.set(topic.category, [topic]);
  }

  return <main className={css.cover}>
    <div className={css.inner}>
      <h1>Idea to essay</h1>
      <p>Choose a topic. Read, collect good phrases, plan one focused idea at a time, then write.</p>
      <div className={css.resume}>
        {resume && <Link href={`/practice/${resume.questionId}/write`}>
          Continue: {resume.topicName}{resume.words > 0 && `, ${resume.words} ${resume.words === 1 ? "word" : "words"}`}
        </Link>}
      </div>
      {[...categories].map(([category, entries], index) => <section key={category} aria-labelledby={`category-${index}`}>
        <h2 id={`category-${index}`}>{category}</h2>
        <ul>{entries.map(topic => {
          const ids = { topicId: topic.id, questionId: topic.questions[0]!.id };
          return <li key={topic.id}>
            <Link href={stepHref("read", ids) ?? stepHref("write", ids)!}>{topic.name}</Link>
          </li>;
        })}</ul>
      </section>)}
    </div>
  </main>;
}
