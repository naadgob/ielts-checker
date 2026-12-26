import { useState } from "react";
import { TabPanel } from "../Tabs/Tabs";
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
    {entries.map(entry => <div key={entry.phrase} className={css.savable}>
      <dt><strong>{entry.phrase}</strong>{entry.partOfSpeech && <span> · {entry.partOfSpeech}</span>}</dt>
      <dd>{entry.meaning}{entry.example && <p>{entry.example}</p>}</dd>
      <dd><SavePhrase phrase={entry.phrase} {...actions} /></dd>
    </div>)}
  </dl>;
}

export function PhraseGroups({ groups, ...actions }: PhraseActions & { groups: PhraseGroup[] }) {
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
          return <li key={id} className={css.savable}>{testing && !revealed.has(id)
            ? <button type="button" className={css.action}
                onClick={() => setRevealed(new Set([...revealed, id]))}>Show phrase {number + 1}</button>
            : <>
              <div>
                <strong>{phrase}</strong>{fromArticle && <span> (from the article)</span>}
                <p>{example}</p>
                {note && <p>{note}</p>}
              </div>
              <SavePhrase phrase={phrase} {...actions} />
            </>}
          </li>;
        })}
      </ul>
    </details>)}
  </section>;
}

export type ReadingTab = "text" | "words" | "ideas" | "phrases";

const ideaSides = (topic: Topic) => [topic.ideas.first, topic.ideas.second].filter(side => side.points.length);

export function readingTabs(article: Article | undefined, topic: Topic, entries: Entry[]) {
  const tabs: { id: ReadingTab; label: string; count?: number }[] = [
    { id: "text", label: article ? "Article" : "Text" },
    { id: "words", label: "Words", count: entries.length },
    { id: "ideas", label: "Ideas", count: article ? article.ideas.length : ideaSides(topic).reduce((sum, side) => sum + side.points.length, 0) },
    { id: "phrases", label: "Phrases", count: (article?.phraseGroups ?? topic.phraseGroups).length },
  ];
  return tabs.filter(tab => tab.count !== 0);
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
        <dl className={css.entries}>
          {article.ideas.map(({ title, explanation, inEssay }) => <div key={title}>
            <dt><strong>{title}</strong></dt>
            <dd>{explanation}</dd>
            <dd><strong>In your essay:</strong> {inEssay}</dd>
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
