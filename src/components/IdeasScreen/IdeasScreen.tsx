"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ideaLines, noteTarget, sendNote, setNote, type BodyIndex } from "@/lib/plan/ideas";
import { planSlots } from "@/lib/plan/text";
import { practiceHref, type StepIds } from "@/lib/steps";
import type { IdeaPromptGroup, Question } from "@/types/content";
import type { Draft } from "@/types/draft";
import { Button } from "../Button/Button";
import button from "../Button/Button.module.css";
import { EssayLine, segments } from "../EssayLine/EssayLine";
import { SaveStatus } from "../SaveStatus/SaveStatus";
import { StepHeader, useTimer } from "../StepHeader/StepHeader";
import { TextField } from "../TextField/TextField";
import { useDraft } from "../useDraft";
import css from "./IdeasScreen.module.css";

const ideaLabel = "What is the idea in this question?";
const indices = [0, 1] as const;

function NoteField({ id, label, value, target, change, send }: {
  id: string; label: string; value: string; target: BodyIndex | null;
  change: (value: string) => void; send: (target: BodyIndex | null) => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [empty, setEmpty] = useState(false);

  function toggle(index: BodyIndex) {
    if (!value.trim()) {
      setEmpty(true);
      field.current?.focus();
      return;
    }
    send(target === index ? null : index);
  }

  return <div className={css.note}>
    <TextField id={id} label={label} rows={2} value={value} ref={field}
      marker={target === null ? undefined : target + 1}
      onChange={event => {
        const next = event.target.value;
        if (next.trim()) setEmpty(false);
        change(next);
      }} />
    <div className={css.targets}>
      {indices.map(index => <Button key={index} data-body={index + 1} aria-pressed={target === index}
        aria-label={"Send to Body " + (index + 1) + ": " + label} onClick={() => toggle(index)}>
        {target === index && "In "}Body {index + 1}
      </Button>)}
    </div>
    {empty && <p role="status" className={css.empty}>Write an idea first.</p>}
  </div>;
}

function PromptGroup({ group, initialOpen, draft, change }: {
  group: IdeaPromptGroup; initialOpen: boolean; draft: Draft;
  change: (patch: (draft: Draft) => Draft) => void;
}) {
  const [open, setOpen] = useState(initialOpen);
  return <details className={css.group} open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary><h3>{group.title}</h3></summary>
    <p>{group.intro}</p>
    <details className={css.example}>
      <summary>See an example: free education</summary>
      <dl>{group.prompts.map(({ id, label, example }) => <div key={id}>
        <dt>{label}</dt><dd>{example}</dd>
      </div>)}</dl>
    </details>
    {group.prompts.map(({ id, label }) =>
      <NoteField key={id} id={id} label={label} value={draft.ideaNotes[id] ?? ""} target={noteTarget(draft, id)}
        change={value => change(previous => setNote(previous, id, value))}
        send={target => change(previous => sendNote(previous, id, target))} />)}
  </details>;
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
    return { ...part, detail: count === undefined ? "" : description(count), badge: count?.toString(), href: planHref + "#" + planSlots[index] };
  });
  const idea = draft?.ideaNotes.idea ?? "";
  const notes = [{ id: "idea", label: ideaLabel }, ...groups.flatMap(group => group.prompts)]
    .filter(({ id }) => draft?.ideaNotes[id]?.trim())
    .map(({ id, label }) => label + "\n" + draft?.ideaNotes[id]).join("\n\n");
  const preferred = question.type === "problem-solution" ? "perspectives" : "personal";

  return <>
    <StepHeader topic={topic} current="ideas" ids={ids} clock={running ? clock : undefined} onNavigate={flush}>
      <EssayLine parts={parts} total={description(total)} onNavigate={flush} />
    </StepHeader>
    <main className={css.page}>
      <h1>{question.prompt}</h1>
      <section className={css.content} aria-labelledby="ideas-heading">
        <h2 id="ideas-heading">Generate ideas</h2>
        <p>No ideas yet? Do not wait for a perfect one. Answer these small questions in short notes, then send your best ideas to a paragraph.</p>
        <div className={css.note}>
          <TextField id="idea" label={ideaLabel} placeholder="For example: free education" rows={2}
            value={idea} readOnly={!draft} onChange={event => {
              const value = event.target.value;
              change(previous => setNote(previous, "idea", value));
            }} />
        </div>
        {draft && groups.map(group => <PromptGroup key={group.id} group={group} draft={draft} change={change}
          initialOpen={group.id === preferred || group.prompts.some(({ id }) => draft.ideaNotes[id]?.trim())} />)}
      </section>
      <SaveStatus status={status} item="ideas" text={notes} />
      <div className={css.next}>
        <Link className={button.button + " " + button.primary} href={planHref} onNavigate={flush}>Next: Plan</Link>
      </div>
    </main>
  </>;
}
