"use client";

import Link from "next/link";
import { useState } from "react";
import { practiceHref, type StepIds } from "@/lib/steps";
import type { Question } from "@/types/content";
import type { Draft } from "@/types/draft";
import { Button } from "../Button/Button";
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

function AnalysisField({ field, analysis, example, change }: {
  field: Field; analysis?: Draft["analysis"]; example: string; change: (value: string) => void;
}) {
  const { id, label, hint, placeholder, rows, exampleLabel } = field;
  const [show, setShow] = useState(false);
  const value = analysis?.[id] ?? "";

  return <div className={css.field}>
    <label htmlFor={id}>{label}</label>
    <p id={id + "-hint"} className={css.hint}>{hint}</p>
    <div className={css.input}>
      <div aria-hidden className={css.mirror}>{value}{" "}</div>
      <textarea id={id} rows={rows} value={value} placeholder={placeholder} readOnly={!analysis}
        aria-describedby={id + "-hint"} onChange={event => change(event.target.value)} />
    </div>
    <button type="button" className={css.exampleToggle} aria-expanded={show} aria-controls={id + "-example"}
      onClick={() => setShow(!show)}>{show ? "Hide example" : "Show example"}</button>
    <div className={css.example} id={id + "-example"} hidden={!show}>
      <p>{exampleLabel}</p>
      <blockquote>{example}</blockquote>
    </div>
  </div>;
}

type Props = { topic: string; ids: StepIds; question: Question; alternatives: Pick<Question, "id" | "prompt">[] };

export function QuestionScreen({ topic, ids, question, alternatives }: Props) {
  const { draft, hadDraft, change, flush, status } = useDraft(ids.questionId);
  const [notice, setNotice] = useState(false);
  const { running, clock } = useTimer(draft?.timer, timer => {
    change(previous => ({ ...previous, timer }));
    flush();
  });
  const analysis = draft?.analysis;
  const answers = fields.map(({ id, label }) => `${label}: ${analysis?.[id] ?? ""}`).join("\n\n");

  return <>
    <StepHeader topic={topic} current="question" ids={ids} clock={running ? clock : undefined} onNavigate={flush} />
    <main className={css.page}>
      <h1>{question.prompt}</h1>
      {!!alternatives.length && <details className={css.questions} open={hadDraft === false}>
        <summary>Choose another question ({alternatives.length} more)</summary>
        <ul>{alternatives.map(({ id, prompt }) =>
          <li key={id}><Link href={practiceHref("question", id)} onNavigate={flush}>{prompt}</Link></li>)}</ul>
      </details>}
      <section className={css.analysis} aria-labelledby="analysis-heading">
        <h2 id="analysis-heading">Analyse the question</h2>
        <p>Before you write, be sure what the question is really asking. Most off-topic essays go wrong here.</p>
        {fields.map(field => <AnalysisField key={field.id} field={field}
          analysis={analysis} example={question.example[field.id]} change={value => {
            change(previous => ({ ...previous, analysis: { ...previous.analysis, [field.id]: value } }));
          }} />)}
      </section>
      <SaveStatus status={status} item="answers" text={answers} />
      <div className={css.next}>
        <Button primary onClick={() => setNotice(true)}>Next: Ideas</Button>
        <Link href={practiceHref("write", ids.questionId)} onNavigate={flush}>Go to Write</Link>
      </div>
      {notice && <p className={css.notice} role="status">Ideas is not ready yet.</p>}
    </main>
  </>;
}
