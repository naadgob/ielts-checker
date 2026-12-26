"use client";

import Link from "next/link";
import { useState } from "react";
import { practiceHref, type StepIds } from "@/lib/steps";
import type { Question } from "@/types/content";
import type { Draft } from "@/types/draft";
import button from "../Button/Button.module.css";
import { QuestionPanel } from "../QuestionPanel/QuestionPanel";
import { StepBar } from "../StepBar/StepBar";
import { StepIntro } from "../StepIntro/StepIntro";
import { TextField } from "../TextField/TextField";
import { SaveStatus } from "../SaveStatus/SaveStatus";
import { StepHeader, useTimer } from "../StepHeader/StepHeader";
import { useDraft } from "../useDraft";
import css from "./QuestionScreen.module.css";

const fields = [
  { id: "subject", label: "General topic", hint: "What is the question about, in two or three words?",
    placeholder: "For example: clothing", rows: 1, exampleLabel: "Example" },
  { id: "keyIssue", label: "Key issue", hint: "What exactly about this topic? What is it not asking?",
    placeholder: "The question is about …, not about …", rows: 2, exampleLabel: "Example" },
  { id: "position", label: "Your position", hint: "Your clear answer to the question, in one sentence",
    placeholder: "I believe that …", rows: 2, exampleLabel: "One possible position" },
] as const;

type Field = typeof fields[number];

function AnalysisField({ number, field, analysis, example, change }: {
  number: number; field: Field; analysis?: Draft["analysis"]; example: string; change: (value: string) => void;
}) {
  const { id, label, hint, placeholder, rows, exampleLabel } = field;
  const [show, setShow] = useState(false);
  const value = analysis?.[id] ?? "";

  return <div className={css.field}>
    <TextField number={number} id={id} label={label} hint={hint} rows={rows} value={value} placeholder={placeholder}
      readOnly={!analysis} onChange={event => change(event.target.value)} />
    <button type="button" className={css.exampleToggle} aria-expanded={show} aria-controls={id + "-example"}
      onClick={() => setShow(!show)}>{show ? "Hide example" : "Show example"}</button>
    <div className={css.example} id={id + "-example"} hidden={!show}>
      <p>{exampleLabel}</p>
      <blockquote>{example}</blockquote>
    </div>
  </div>;
}

type Props = {
  topic: string; ids: StepIds; question: Question; number: number; total: number;
  alternatives: Pick<Question, "id" | "prompt">[];
};

export function QuestionScreen({ topic, ids, question, number, total, alternatives }: Props) {
  const { draft, change, flush, status } = useDraft(ids.questionId);
  const { running, clock } = useTimer(draft?.timer, timer => {
    change(previous => ({ ...previous, timer }));
    flush();
  });
  const [choosing, setChoosing] = useState(false);
  const analysis = draft?.analysis;
  const answers = fields.map(({ id, label }) => `${label}: ${analysis?.[id] ?? ""}`).join("\n\n");
  const done = fields.filter(({ id }) => analysis?.[id].trim()).length;

  return <>
    <StepHeader topic={topic} current="question" ids={ids} clock={running ? clock : undefined} onNavigate={flush} />
    <main className={css.page}>
      <StepIntro title="Analyse the question">
        Before you write, be sure what the question is really asking. Most off-topic essays go wrong here.
      </StepIntro>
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
      {fields.map((field, index) => <AnalysisField key={field.id} number={index + 1} field={field}
        analysis={analysis} example={question.example[field.id]} change={value => {
          change(previous => ({ ...previous, analysis: { ...previous.analysis, [field.id]: value } }));
        }} />)}
      <SaveStatus status={status} item="answers" text={answers} />
      <StepBar status={`${done} of ${fields.length} done`}>
        <Link className={button.button + " " + button.primary} href={practiceHref("ideas", ids.questionId)}
          onNavigate={flush}>Next: Ideas</Link>
      </StepBar>
    </main>
  </>;
}
