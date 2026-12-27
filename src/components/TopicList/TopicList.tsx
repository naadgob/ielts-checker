"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createBrowserDraftStore } from "@/lib/storage";
import { getOpenCategory, getResume, getResumeHref, type ResumeTopic } from "@/lib/storage/resume";
import { stepHref, stepsOf } from "@/lib/steps";
import { taskOf } from "@/lib/tasks";
import { kindNames } from "@/lib/taskText";
import type { Task1Kind } from "@/types/content";
import type { Draft } from "@/types/draft";
import { Fold } from "../Fold/Fold";
import plaque from "../Plaque.module.css";
import { SignOut } from "../SignOut/SignOut";
import { TabPanel, Tabs } from "../Tabs/Tabs";
import { ThemeSwitch } from "../ThemeSwitch/ThemeSwitch";
import css from "./TopicList.module.css";

type CoverTopic = ResumeTopic & { id: string; category: string };

const count = (number: number, noun: string) => `${number} ${noun}${number === 1 ? "" : "s"}`;

function Resume({ resume }: { resume: NonNullable<ReturnType<typeof getResume>> }) {
  const task = taskOf(resume.questionId);
  const steps = stepsOf(task);
  const index = steps.findIndex(([step]) => step === resume.step);
  return <Link className={plaque.plaque + " " + css.resume} href={getResumeHref(resume)}>
    <span>
      <span className={plaque.caption}>Continue your essay</span>
      {/* A Task 1 name has a colon of its own. */}
      <span className={css.where}>{resume.topicName}{task === 1 ? "," : ":"} {index + 1} {steps[index]?.[1]}</span>
    </span>
    {resume.words > 0 && <span className={css.words}>{count(resume.words, "word")}</span>}
    <svg aria-hidden width="16" height="16" viewBox="0 0 16 16"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
  </Link>;
}

function TopicRow({ topic, total, drafts }: { topic: ResumeTopic & { id: string }; total: string; drafts: Draft[] }) {
  const resume = getResume(drafts, [topic]);
  const href = resume ? getResumeHref(resume)
    : stepHref("read", { topicId: topic.id, questionId: topic.questions[0]!.id });
  return <li>
    <Link href={href} data-started={!!resume}>
      <span className={css.name}>{topic.name}</span>
      {resume ? <span className={css.progress}>{resume.words ? count(resume.words, "word") : "Started"}</span>
        : <span className={css.total}>{total}</span>}
    </Link>
  </li>;
}

const tabs = {
  task2: { task: 2, heading: "Choose a topic", start: "New here? Choose a topic below and start with Read." },
  task1: { task: 1, heading: "Choose a task", start: "New here? Choose a task below and start with Phrases." },
} as const;
type TabId = keyof typeof tabs;

type Props = {
  topics: CoverTopic[];
  tasks: { id: string; name: string; kind: Task1Kind }[];
  student: { id: string; name: string };
};

export function TopicList({ topics, tasks, student }: Props) {
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  // Undefined until the student presses a category.
  const [picked, setPicked] = useState<string | null>();
  const [pickedTab, setTab] = useState<TabId>();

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

  // Task 1 has no topics: each task goes to the list as a topic of one question.
  const entries = tasks.map(({ id, name, kind }) => ({ id, name, kind, questions: [{ id }] }));
  const resume = drafts && getResume(drafts, [...topics, ...entries.map(entry => ({ ...entry, name: "Task 1: " + entry.name }))]);
  const tab: TabId = pickedTab ?? (resume && taskOf(resume.questionId) === 1 ? "task1" : "task2");
  const { task, start } = tabs[tab];
  const open = picked === undefined ? getOpenCategory(drafts, topics) : picked;

  return <main>
    <div className={css.cover}>
      <div className={css.inner}>
        <div className={css.head}>
          <h1>Idea to essay</h1>
          <p>IELTS Writing, one step at a time</p>
          {drafts && !resume && <div className={css.path}>
            <ol className={css.steps}>
              {stepsOf(task).map(([step, label], index) => <li key={step}><span>{index + 1}</span> <strong>{label}</strong></li>)}
            </ol>
            <p>{start}</p>
          </div>}
        </div>
        {resume && <Resume resume={resume} />}
      </div>
    </div>
    <div className={css.topics}>
      <div className={css.column}>
        <div className={css.tabs}>
          <Tabs label="IELTS Writing task" selected={tab} onChange={setTab}
            tabs={[{ id: "task2", label: "Task 2" }, { id: "task1", label: "Task 1" }]} />
        </div>
        <TabPanel id="task2" selected={tab}>
          <h2>{tabs.task2.heading}</h2>
          <div className={css.categories}>
            {[...categories].map(([category, entries], index) => <Fold key={category} id={`category-${index}`} title={category}
              note={<span className={css.total}>{count(entries.length, "topic")}</span>} wideOpen
              open={open === category} onToggle={() => setPicked(open === category ? null : category)}>
              <ul>{entries.map(topic => <TopicRow key={topic.id} topic={topic} total={count(topic.questions.length, "question")} drafts={drafts ?? []} />)}</ul>
            </Fold>)}
          </div>
        </TabPanel>
        <TabPanel id="task1" selected={tab}>
          <h2>{tabs.task1.heading}</h2>
          <ul className={css.tasks}>{entries.map(entry =>
            <TopicRow key={entry.id} topic={entry} total={kindNames[entry.kind]} drafts={drafts ?? []} />)}</ul>
        </TabPanel>
        <div className={css.foot}>
          <SignOut id={student.id} name={student.name} />
          <ThemeSwitch />
        </div>
      </div>
    </div>
  </main>;
}
