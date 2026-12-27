import Link from "next/link";
import { phraseKey } from "@/lib/content/reading";
import { ideaLines } from "@/lib/plan/ideas";
import { focusSentence, knownRole } from "@/lib/plan/roles";
import { shapes } from "@/lib/plan/shape";
import { hasPlan, planText } from "@/lib/plan/text";
import { stepsOf } from "@/lib/steps";
import type { Task } from "@/lib/tasks";
import { drawingNames, helpNames } from "@/lib/taskText";
import type { QuestionType, Task1 } from "@/types/content";
import type { Draft } from "@/types/draft";
import { Button } from "../Button/Button";
import type { ParagraphSlot } from "@/lib/essay/outline";
import { useRef } from "react";
import { Visual } from "../Visual/Visual";
import { Example } from "../Example/Example";
import { Prompt } from "../QuestionPanel/QuestionPanel";
import css from "./HelpPanel.module.css";

/** Chart is the Task 1 drawing, whatever its kind. */
export type Tab = "Plan" | "Phrases" | "Chart";

function Plan({task, plan, type, slot, position, planHref, flush}: {
  task: Task; type?: QuestionType; plan?: Draft["plan"]; slot: ParagraphSlot; position: string; planHref: string; flush: () => void;
}) {
  if ((!plan || (!hasPlan(plan) && !plan.body.some(body => body.ideas.trim()))) && !position.trim()) {
    return <p>No plan yet. Make one in <Link href={planHref} onNavigate={flush}>Plan</Link>.</p>;
  }
  if (slot === "extra") return <p>No plan for this paragraph.</p>;
  const { intro, body: steps, fromQuestion } = shapes[task];
  const names = helpNames[task];
  // The answer from Question stands in while the plan field is empty.
  const own = (key: "position" | "summary", value = "") => value.trim() || (key === fromQuestion ? position : "");
  const body = slot === "body-1" ? plan?.body[0] : slot === "body-2" ? plan?.body[1] : undefined;
  const fields: [string, string | string[] | undefined][] =
    slot === "intro" ? intro.map(key => [names[key],
      key === "position" ? own(key, plan?.introduction.position) : plan?.introduction.paraphrase]) :
    slot === "conclusion" ? [[names.summary, own("summary", plan?.conclusion.summary)], [names.answer, plan?.conclusion.answer]] :
    [[names.ideas, ideaLines(body?.ideas ?? "")], ...steps.map((key): [string, string | undefined] => [names[key], body?.[key]])];
  const role = body && type ? knownRole(body.role, type) : null;
  return <>
    {body && (role || body.about.trim()) && <p className={css.focus}>{type ? focusSentence(role, body.about) : body.about}</p>}
    <dl>{fields.map(([key, value]) => <div key={key}>
      <dt>{key}</dt>
      <dd>{Array.isArray(value)
        ? value.length ? <ul>{value.map((point, index) => <li key={index}>{point}</li>)}</ul> : <span>Not planned yet</span>
        : value?.trim() || <span>Not planned yet</span>}</dd>
    </div>)}</dl>
  </>;
}

type Props = {
  task: Task; question: string; type?: QuestionType; plan?: Draft["plan"]; planHref: string; insertPlan: () => void;
  position: string; slot: ParagraphSlot; label: string; tab: Tab; change: (tab: Tab) => void; close?: () => void;
  phrases: string[]; phraseBook: [string, string][]; readHref: string; flush: () => void;
  /** The Task 1 drawing, when the panel is where it is shown. */
  chart?: Task1;
};

export function HelpPanel({task, question, type, plan, planHref, insertPlan, position, slot, label, tab, change, close, phrases, phraseBook, readHref, flush, chart}: Props) {
  const list = useRef<HTMLDivElement>(null);
  const book = new Map(phraseBook);
  const tabs: Tab[] = chart ? ["Plan", "Phrases", "Chart"] : ["Plan", "Phrases"];
  const shown = tabs.includes(tab) ? tab : "Plan";
  const name = (item: Tab) => item === "Chart" && chart ? drawingNames[chart.kind] : item;
  return <div className={css.panel}>
    <div className={css.top}>
      <h2 id="help-title" tabIndex={-1}>{shown === "Chart" ? name(shown) : shown === "Plan" ? "Your plan" : "Your phrases"}</h2>
      {close && <button onClick={close}>Close</button>}
    </div>
    <div role="tablist" aria-label="Writing help" ref={list} className={css.tabs}
      onKeyDown={event => {
        const key = event.key;
        if (!["ArrowLeft","ArrowRight","Home","End"].includes(key)) return;
        event.preventDefault();
        const step = key === "ArrowRight" ? 1 : tabs.length - 1;
        const index = key === "Home" ? 0 : key === "End" ? tabs.length - 1 : (tabs.indexOf(shown) + step) % tabs.length;
        list.current?.querySelectorAll("button")[index]?.focus();
      }}>
      {tabs.map(item => <button role="tab" key={item} aria-selected={shown === item}
        tabIndex={shown === item ? 0 : -1} id={item} aria-controls={item+"-content"}
        onFocus={() => change(item)} onClick={() => change(item)}>{name(item)}</button>)}
    </div>
    <section key={label} className={css.text + " " + css.plan} role="tabpanel" aria-labelledby="Plan" id="Plan-content" hidden={shown !== "Plan"} tabIndex={0}>
      <h3><mark data-slot={slot}>{label}</mark></h3>
      <Plan task={task} type={type} slot={slot} plan={plan} position={position} planHref={planHref} flush={flush} />
      {plan && planText(plan, task).text && <div className={css.insert}><Button onClick={insertPlan}>Put my plan in the essay</Button></div>}
      <details><summary>{task === 1 ? "Task" : "Question"}</summary><p><Prompt text={question} /></p></details>
    </section>
    <section className={css.text} role="tabpanel" aria-labelledby="Phrases" id="Phrases-content" hidden={shown !== "Phrases"} tabIndex={0}>
      {phrases.length ? <dl className={css.list}>{phrases.map(phrase => {
        const note = book.get(phraseKey(phrase));
        return <div key={phrase}>
          <dt><mark>{phrase}</mark></dt>
          {note && <dd>{task === 1 ? <Example text={note} phrase={phrase} /> : note}</dd>}
        </div>;
      })}</dl> : <p>No phrases yet. Save them in <Link href={readHref} onNavigate={flush}>{stepsOf(task)[0]![1]}</Link>.</p>}
    </section>
    {chart && <section className={css.drawing} role="tabpanel" aria-labelledby="Chart" id="Chart-content" hidden={shown !== "Chart"} tabIndex={0}>
      <Visual task={chart} />
    </section>}
  </div>;
}
