"use client";

import Link from "next/link";
import { useState } from "react";
import { flushSync } from "react-dom";
import { practiceHref, stepsOf, type StepIds } from "@/lib/steps";
import { firstEmpty, taskOf, taskState } from "@/lib/tasks";
import { questionText } from "@/lib/taskText";
import type { Question, Task1 } from "@/types/content";
import type { Draft } from "@/types/draft";
import button from "../Button/Button.module.css";
import { QuestionPanel } from "../QuestionPanel/QuestionPanel";
import { StepBar } from "../StepBar/StepBar";
import { StepIntro } from "../StepIntro/StepIntro";
import { TaskNumber, TextField } from "../TextField/TextField";
import { SaveStatus } from "../SaveStatus/SaveStatus";
import { StepHeader, useTimer } from "../StepHeader/StepHeader";
import { useDraft } from "../useDraft";
import { ChartFold, ChartPage } from "../Visual/ChartPage";
import css from "./QuestionScreen.module.css";

type Field = ReturnType<typeof questionText>["fields"][number];

function AnalysisField({ number, field, analysis, example, open, choose, change }: {
  number: number; field: Field; analysis?: Draft["analysis"]; example?: string;
  open: boolean; choose: (row: HTMLElement) => void; change: (value: string) => void;
}) {
  const { id, label, hint, placeholder, rows, exampleLabel } = field;
  const [show, setShow] = useState(false);
  const value = analysis?.[id] ?? "";
  const filled = !!value.trim();

  return <div className={css.field} data-open={open}>
    {!open && <button type="button" className={css.row} aria-expanded={false} aria-controls={id + "-body"}
      onClick={event => choose(event.currentTarget)}>
      <TaskNumber number={number} state={taskState(open, filled)} />
      <span className={css.summary}>
        <span className={filled ? css.rowCaption : css.rowTitle}>{label}</span>
        {filled && <span className={css.answer}>{value}</span>}
      </span>
      <svg aria-hidden width="16" height="16" viewBox="0 0 16 16"><path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
    </button>}
    <div id={id + "-body"} hidden={!open}>
      <TextField number={number} state="now" id={id} label={label} hint={hint} rows={rows} value={value} placeholder={placeholder}
        readOnly={!analysis} onChange={event => change(event.target.value)} />
      {example && <>
        <button type="button" className={css.exampleToggle} aria-expanded={show} aria-controls={id + "-example"}
          onClick={() => setShow(!show)}>{show ? "Hide example" : "Show example"}</button>
        <div className={css.example} id={id + "-example"} hidden={!show}>
          <p>{exampleLabel}</p>
          <blockquote>{example}</blockquote>
        </div>
      </>}
    </div>
  </div>;
}

type Props = {
  topic: string; ids: StepIds; question: Pick<Question, "prompt" | "example">; number: number; total: number;
  alternatives: Pick<Question, "id" | "prompt">[];
  /** The Task 1 drawing. */
  chart?: Task1;
};

export function QuestionScreen({ topic, ids, question, number, total, alternatives, chart }: Props) {
  const { title, intro, fields } = questionText(chart?.kind);
  const nextStep = stepsOf(taskOf(ids.questionId))[2]![1];
  const { draft, change, flush, status } = useDraft(ids.questionId);
  const { running, clock } = useTimer(taskOf(ids.questionId), draft?.timer, timer => {
    change(previous => ({ ...previous, timer }));
    flush();
  });
  const [choosing, setChoosing] = useState(false);
  const analysis = draft?.analysis;
  const answers = fields.map(({ id, label }) => `${label}: ${analysis?.[id] ?? ""}`).join("\n\n");
  const done = fields.filter(({ id }) => analysis?.[id].trim()).length;
  // Chosen once, when the draft is read: typing must not fold anything.
  const [open, setOpen] = useState<number>();
  if (open === undefined && analysis) setOpen(firstEmpty(fields.map(({ id }) => analysis[id])));

  function choose(index: number, row: HTMLElement) {
    const top = row.getBoundingClientRect().top;
    const box = row.parentElement!;
    flushSync(() => setOpen(index));
    window.scrollBy({ top: box.getBoundingClientRect().top - top, behavior: "instant" });
    document.getElementById(fields[index]!.id)?.focus({ preventScroll: true });
  }

  return <>
    <StepHeader topic={topic} current="question" ids={ids} clock={running ? clock : undefined} onNavigate={flush} />
    <ChartPage chart={chart} className={css.page}>
      <StepIntro title={title}>{intro}</StepIntro>
      <div className={css.question}>
        <QuestionPanel prompt={question.prompt} caption={total > 1 ? `Question ${number} of ${total}` : "Question"}>
          {!!alternatives.length && <>
            <button type="button" className={css.another} aria-expanded={choosing} aria-controls="other-questions"
              onClick={() => setChoosing(!choosing)}>Choose another question</button>
            <ul id="other-questions" className={css.others} hidden={!choosing}>
              {alternatives.map(({ id, prompt }) =>
                <li key={id}><Link href={practiceHref("question", id)} onNavigate={flush}>{prompt}</Link></li>)}
            </ul>
          </>}
        </QuestionPanel>
      </div>
      <ChartFold chart={chart} defaultOpen />
      <div className={css.tasks}>
        {fields.map((field, index) => <AnalysisField key={field.id} number={index + 1} field={field}
          analysis={analysis} example={question.example?.[field.id]} open={open === index}
          choose={row => choose(index, row)} change={value => {
            change(previous => ({ ...previous, analysis: { ...previous.analysis, [field.id]: value } }));
          }} />)}
      </div>
      <SaveStatus status={status} item="answers" text={answers} />
      <StepBar status={`${done} of ${fields.length} done`}>
        <Link className={button.button + " " + button.primary} href={practiceHref("ideas", ids.questionId)}
          onNavigate={flush}>Next: {nextStep}</Link>
      </StepBar>
    </ChartPage>
  </>;
}
