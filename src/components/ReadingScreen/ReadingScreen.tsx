"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { glossaryEntries, phraseKey, readingHref, splitText, type Entry, type Reading } from "@/lib/content/reading";
import { createBrowserDraftStore } from "@/lib/storage";
import { getResume } from "@/lib/storage/resume";
import type { Topic } from "@/types/content";
import { practiceHref } from "@/lib/steps";
import button from "../Button/Button.module.css";
import { StepBar } from "../StepBar/StepBar";
import { StepHeader } from "../StepHeader/StepHeader";
import { TabPanel, Tabs } from "../Tabs/Tabs";
import { useInlinePanel } from "../useInlinePanel";
import { useSavedPhrases } from "../useSavedPhrases";
import { ReadingExtras, readingTabs, SavePhrase, type ReadingTab } from "./ReadingExtras";
import css from "./ReadingScreen.module.css";

type Props = {
  topic: Topic;
  reading: Reading;
  readings: Pick<Reading, "id" | "title">[];
  book: [string, string][];
};

type Active = { entry: Entry; piece: string };

export function ReadingScreen({ topic, reading, readings, book }: Props) {
  const { phrases, saved, toggle, error } = useSavedPhrases(topic.id);
  const [questionId, setQuestionId] = useState(topic.questions[0]!.id);
  const { active: selection, setActive, panel, heading, close } = useInlinePanel<Active>();
  const active = selection?.value;
  const [listed, setListed] = useState(false);
  const [tab, setTab] = useState<ReadingTab>("text");
  const textPlace = useRef(0);
  const phraseBook = useMemo(() => new Map(book), [book]);
  const article = reading.kind === "article" ? reading.article : undefined;
  const essay = reading.kind === "essay" ? reading.essay : undefined;
  const entries = useMemo(() => article ? glossaryEntries(article) : (essay ?? topic).collocations, [article, essay, topic]);
  const sections = useMemo(() => article?.sections ?? [{ heading: "", text: (essay ?? topic).text }], [article, essay, topic]);
  const pieces = useMemo(() => sections.map(section => splitText(section.text, entries, !!article)), [sections, entries, article]);

  useEffect(() => {
    function refresh() {
      setQuestionId(getResume(createBrowserDraftStore().list(), [topic])?.questionId ?? topic.questions[0]!.id);
    }
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [topic]);

  function open(entry: Entry, trigger: HTMLSpanElement, piece: string) {
    if (active?.piece === piece) close();
    else setActive({ value: { entry, piece }, trigger });
  }

  const index = readings.findIndex(item => item.id === reading.id);
  const actions = { saved, toggle };
  const errorNotice = error && <p className={css.error} role="alert">Not saved. Your browser storage is full or blocked.</p>;

  return <>
    <StepHeader topic={topic.name} current="read" ids={{ topicId: topic.id, questionId }} />
    <main className={css.layout} data-open={Boolean(active)}>
      <article className={css.reading}>
        {readings.length > 1 && <div className={css.readingNav}>
          <p>Reading {index + 1} of {readings.length}</p>
          <button type="button" className={css.action} aria-expanded={listed} aria-controls="readings"
            onClick={() => setListed(!listed)}>All readings</button>
          <ul id="readings" hidden={!listed}>{readings.map(({ id, title }, position) =>
            <li key={id}><Link href={readingHref(topic.id, position === 0 ? undefined : id)}
              aria-current={id === reading.id ? "page" : undefined}>{title}</Link></li>)}</ul>
        </div>}
        <h1>{reading.title}</h1>
        {(article || essay || topic.source) && <p className={css.source}>{article ? <>
          A short retelling of the article in <a href={article.source.url}>{article.source.name}</a>.
        </> : essay ? `Question type: ${essay.type}.` : topic.source}</p>}
        <div className={css.tabs}>
          <Tabs label="Reading sections" sticky selected={tab} tabs={readingTabs(reading, topic, entries)}
            onChange={next => {
              if (tab === "text") textPlace.current = window.scrollY;
              if (active) close();
              setTab(next);
            }} place={next => {
              if (next !== "text") return false;
              window.scrollTo({ top: textPlace.current, behavior: "instant" });
              return true;
            }} />
        </div>
        <TabPanel id="text" selected={tab}>
          <p className={css.instruction}>Press a word with dots under it to see its meaning.</p>
          <div className={css.prose}>
          {sections.map(({ heading: title }, section) => <section key={section}>
            {title && <h2>{title}</h2>}
            <p>{pieces[section]?.map(({ text, entry }, index) => {
              if (!entry) return <Fragment key={index}>{text}</Fragment>;
              const piece = section + ":" + index;
              return <span key={index} role="button" tabIndex={0} className={css.word}
                data-saved={saved.has(phraseKey(entry.phrase))} aria-expanded={active?.piece === piece}
                onClick={event => open(entry, event.currentTarget, piece)}
                onKeyDown={event => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    open(entry, event.currentTarget, piece);
                  }
                }}>{text}</span>;
            })}</p>
          </section>)}
          </div>
        </TabPanel>
        <ReadingExtras topic={topic} article={article} entries={entries} tab={tab} {...actions} />
        <div className={css.next}>
          <StepBar status={phrases.length ? phrases.length + (phrases.length === 1 ? " phrase saved" : " phrases saved") : "No phrases saved yet"}>
            <Link href={practiceHref("question", questionId)} className={button.button + " " + button.primary}>Next: Question</Link>
          </StepBar>
        </div>
      </article>
      <aside ref={panel} className={css.panel} data-active={Boolean(active)} aria-label={active ? "Meaning" : "Saved phrases"}>
        {active ? <>
          <div className={css.panelTitle}>
            <h2 ref={heading} tabIndex={-1}>{active.entry.phrase}</h2>
            <button className={css.action} type="button" onClick={close}>Close</button>
          </div>
          {active.entry.partOfSpeech && <p className={css.source}>{active.entry.partOfSpeech}</p>}
          <p>{active.entry.meaning}</p>
          {active.entry.example && <p className={css.example}>{active.entry.example}</p>}
          <SavePhrase phrase={active.entry.phrase} {...actions} />
          {errorNotice}
        </> : <>
          <h2>Saved phrases</h2>
          {phrases.length ? <dl className={css.entries}>{phrases.map(phrase => <div key={phrase}>
            <dt><mark>{phrase}</mark></dt>
            <dd>{phraseBook.get(phraseKey(phrase))}</dd>
            <dd><button type="button" className={css.action} onClick={() => toggle(phrase)}>Remove</button></dd>
          </div>)}</dl> : <p>No phrases yet. Press a word with dots under it.</p>}
        </>}
      </aside>
      {!active && errorNotice}
    </main>
  </>;
}
