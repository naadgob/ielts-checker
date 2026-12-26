import Link from "next/link";
import { phraseKey } from "@/lib/content/reading";
import { ideaLines } from "@/lib/plan/ideas";
import { focusSentence, knownRole } from "@/lib/plan/roles";
import { hasPlan, planText } from "@/lib/plan/text";
import type { QuestionType } from "@/types/content";
import type { Draft } from "@/types/draft";
import { Button } from "../Button/Button";
import type { ParagraphSlot } from "@/lib/essay/outline";
import { useRef } from "react";
import css from "./HelpPanel.module.css";

const tabs = ["Plan", "Phrases"] as const;
export type Tab = typeof tabs[number];

function Plan({plan, type, slot, position, planHref, flush}: {
  type: QuestionType; plan?: Draft["plan"]; slot: ParagraphSlot; position: string; planHref: string; flush: () => void;
}) {
  if ((!plan || (!hasPlan(plan) && !plan.body.some(body => body.ideas.trim()))) && !position.trim()) {
    return <p>No plan yet. Make one in <Link href={planHref} onNavigate={flush}>Plan</Link>.</p>;
  }
  if (slot === "extra") return <p>No plan for this paragraph.</p>;
  const body = slot === "body-1" ? plan?.body[0] : slot === "body-2" ? plan?.body[1] : undefined;
  const fields: [string, string | string[] | undefined][] =
    slot === "intro" ? [["Paraphrase", plan?.introduction.paraphrase],
      ["Your position", plan?.introduction.position.trim() || position]] :
    slot === "conclusion" ? [["Summary", plan?.conclusion.summary], ["Your answer", plan?.conclusion.answer]] :
    [["Your ideas", ideaLines(body?.ideas ?? "")], ["Topic sentence", body?.topicSentence],
      ["Explain", body?.explanation], ["Example", body?.example], ["Link back", body?.link]];
  const role = body ? knownRole(body.role, type) : null;
  return <>
    {body && (role || body.about.trim()) && <p className={css.focus}>{focusSentence(role, body.about)}</p>}
    <dl>{fields.map(([key, value]) => <div key={key}>
      <dt>{key}</dt>
      <dd>{Array.isArray(value)
        ? value.length ? <ul>{value.map((point, index) => <li key={index}>{point}</li>)}</ul> : <span>Not planned yet</span>
        : value?.trim() || <span>Not planned yet</span>}</dd>
    </div>)}</dl>
  </>;
}

type Props = {question: string; type: QuestionType; plan?: Draft["plan"]; planHref: string; insertPlan: () => void; position: string; slot: ParagraphSlot; label: string; tab: Tab; change: (tab: Tab) => void; close?: () => void; phrases: string[]; phraseBook: [string, string][]; readHref: string; flush: () => void};
export function HelpPanel({question, type, plan, planHref, insertPlan, position, slot, label, tab, change, close, phrases, phraseBook, readHref, flush}: Props) {
  const list = useRef<HTMLDivElement>(null);
  const book = new Map(phraseBook);
  return <div className={css.panel}>
    <div className={css.top}>
      <h2 id="help-title" tabIndex={-1}>{tab === "Plan" ? "Your plan" : "Your phrases"}</h2>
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
      <Plan type={type} slot={slot} plan={plan} position={position} planHref={planHref} flush={flush} />
      {plan && planText(plan).text && <div className={css.insert}><Button onClick={insertPlan}>Put my plan in the essay</Button></div>}
      <details><summary>Question</summary><p>{question}</p></details>
    </section>
    <section role="tabpanel" aria-labelledby="Phrases" id="Phrases-content" hidden={tab !== "Phrases"} tabIndex={0}>
      {phrases.length ? <dl>{phrases.map(phrase => <div key={phrase}>
        <dt><mark>{phrase}</mark></dt>
        {book.has(phraseKey(phrase)) && <dd>{book.get(phraseKey(phrase))}</dd>}
      </div>)}</dl> : <p>No phrases yet. Save them in <Link href={readHref} onNavigate={flush}>Read</Link>.</p>}
    </section>
  </div>;
}
