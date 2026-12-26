"use client";

import Link from "next/link";
import { useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { ideaLines, noteTarget, sendNote, setNote, startIdeas, type BodyIndex } from "@/lib/plan/ideas";
import { planSlots } from "@/lib/plan/text";
import { practiceHref, type StepIds } from "@/lib/steps";
import type { IdeaPromptGroup, Question } from "@/types/content";
import type { Draft } from "@/types/draft";
import { Button } from "../Button/Button";
import button from "../Button/Button.module.css";
import { EssayLine, segments } from "../EssayLine/EssayLine";
import { QuestionPanel } from "../QuestionPanel/QuestionPanel";
import { SaveStatus } from "../SaveStatus/SaveStatus";
import { StepBar } from "../StepBar/StepBar";
import { StepHeader, useTimer } from "../StepHeader/StepHeader";
import { StepIntro } from "../StepIntro/StepIntro";
import { TextField } from "../TextField/TextField";
import { useDraft } from "../useDraft";
import css from "./IdeasScreen.module.css";

const ideaLabel = "What is the idea in this question?";
const indices = [0, 1] as const;
const tabNames = { personal: "Start with yourself", perspectives: "Five perspectives" };
type Change = (patch: (draft: Draft) => Draft) => void;
type View = { tab: IdeaPromptGroup["id"]; open: Partial<Record<IdeaPromptGroup["id"], string | null>> };

function IdeaField({ value, change }: { value: string; change: (value: string) => void }) {
  const [editing, setEditing] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const edit = useRef<HTMLButtonElement>(null);
  const filled = !!value.trim();

  function show(next: boolean) {
    flushSync(() => setEditing(next));
    (next ? field : edit).current?.focus();
  }

  return <div className={css.idea}>
    {filled && !editing ? <>
      <p className={css.ideaCaption}>{ideaLabel}</p>
      <div className={css.answer}>
        <p>{value}</p>
        <button type="button" ref={edit} className={css.textButton} aria-label="Edit the idea" onClick={() => show(true)}>Edit</button>
      </div>
    </> : <>
      <TextField id="idea" label={ideaLabel} placeholder="For example: free education" rows={2} ref={field}
        value={value} onChange={event => {
          setEditing(true);
          change(event.target.value);
        }} />
      {filled && <button type="button" className={css.textButton + " " + css.done} onClick={() => show(false)}>Done</button>}
    </>}
  </div>;
}

function PromptItem({ prompt, number, open, value, target, toggle, change, send }: {
  prompt: IdeaPromptGroup["prompts"][number]; number: number; open: boolean; value: string; target: BodyIndex | null;
  toggle: (row: HTMLElement) => void; change: (value: string) => void; send: (target: BodyIndex | null) => void;
}) {
  const { id, label, example } = prompt;
  const field = useRef<HTMLTextAreaElement>(null);
  const [empty, setEmpty] = useState(false);
  const [showExample, setShowExample] = useState(false);
  const status = target !== null ? "Body " + (target + 1) : value.trim() ? "Note" : null;

  function press(index: BodyIndex) {
    if (!value.trim()) {
      setEmpty(true);
      field.current?.focus();
      return;
    }
    send(target === index ? null : index);
  }

  return <li className={css.item} data-open={open}>
    <h3>
      <button type="button" className={css.question} aria-expanded={open} aria-controls={id + "-answer"}
        onClick={event => toggle(event.currentTarget)}>
        <span className={css.number} aria-hidden>{number}</span>
        <span id={id + "-question"} className={css.label}>{label}</span>
        {!open && status && <span className={css.status} data-body={target === null ? undefined : target + 1}>{status}</span>}
      </button>
    </h3>
    <div id={id + "-answer"} className={css.body} hidden={!open}>
      <TextField id={id} aria-labelledby={id + "-question"} rows={2} value={value} ref={field}
        marker={target === null ? undefined : target + 1}
        onChange={event => {
          const next = event.target.value;
          if (next.trim()) setEmpty(false);
          change(next);
        }} />
      <div className={css.targets}>
        <span>Send to</span>
        {indices.map(index => <Button key={index} data-body={index + 1} aria-pressed={target === index}
          aria-label={(target === index ? "In Body " : "Send to Body ") + (index + 1) + ": " + label}
          onClick={() => press(index)}>
          {target === index && "In "}Body {index + 1}
        </Button>)}
      </div>
      {empty && <p role="status" className={css.empty}>Write an idea first.</p>}
      <button type="button" className={css.textButton} aria-expanded={showExample} aria-controls={id + "-example"}
        onClick={() => setShowExample(!showExample)}>{showExample ? "Hide example" : "Show example"}</button>
      <div id={id + "-example"} className={css.example} hidden={!showExample}>
        <p>Example: free education</p>
        <blockquote>{example}</blockquote>
      </div>
    </div>
  </li>;
}

function Groups({ groups, type, draft, change }: {
  groups: IdeaPromptGroup[]; type: Question["type"]; draft: Draft; change: Change;
}) {
  const [view, setView] = useState<View>(() => {
    const open: View["open"] = {};
    for (const group of groups) open[group.id] = startIdeas(draft, [group], type).prompt;
    return { tab: startIdeas(draft, groups, type).group, open };
  });

  function move(event: KeyboardEvent<HTMLDivElement>) {
    const current = groups.findIndex(group => group.id === view.tab);
    const next = event.key === "ArrowRight" ? current + 1 : event.key === "ArrowLeft" ? current - 1
      : event.key === "Home" ? 0 : event.key === "End" ? groups.length - 1 : null;
    if (next === null) return;
    event.preventDefault();
    const index = (next + groups.length) % groups.length;
    setView({ ...view, tab: groups[index]!.id });
    event.currentTarget.querySelectorAll("button")[index]?.focus();
  }

  function toggle(group: IdeaPromptGroup["id"], id: string, row: HTMLElement) {
    const top = row.getBoundingClientRect().top;
    flushSync(() => setView({ ...view, open: { ...view.open, [group]: view.open[group] === id ? null : id } }));
    window.scrollBy({ top: row.getBoundingClientRect().top - top, behavior: "instant" });
  }

  return <>
    <div role="tablist" aria-label="Question sets" className={css.tabs} onKeyDown={move}>
      {groups.map(group => {
        const notes = group.prompts.filter(({ id }) => draft.ideaNotes[id]?.trim()).length;
        const selected = group.id === view.tab;
        return <button key={group.id} type="button" role="tab" id={group.id + "-tab"} aria-selected={selected}
          aria-controls={group.id + "-panel"} tabIndex={selected ? 0 : -1} onClick={() => setView({ ...view, tab: group.id })}>
          {tabNames[group.id]}{notes > 0 && ` (${notes})`}
        </button>;
      })}
    </div>
    {groups.map(group => <div key={group.id} role="tabpanel" id={group.id + "-panel"} aria-labelledby={group.id + "-tab"}
      hidden={group.id !== view.tab}>
      <p className={css.intro}>{group.intro}</p>
      <ol className={css.items}>
        {group.prompts.map((prompt, index) => <PromptItem key={prompt.id} prompt={prompt} number={index + 1}
          open={view.open[group.id] === prompt.id} value={draft.ideaNotes[prompt.id] ?? ""}
          target={noteTarget(draft, prompt.id)} toggle={row => toggle(group.id, prompt.id, row)}
          change={value => change(previous => setNote(previous, prompt.id, value))}
          send={target => change(previous => sendNote(previous, prompt.id, target))} />)}
      </ol>
    </div>)}
  </>;
}

export function IdeasScreen({ topic, ids, question, groups }: {
  topic: string; ids: StepIds; question: Question; groups: IdeaPromptGroup[];
}) {
  const { draft, change, flush, status } = useDraft(ids.questionId);
  const { running, clock } = useTimer(draft?.timer, timer => {
    change(previous => ({ ...previous, timer }));
    flush();
  });
  const counts = indices.map(index => ideaLines(draft?.plan.body[index].ideas ?? "").length);
  const total = counts.reduce((sum, count) => sum + count, 0);
  const description = (count: number) => count + (count === 1 ? " idea" : " ideas");
  const planHref = practiceHref("plan", ids.questionId);
  const parts = segments([]).map((part, index) => {
    const count = counts[index - 1];
    return { ...part, fill: count ? 1 : 0, detail: count === undefined ? "" : description(count), badge: count?.toString(), href: planHref + "#" + planSlots[index] };
  });
  const idea = draft?.ideaNotes.idea ?? "";
  const notes = [{ id: "idea", label: ideaLabel }, ...groups.flatMap(group => group.prompts)]
    .filter(({ id }) => draft?.ideaNotes[id]?.trim())
    .map(({ id, label }) => label + "\n" + draft?.ideaNotes[id]).join("\n\n");

  return <>
    <StepHeader topic={topic} current="ideas" ids={ids} clock={running ? clock : undefined} onNavigate={flush}>
      <EssayLine parts={parts} total={description(total)} phoneTotal={false} onNavigate={flush} />
    </StepHeader>
    <main className={css.page}>
      <StepIntro title="Generate ideas">
        No ideas yet? Do not wait for a perfect one. Answer these small questions in short notes, then send your best ideas to a paragraph.
      </StepIntro>
      <div className={css.panels}>
        <QuestionPanel prompt={question.prompt} fold />
        {draft && <IdeaField value={idea} change={value => change(previous => setNote(previous, "idea", value))} />}
      </div>
      {draft && <Groups groups={groups} type={question.type} draft={draft} change={change} />}
      <SaveStatus status={status} item="ideas" text={notes} />
      <StepBar status={total ? description(total) + " sent" : "No ideas sent yet"}>
        <Link className={button.button + " " + button.primary} href={planHref} onNavigate={flush}>Next: Plan</Link>
      </StepBar>
    </main>
  </>;
}
