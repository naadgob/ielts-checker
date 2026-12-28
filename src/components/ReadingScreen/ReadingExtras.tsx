import { Fragment, useId, useState, type MouseEvent } from "react";
import { TabPanel } from "../Tabs/Tabs";
import { phraseKey, type Entry, type Reading } from "@/lib/content/reading";
import type { Article, PhraseGroup, Topic } from "@/types/content";
import { Example } from "../Example/Example";
import css from "./ReadingScreen.module.css";

export type PhraseActions = { saved: ReadonlySet<string>; toggle: (phrase: string) => void };

export function SavePhrase({ phrase, saved, toggle }: PhraseActions & { phrase: string }) {
  const pressed = saved.has(phraseKey(phrase));
  return <button type="button" className={css.save} aria-pressed={pressed} onClick={() => toggle(phrase)}>
    {pressed && <svg aria-hidden width="14" height="14" viewBox="0 0 16 16"><path d="M2 8l4 4 8-8" fill="none" stroke="currentColor" strokeWidth="2.5" /></svg>}
    {pressed ? "Saved" : "Save"}
  </button>;
}

const Arrow = () => <svg aria-hidden className={css.arrow} width="16" height="16" viewBox="0 0 16 16">
  <path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" />
</svg>;

function Entries({ entries, ...actions }: PhraseActions & { entries: Entry[] }) {
  return <dl className={css.words}>
    {entries.map(entry => <div key={entry.phrase} className={css.savable}>
      <dt><strong className={css.term}>{entry.phrase}</strong>
        {entry.partOfSpeech && <span className={css.speech}>{entry.partOfSpeech}</span>}</dt>
      <dd><SavePhrase phrase={entry.phrase} {...actions} /></dd>
      <dd className={css.full}>{entry.meaning}
        {entry.example && <Example text={entry.example} phrase={entry.phrase} />}</dd>
    </div>)}
  </dl>;
}

const partNames = { start: "Start your essay", details: "Describe the details" };

/** Opening a group closes the open one; the pressed row stays where it was. */
function toggleGroup(event: MouseEvent<HTMLElement>) {
  event.preventDefault();
  const row = event.currentTarget;
  const top = row.getBoundingClientRect().top;
  const group = row.parentElement as HTMLDetailsElement;
  group.open = !group.open;
  window.scrollBy({ top: row.getBoundingClientRect().top - top, behavior: "instant" });
}

export function PhraseGroups({ groups, intro = true, ...actions }: PhraseActions & { groups: PhraseGroup[]; intro?: boolean }) {
  const name = useId();
  const [testing, setTesting] = useState(false);
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(new Set());
  if (!groups.length) return null;

  return <section className={css.extra}>
    {intro && <>
      <h2>Different ways to say it</h2>
      <p>Each group has one meaning. Saved phrases appear in the Write step.</p>
    </>}
    <button type="button" className={css.test} onClick={() => {
      setTesting(!testing);
      setRevealed(new Set());
    }}>{testing ? "Show all phrases" : "Hide the phrases and test me"}</button>
    {groups.map((group, index) => {
      const kept = group.phrases.filter(({ phrase }) => actions.saved.has(phraseKey(phrase))).length;
      return <Fragment key={index}>
        {group.part && group.part !== groups[index - 1]?.part && <h2 className={css.part}>{partNames[group.part]}</h2>}
        <details name={name} className={css.group} open={index === 0}>
          <summary onClick={toggleGroup}>
            <span className={css.meaning}>{group.meaning}</span>
            {kept ? <span className={css.kept}>{kept} saved</span>
              : <span className={css.amount}>{group.phrases.length} {group.phrases.length === 1 ? "phrase" : "phrases"}</span>}
            <Arrow />
          </summary>
          <ul className={css.phrases}>
            {group.phrases.map(({ phrase, example, fromArticle, note }, number) => {
              const id = index + ":" + number;
              return <li key={id} className={css.savable}>{testing && !revealed.has(id)
                ? <button type="button" className={css.action}
                    onClick={() => setRevealed(new Set([...revealed, id]))}>Show phrase {number + 1}</button>
                : <>
                  <p className={css.phrase}>
                    <span data-saved={actions.saved.has(phraseKey(phrase))}>{phrase}</span>
                    {fromArticle && <small> (from the article)</small>}
                  </p>
                  <SavePhrase phrase={phrase} {...actions} />
                  <div className={css.full}>
                    <Example text={example} phrase={phrase} />
                    {note && <p className={css.speech}>{note}</p>}
                  </div>
                </>}
              </li>;
            })}
          </ul>
        </details>
      </Fragment>;
    })}
  </section>;
}

export type ReadingTab = "text" | "words" | "ideas" | "phrases";

const ideaSides = (topic: Topic) => [topic.ideas.first, topic.ideas.second].filter(side => side.points.length);

export function readingTabs(reading: Reading, topic: Topic, entries: Entry[]) {
  const article = reading.kind === "article" ? reading.article : undefined;
  const tabs: { id: ReadingTab; label: string; count?: number }[] = [
    { id: "text", label: article ? "Article" : reading.kind === "essay" ? "Essay" : "Text" },
    { id: "words", label: "Words", count: entries.length },
    { id: "ideas", label: "Ideas", count: article ? article.ideas.length : ideaSides(topic).reduce((sum, side) => sum + side.points.length, 0) },
    { id: "phrases", label: "Phrases", count: (article?.phraseGroups ?? topic.phraseGroups).length },
  ];
  // The topic's ideas and phrases stay with the topic's own text.
  return tabs.filter(tab => tab.count !== 0 && (reading.kind !== "essay" || tab.id === "text" || tab.id === "words"));
}

export function ReadingExtras({ article, topic, entries, tab, ...actions }: PhraseActions & {
  article?: Article; topic: Topic; entries: Entry[]; tab: ReadingTab;
}) {
  return <>
    <TabPanel id="words" selected={tab}>
      <section className={css.extra}>
        <h2 className="sr-only">{article ? "Words with meanings and examples" : "Collocations"}</h2>
        <Entries entries={article ? [...entries].sort((a, b) => a.phrase.localeCompare(b.phrase, "en")) : entries} {...actions} />
      </section>
    </TabPanel>
    <TabPanel id="ideas" selected={tab}>
      {article ? !!article.ideas.length && <section className={css.extra}>
        <h2>Main ideas</h2>
        <dl className={css.ideas}>
          {article.ideas.map(({ title, explanation, inEssay }) => <div key={title}>
            <dt>{title}</dt>
            <dd>{explanation}</dd>
            <dd className={css.inEssay}><strong>In your essay:</strong> {inEssay}</dd>
          </div>)}
        </dl>
      </section> : ideaSides(topic).map(side => <section key={side.label} className={css.extra}>
        <h2>{side.label}</h2>
        <ul>{side.points.map(point => <li key={point}>{point}</li>)}</ul>
      </section>)}
    </TabPanel>
    <TabPanel id="phrases" selected={tab}>
      <PhraseGroups groups={article?.phraseGroups ?? topic.phraseGroups} {...actions} />
    </TabPanel>
  </>;
}
