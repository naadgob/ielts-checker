import Link from "next/link";
import { phraseKey } from "@/lib/content/reading";
import type { Topic } from "@/types/content";
import type { ParagraphSlot } from "@/lib/essay/outline";
import { useRef } from "react";
import css from "./HelpPanel.module.css";

export interface Sample {
  question: string;
  ideas: [string[], string[]];
  model: Topic["modelParagraph"];
}
const tabs = ["Plan", "Phrases"] as const;
export type Tab = typeof tabs[number];

function Plan({sample, slot, position}: {sample: Sample; slot: ParagraphSlot; position: string}) {
  if (slot === "extra") return <p>No plan for this paragraph.</p>;
  const model = slot === "body-2" ? sample.model : undefined;
  const fields: [string, string | string[] | undefined][] =
    slot === "intro" ? [["Paraphrase", undefined], ["Your position", position.trim()]] :
    slot === "conclusion" ? [["Summary", undefined], ["Your answer", undefined]] :
    [["Your ideas", sample.ideas[slot === "body-1" ? 0 : 1]], ["Topic sentence", model?.topicSentence],
      ["Explain", model?.explanation], ["Example", model?.example], ["Link back", model?.link]];
  return <dl>{fields.map(([key, value]) => <div key={key}>
    <dt>{key}</dt>
    <dd>{Array.isArray(value) && value.length ? <ul>{value.map(point => <li key={point}>{point}</li>)}</ul>
      : value?.length ? value : <span>Not planned yet</span>}</dd>
  </div>)}</dl>;
}

type Props = {sample: Sample; position: string; slot: ParagraphSlot; label: string; tab: Tab; change: (tab: Tab) => void; close?: () => void; phrases: string[]; phraseBook: [string, string][]; readHref: string; flush: () => void};
export function HelpPanel({sample, position, slot, label, tab, change, close, phrases, phraseBook, readHref, flush}: Props) {
  const list = useRef<HTMLDivElement>(null);
  const book = new Map(phraseBook);
  return <div className={css.panel}>
    <div className={css.top}>
      <h2 id="help-title" tabIndex={-1}>{tab === "Plan" ? "Sample plan" : "Your phrases"}</h2>
      {close && <button onClick={close}>Close</button>}
    </div>
    <div role="tablist" aria-label="Writing help" ref={list} className={css.tabs}
      onKeyDown={event => {
        const key = event.key;
        if (!["ArrowLeft","ArrowRight","Home","End"].includes(key)) return;
        event.preventDefault();
        const index = key === "Home" ? 0 : key === "End" ? 1 : Number(tab === "Plan");
        list.current?.querySelectorAll("button")[index]?.focus();
      }}>
      {tabs.map(name => <button role="tab" key={name} aria-selected={tab === name}
        tabIndex={tab === name ? 0 : -1} id={name} aria-controls={name+"-content"}
        onFocus={() => change(name)} onClick={() => change(name)}>{name}</button>)}
    </div>
    <section key={label} role="tabpanel" aria-labelledby="Plan" id="Plan-content" hidden={tab !== "Plan"} tabIndex={0}>
      <h3><mark data-slot={slot}>{label}</mark></h3>
      <Plan slot={slot} sample={sample} position={position}/>
      <details><summary>Question</summary><p>{sample.question}</p></details>
    </section>
    <section role="tabpanel" aria-labelledby="Phrases" id="Phrases-content" hidden={tab !== "Phrases"} tabIndex={0}>
      {phrases.length ? <dl>{phrases.map(phrase => <div key={phrase}>
        <dt><mark>{phrase}</mark></dt>
        {book.has(phraseKey(phrase)) && <dd>{book.get(phraseKey(phrase))}</dd>}
      </div>)}</dl> : <p>No phrases yet. Save them in <Link href={readHref} onNavigate={flush}>Read</Link>.</p>}
    </section>
  </div>;
}
