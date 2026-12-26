import { useState } from "react";
import { phraseKey, type Entry } from "@/lib/content/reading";
import type { Article, PhraseGroup, Topic } from "@/types/content";
import css from "./ReadingScreen.module.css";

export type PhraseActions = { saved: ReadonlySet<string>; toggle: (phrase: string) => void };

export function SavePhrase({ phrase, saved, toggle }: PhraseActions & { phrase: string }) {
  const pressed = saved.has(phraseKey(phrase));
  return <button type="button" className={css.action} aria-pressed={pressed} onClick={() => toggle(phrase)}>
    {pressed ? "Saved" : "Save"}
  </button>;
}

const Arrow = () => <svg aria-hidden className={css.arrow} width="16" height="16" viewBox="0 0 16 16">
  <path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" />
</svg>;

function Entries({ entries, ...actions }: PhraseActions & { entries: Entry[] }) {
  return <dl className={css.entries}>
    {entries.map(entry => <div key={entry.phrase}>
      <dt><strong>{entry.phrase}</strong>{entry.partOfSpeech && <span> · {entry.partOfSpeech}</span>}</dt>
      <dd>{entry.meaning}{entry.example && <p>{entry.example}</p>}</dd>
      <dd><SavePhrase phrase={entry.phrase} {...actions} /></dd>
    </div>)}
  </dl>;
}

function PhraseGroups({ groups, ...actions }: PhraseActions & { groups: PhraseGroup[] }) {
  const [testing, setTesting] = useState(false);
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(new Set());
  if (!groups.length) return null;

  return <section className={css.extra}>
    <h2>Different ways to say it</h2>
    <p>Each group has one meaning. Saved phrases appear in the Write step.</p>
    <button type="button" className={css.action} onClick={() => {
      setTesting(!testing);
      setRevealed(new Set());
    }}>{testing ? "Show all phrases" : "Hide the phrases and test me"}</button>
    {groups.map((group, index) => <details key={index} className={css.group} open={index === 0}>
      <summary>
        <span className={css.meaning}>{group.meaning}</span>
        <span className={css.amount}>{group.phrases.length} {group.phrases.length === 1 ? "phrase" : "phrases"}</span>
        <Arrow />
      </summary>
      <ul className={css.groups}>
        {group.phrases.map(({ phrase, example, fromArticle, note }, number) => {
          const id = index + ":" + number;
          return <li key={id}>{testing && !revealed.has(id)
            ? <button type="button" className={css.action}
                onClick={() => setRevealed(new Set([...revealed, id]))}>Show phrase {number + 1}</button>
            : <>
              <strong>{phrase}</strong>{fromArticle && <span> (from the article)</span>}
              <p>{example}</p>
              {note && <p>{note}</p>}
              <SavePhrase phrase={phrase} {...actions} />
            </>}
          </li>;
        })}
      </ul>
    </details>)}
  </section>;
}

export function ReadingExtras({ article, topic, entries, ...actions }: PhraseActions & {
  article?: Article; topic: Topic; entries: Entry[];
}) {
  return <>
    {article ? <>
      <details className={css.extra}>
        <summary><h2>All {entries.length} words with meanings and examples</h2><Arrow /></summary>
        <Entries entries={[...entries].sort((a, b) => a.phrase.localeCompare(b.phrase, "en"))} {...actions} />
      </details>
      {!!article.ideas.length && <section className={css.extra}>
        <h2>Main ideas</h2>
        <dl className={css.entries}>
          {article.ideas.map(({ title, explanation, inEssay }) => <div key={title}>
            <dt><strong>{title}</strong></dt>
            <dd>{explanation}</dd>
            <dd><strong>In your essay:</strong> {inEssay}</dd>
          </div>)}
        </dl>
      </section>}
    </> : <>
      <section className={css.extra}>
        <h2>Collocations</h2>
        <Entries entries={entries} {...actions} />
      </section>
      {[topic.ideas.first, topic.ideas.second].filter(side => side.points.length).map(side =>
        <section key={side.label} className={css.extra}>
          <h2>{side.label}</h2>
          <ul>{side.points.map(point => <li key={point}>{point}</li>)}</ul>
        </section>)}
    </>}
    <PhraseGroups groups={article?.phraseGroups ?? topic.phraseGroups} {...actions} />
  </>;
}
