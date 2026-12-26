"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ideaLines, noteTarget, sendNote, setNote, startIdeas, type BodyIndex } from "@/lib/plan/ideas";
import { shapes } from "@/lib/plan/shape";
import { practiceHref, stepsOf, type StepIds } from "@/lib/steps";
import { taskOf, taskState } from "@/lib/tasks";
import { ideasText } from "@/lib/taskText";
import type { IdeaPromptGroup, Question, Task1 } from "@/types/content";
import type { Draft } from "@/types/draft";
import { Button } from "../Button/Button";
import button from "../Button/Button.module.css";
import { EssayLine, segments } from "../EssayLine/EssayLine";
import { QuestionPanel } from "../QuestionPanel/QuestionPanel";
import { SaveStatus } from "../SaveStatus/SaveStatus";
import { StepBar } from "../StepBar/StepBar";
import { StepHeader, useTimer } from "../StepHeader/StepHeader";
import { StepIntro } from "../StepIntro/StepIntro";
import { Tabs, TabPanel } from "../Tabs/Tabs";
import { TaskNumber, TextField } from "../TextField/TextField";
import { useDraft } from "../useDraft";
import { ChartFold, ChartPage } from "../Visual/ChartPage";
import css from "./IdeasScreen.module.css";

const ideaLabel = "What is the idea in this question?";
const indices = [0, 1] as const;
const tabNames = { personal: "Start with yourself", perspectives: "Five perspectives" };
type Change = (patch: (draft: Draft) => Draft) => void;
type Words = { names: readonly [string, string]; example: string; empty: string };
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

function PromptItem({ prompt, number, open, value, target, words, toggle, change, send }: {
  prompt: IdeaPromptGroup["prompts"][number]; number: number; open: boolean; value: string; target: BodyIndex | null; words: Words;
  toggle: (row: HTMLElement) => void; change: (value: string) => void; send: (target: BodyIndex | null) => void;
}) {
  const { id, label, example } = prompt;
  const field = useRef<HTMLTextAreaElement>(null);
  const [empty, setEmpty] = useState(false);
  const [showExample, setShowExample] = useState(false);
  const status = target !== null ? words.names[target] : value.trim() ? "Note" : null;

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
        <TaskNumber number={number} state={taskState(open, !!value.trim())} />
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
          aria-label={(target === index ? "In " : "Send to ") + words.names[index] + ": " + label}
          onClick={() => press(index)}>
          {target === index && "In "}{words.names[index]}
        </Button>)}
      </div>
      {empty && <p role="status" className={css.empty}>{words.empty}</p>}
      <button type="button" className={css.textButton} aria-expanded={showExample} aria-controls={id + "-example"}
        onClick={() => setShowExample(!showExample)}>{showExample ? "Hide example" : "Show example"}</button>
      <div id={id + "-example"} className={css.example} hidden={!showExample}>
        <p>{words.example}</p>
        <blockquote>{example}</blockquote>
      </div>
    </div>
  </li>;
}

function Groups({ groups, type, draft, words, change }: {
  groups: IdeaPromptGroup[]; type: Question["type"]; draft: Draft; words: Words; change: Change;
}) {
  const [view, setView] = useState<View>(() => {
    const open: View["open"] = {};
    for (const group of groups) open[group.id] = startIdeas(draft, [group], type).prompt;
    return { tab: startIdeas(draft, groups, type).group, open };
  });

  function toggle(group: IdeaPromptGroup["id"], id: string, row: HTMLElement) {
    const top = row.getBoundingClientRect().top;
    flushSync(() => setView({ ...view, open: { ...view.open, [group]: view.open[group] === id ? null : id } }));
    window.scrollBy({ top: row.getBoundingClientRect().top - top, behavior: "instant" });
  }

  function list(group: IdeaPromptGroup) {
    return <ol className={css.items}>
      {group.prompts.map((prompt, index) => <PromptItem key={prompt.id} prompt={prompt} number={index + 1}
        open={view.open[group.id] === prompt.id} value={draft.ideaNotes[prompt.id] ?? ""}
        target={noteTarget(draft, prompt.id)} words={words} toggle={row => toggle(group.id, prompt.id, row)}
        change={value => change(previous => setNote(previous, prompt.id, value))}
        send={target => change(previous => sendNote(previous, prompt.id, target))} />)}
    </ol>;
  }

  // One set of questions needs no tabs.
  if (groups.length === 1) return <div className={css.tabs}>{list(groups[0]!)}</div>;

  return <>
    <div className={css.tabs}>
      <Tabs label="Question sets" selected={view.tab} onChange={tab => setView({ ...view, tab })}
        tabs={groups.map(group => {
          const notes = group.prompts.filter(({ id }) => draft.ideaNotes[id]?.trim()).length;
          return { id: group.id, label: tabNames[group.id], count: notes || undefined };
        })} />
    </div>
    {groups.map(group => <TabPanel key={group.id} id={group.id} selected={view.tab}>
      <p className={css.intro}>{group.intro}</p>
      {list(group)}
    </TabPanel>)}
  </>;
}

export function IdeasScreen({ topic, ids, question, groups, chart }: {
  topic: string; ids: StepIds; question: Pick<Question, "prompt" | "type">; groups: IdeaPromptGroup[];
  /** The Task 1 drawing. */
  chart?: Task1;
}) {
  const task = taskOf(ids.questionId);
  const copy = ideasText(chart?.kind);
  const { labels, slots } = shapes[task];
  const words: Words = { names: [labels["body-1"], labels["body-2"]], example: copy.example, empty: copy.empty };
  const nextStep = stepsOf(task)[3]![1];
  const { draft, change, flush, status } = useDraft(ids.questionId);
  const { running, clock } = useTimer(task, draft?.timer, timer => {
    change(previous => ({ ...previous, timer }));
    flush();
  });
  const counts = indices.map(index => ideaLines(draft?.plan.body[index].ideas ?? "").length);
  const total = counts.reduce((sum, count) => sum + count, 0);
  const description = (count: number) => count + " " + (count === 1 ? copy.one : copy.many);
  const planHref = practiceHref("plan", ids.questionId);
  const parts = segments([], task).map(part => {
    const count = part.slot === "body-1" ? counts[0] : part.slot === "body-2" ? counts[1] : undefined;
    return { ...part, fill: count ? 1 : 0, detail: count === undefined ? "" : description(count), badge: count?.toString(), href: planHref + "#" + part.slot };
  });
  const idea = draft?.ideaNotes.idea ?? "";
  const notes = [{ id: "idea", label: ideaLabel }, ...groups.flatMap(group => group.prompts)]
    .filter(({ id }) => draft?.ideaNotes[id]?.trim())
    .map(({ id, label }) => label + "\n" + draft?.ideaNotes[id]).join("\n\n");

  return <>
    <StepHeader topic={topic} current="ideas" ids={ids} clock={running ? clock : undefined} onNavigate={flush}>
      <EssayLine parts={parts} total={description(total)} phoneTotal={false} onNavigate={flush} />
    </StepHeader>
    <ChartPage chart={chart} className={css.page}>
      <StepIntro title={copy.title}>{copy.intro}</StepIntro>
      <div className={css.panels}>
        <QuestionPanel prompt={question.prompt} fold />
        {draft && !chart && <IdeaField value={idea} change={value => change(previous => setNote(previous, "idea", value))} />}
      </div>
      <ChartFold chart={chart} />
      {draft && <Groups groups={groups} type={question.type} draft={draft} words={words} change={change} />}
      <SaveStatus status={status} item={copy.many} text={notes} />
      <StepBar status={total ? description(total) + " sent" : "No " + copy.many + " sent yet"}>
        <Link className={button.button + " " + button.primary} href={planHref} onNavigate={flush}>Next: {nextStep}</Link>
      </StepBar>
    </ChartPage>
  </>;
}
