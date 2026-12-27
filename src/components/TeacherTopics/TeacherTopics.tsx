"use client";

import { unstable_rethrow, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { signOutAction } from "@/app/teacher/actions";
import { setHiddenAction } from "@/app/teacher/topics/actions";
import { kindNames } from "@/lib/taskText";
import type { Task1Kind } from "@/types/content";
import { Band } from "../Band/Band";
import { Button } from "../Button/Button";
import button from "../Button/Button.module.css";
import { Fold } from "../Fold/Fold";
import { TabPanel, Tabs } from "../Tabs/Tabs";
import css from "./TeacherTopics.module.css";

type Topic = { id: string; name: string; category: string; questions: number; hidden: boolean };
type Article = { id: string; title: string; hidden: boolean };
type Task = { id: string; name: string; kind: Task1Kind; hidden: boolean };
type Hidden = { kind: "topic" | "article" | "task"; id: string; name: string };

// Plain links: they load whole pages, so an open form is never kept from an earlier visit.

export function TeacherTopics({ topics, articles, tasks, first }: {
  topics: Topic[]; articles: Article[]; tasks: Task[]; first: "task2" | "task1";
}) {
  const [tab, setTab] = useState(first);
  const [open, setOpen] = useState<"articles" | "hidden" | "hidden-tasks">();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();
  const busy = useRef(false);
  const toggle = (id: NonNullable<typeof open>) => setOpen(open === id ? undefined : id);

  const categories = new Map<string, Topic[]>();
  for (const topic of topics.filter(item => !item.hidden)) {
    const list = categories.get(topic.category);
    if (list) list.push(topic);
    else categories.set(topic.category, [topic]);
  }
  const shown = articles.filter(article => !article.hidden);
  const hidden: Hidden[] = [
    ...topics.filter(item => item.hidden).map(({ id, name }) => ({ kind: "topic" as const, id, name })),
    ...articles.filter(item => item.hidden).map(({ id, title }) => ({ kind: "article" as const, id, name: title })),
  ];

  const hiddenTasks: Hidden[] = tasks.filter(item => item.hidden).map(({ id, name }) => ({ kind: "task", id, name }));

  /** The address keeps the tab, for a reload and for the way back. */
  function choose(next: typeof tab) {
    setTab(next);
    window.history.replaceState(null, "", location.pathname + (next === "task1" ? "?task=1" : ""));
  }

  const hiddenFold = (id: "hidden" | "hidden-tasks", list: Hidden[]) => list.length > 0 &&
    <Fold id={id} title="Hidden" note={<span className={css.count}>{list.length}</span>}
      open={open === id} onToggle={() => toggle(id)}>
      <ul>{list.map(item => <li key={item.kind + item.id} className={css.restore}>
        <a href={`/teacher/${item.kind}s/${item.id}`}>
          <span>{item.name}</span><span className={css.count}>{item.kind}</span>
        </a>
        <Button onClick={() => void restore(item)} aria-label={"Restore " + item.name}>Restore</Button>
      </li>)}</ul>
    </Fold>;

  async function restore({ kind, id, name }: Hidden) {
    if (busy.current) return;
    busy.current = true;
    setError("");
    setNotice("");
    try {
      const result = await setHiddenAction(kind, id, false);
      if (result.ok) {
        setNotice(`${name} is back. Students can see it.`);
        router.refresh();
      } else setError(result.error);
    } catch (failure) {
      unstable_rethrow(failure);
      setError("Something went wrong. Try again.");
    } finally {
      busy.current = false;
    }
  }

  return <>
    <Band title="Topics" current="topics">
      <form action={signOutAction}><button type="submit" className={css.quiet}>Sign out</button></form>
    </Band>
    <main className={css.page}>
      <div className={css.column}>
        <Tabs label="IELTS Writing task" selected={tab} onChange={choose}
          tabs={[{ id: "task2", label: "Task 2" }, { id: "task1", label: "Task 1" }]} />
        <p role="status" className={css.notice}>{notice}</p>
        {error && <p role="alert" className={css.error}>{error}</p>}

        <TabPanel id="task2" selected={tab}>
          <a className={[button.button, button.primary, css.add].join(" ")} href="/teacher/topics/new">Add topic</a>
          <div className={css.list}>
            {[...categories].map(([category, list]) => <section key={category} className={css.category}>
              <h2>{category}</h2>
              <ul>{list.map(topic => <li key={topic.id}>
                <a href={"/teacher/topics/" + topic.id}>
                  <span>{topic.name}</span>
                  <span className={css.count}>{topic.questions} {topic.questions === 1 ? "question" : "questions"}</span>
                </a>
              </li>)}</ul>
            </section>)}
          </div>

          <div className={css.more}>
            <Fold id="articles" title="Articles" note={<span className={css.count}>{shown.length}</span>}
              open={open === "articles"} onToggle={() => toggle("articles")}>
              <a className={[button.button, css.add].join(" ")} href="/teacher/articles/new">Add article</a>
              <ul>{shown.map(article => <li key={article.id}>
                <a href={"/teacher/articles/" + article.id}><span>{article.title}</span></a>
              </li>)}</ul>
            </Fold>
            {hiddenFold("hidden", hidden)}
          </div>
        </TabPanel>

        <TabPanel id="task1" selected={tab}>
          <a className={[button.button, button.primary, css.add].join(" ")} href="/teacher/tasks/new">Add task</a>
          <ul className={css.list}>{tasks.filter(task => !task.hidden).map(task => <li key={task.id}>
            <a href={"/teacher/tasks/" + task.id}>
              <span>{task.name}</span>
              <span className={css.count}>{kindNames[task.kind]}</span>
            </a>
          </li>)}</ul>
          <div className={css.more}>{hiddenFold("hidden-tasks", hiddenTasks)}</div>
        </TabPanel>
      </div>
    </main>
  </>;
}
