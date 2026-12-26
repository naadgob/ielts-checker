"use client";

import { unstable_rethrow, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { signOutAction } from "@/app/teacher/actions";
import { setHiddenAction } from "@/app/teacher/topics/actions";
import { Band } from "../Band/Band";
import { Button } from "../Button/Button";
import button from "../Button/Button.module.css";
import { Fold } from "../Fold/Fold";
import css from "./TeacherTopics.module.css";

type Topic = { id: string; name: string; category: string; questions: number; hidden: boolean };
type Article = { id: string; title: string; hidden: boolean };
type Hidden = { kind: "topic" | "article"; id: string; name: string };

// Plain links: they load whole pages, so an open form is never kept from an earlier visit.

export function TeacherTopics({ topics, articles }: { topics: Topic[]; articles: Article[] }) {
  const [open, setOpen] = useState<"articles" | "hidden">();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();
  const busy = useRef(false);
  const toggle = (id: "articles" | "hidden") => setOpen(open === id ? undefined : id);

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
        <a className={[button.button, button.primary, css.add].join(" ")} href="/teacher/topics/new">Add topic</a>
        <p role="status" className={css.notice}>{notice}</p>
        {error && <p role="alert" className={css.error}>{error}</p>}
        <p>Task 1 charts cannot be edited here yet.</p>

        {[...categories].map(([category, list]) => <section key={category} className={css.category}>
          <h2>{category}</h2>
          <ul>{list.map(topic => <li key={topic.id}>
            <a href={"/teacher/topics/" + topic.id}>
              <span>{topic.name}</span>
              <span className={css.count}>{topic.questions} {topic.questions === 1 ? "question" : "questions"}</span>
            </a>
          </li>)}</ul>
        </section>)}

        <div className={css.more}>
          <Fold id="articles" title="Articles" note={<span className={css.count}>{shown.length}</span>}
            open={open === "articles"} onToggle={() => toggle("articles")}>
            <a className={[button.button, css.add].join(" ")} href="/teacher/articles/new">Add article</a>
            <ul>{shown.map(article => <li key={article.id}>
              <a href={"/teacher/articles/" + article.id}><span>{article.title}</span></a>
            </li>)}</ul>
          </Fold>
          {hidden.length > 0 && <Fold id="hidden" title="Hidden" note={<span className={css.count}>{hidden.length}</span>}
            open={open === "hidden"} onToggle={() => toggle("hidden")}>
            <ul>{hidden.map(item => <li key={item.kind + item.id} className={css.restore}>
              <a href={`/teacher/${item.kind}s/${item.id}`}>
                <span>{item.name}</span><span className={css.count}>{item.kind}</span>
              </a>
              <Button onClick={() => void restore(item)} aria-label={"Restore " + item.name}>Restore</Button>
            </li>)}</ul>
          </Fold>}
        </div>
      </div>
    </main>
  </>;
}
