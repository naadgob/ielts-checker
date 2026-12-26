"use client";

import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import { focusSentence, knownRole, roleDetails, roleQuestions } from "@/lib/plan/roles";
import { shapes, type PlanSlot } from "@/lib/plan/shape";
import { planProgress, planText } from "@/lib/plan/text";
import { practiceHref, type StepIds } from "@/lib/steps";
import { firstEmpty, taskOf, taskState } from "@/lib/tasks";
import { planCopy, type PlanField } from "@/lib/taskText";
import type { QuestionType, Task1, Topic } from "@/types/content";
import { paragraphRoles, type BodyParagraphPlan, type Draft } from "@/types/draft";
import { EssayLine, segments } from "../EssayLine/EssayLine";
import { QuestionPanel } from "../QuestionPanel/QuestionPanel";
import { SaveStatus } from "../SaveStatus/SaveStatus";
import { StepBar } from "../StepBar/StepBar";
import { StepIntro } from "../StepIntro/StepIntro";
import { StepHeader, useTimer } from "../StepHeader/StepHeader";
import { TextField } from "../TextField/TextField";
import { useDraft } from "../useDraft";
import { ChartFold, ChartPage } from "../Visual/ChartPage";
import button from "../Button/Button.module.css";
import css from "./PlanScreen.module.css";

type Props = {
  topic: string; ids: StepIds; question: { prompt: string; type?: QuestionType }; model: Topic["modelParagraph"];
  /** The Task 1 drawing. */
  chart?: Task1;
};
type State = ReturnType<typeof useDraft>;
type Copy = ReturnType<typeof planCopy>;

function BodyFields({ body, slot, type, text, ideasHref, flush, update }: {
  body: BodyParagraphPlan; slot: PlanSlot; type?: QuestionType; text: Copy["body"]; ideasHref: string;
  flush: State["flush"]; update: (patch: Partial<BodyParagraphPlan>) => void;
}) {
  const role = type ? knownRole(body.role, type) : null;
  // A question without a type has no roles: Task 1.
  const sentence = type && focusSentence(role, body.about);
  const now = firstEmpty(text.steps.map(([key]) => body[key]));
  return <>
    <TextField id={slot + "-about"} label={text.about} placeholder={text.aboutExample}
      rows={2} value={body.about} onChange={event => update({ about: event.target.value })} />
    {type && <fieldset className={css.roles}>
      <legend>{roleQuestions[type]}</legend>
      <div>
        {paragraphRoles[type].map(option => <label key={option} className={css.role}>
          <input className="sr-only" type="radio" name={slot + "-role"} checked={role === option}
            onChange={() => update({ role: option })} />
          <span>{roleDetails[option][0]}</span>
        </label>)}
        {role && <button type="button" className={css.clear}
          onClick={event => {
            const selected = event.currentTarget.parentElement?.querySelector<HTMLInputElement>("input:checked");
            selected?.focus();
            update({ role: null });
          }}>Clear</button>}
      </div>
    </fieldset>}
    <TextField id={slot + "-ideas"} label={text.ideas} hint={text.ideasHint} placeholder={text.ideasExample} rows={2}
      value={body.ideas} onChange={event => update({ ideas: event.target.value })} />
    {!body.ideas.trim() && <Link href={ideasHref} onNavigate={flush}>{text.more}</Link>}
    <div className={css.peel}>
      {sentence && <p className={css.focus}>{sentence}</p>}
      {text.steps.map(([key, label, placeholder], index) =>
        <TextField key={key} number={index + 1} state={taskState(index === now, !!body[key].trim())} compact id={slot + "-" + key} label={label} rows={2} value={body[key]}
          placeholder={key === "topicSentence" && role ? roleDetails[role][2] : placeholder}
          onChange={event => update({ [key]: event.target.value })} />)}
    </div>
  </>;
}

function LoadedPlan({ topic, ids, question, model, chart, draft, change, flush, status }: Props & State & { draft: Draft }) {
  const task = taskOf(ids.questionId);
  const { slots, labels } = shapes[task];
  const text = planCopy(chart?.kind, question.type);
  const { plan, analysis } = draft;
  const progress = planProgress(plan, task);
  const [open, setOpen] = useState(() => Math.max(0, progress.findIndex(value => value < 1)));
  const [current, setCurrent] = useState<number>();
  const [pending, setPending] = useState<number>();
  const { running, clock } = useTimer(task, draft.timer, timer => {
    change(previous => ({ ...previous, timer }));
    flush();
  });

  function jump(index: number) {
    setOpen(index);
    setCurrent(index);
    setPending(index);
  }

  useEffect(() => {
    function followHash() {
      const index = slots.findIndex(slot => "#" + slot === location.hash);
      if (index >= 0) jump(index);
    }
    followHash();
    window.addEventListener("hashchange", followHash);
    return () => window.removeEventListener("hashchange", followHash);
  }, []);

  useEffect(() => {
    if (pending === undefined) return;
    const section = document.getElementById(slots[pending]!);
    const heading = section?.querySelector<HTMLElement>("h3 button");
    section?.scrollIntoView({ block: "start" });
    heading?.focus({ preventScroll: true });
    setPending(undefined);
  }, [pending]);

  const total = progress.filter(value => value === 1).length;
  const sizes = { intro: shapes[task].intro.length, "body-1": shapes[task].body.length, "body-2": shapes[task].body.length, conclusion: 2 };
  const counts = progress.map((fill, index) => Math.round(fill * sizes[slots[index]!]) + " of " + sizes[slots[index]!]);
  const parts = segments([], task).map((part, index) =>
    ({ ...part, label: labels[slots[index]!], fill: progress[index] ?? 0, detail: counts[index] + " parts" }));
  const summaries = {
    intro: plan.introduction.paraphrase,
    "body-1": plan.body[0].topicSentence || plan.body[0].about,
    "body-2": plan.body[1].topicSentence || plan.body[1].about,
    conclusion: plan.conclusion.summary,
  };

  function updateIntro(patch: Partial<Draft["plan"]["introduction"]>) {
    change(previous => ({ ...previous, plan: { ...previous.plan, introduction: { ...previous.plan.introduction, ...patch } } }));
  }

  function updateBody(index: 0 | 1, patch: Partial<BodyParagraphPlan>) {
    change(previous => {
      const body: Draft["plan"]["body"] = [...previous.plan.body];
      body[index] = { ...body[index], ...patch };
      return { ...previous, plan: { ...previous.plan, body } };
    });
  }

  function updateConclusion(patch: Partial<Draft["plan"]["conclusion"]>) {
    change(previous => ({ ...previous, plan: { ...previous.plan, conclusion: { ...previous.plan.conclusion, ...patch } } }));
  }

  function blockFields(fields: PlanField[], values: Partial<Record<PlanField["key"], string>>, update: (key: PlanField["key"], value: string) => void) {
    return fields.map(({ key, label, hint, placeholder, fromQuestion }) => <Fragment key={key}>
      <TextField id={key} label={label} hint={hint} placeholder={placeholder} rows={2} value={values[key] ?? ""}
        onChange={event => update(key, event.target.value)} />
      {fromQuestion && !values[key]?.trim() && analysis.position.trim() && <div className={css.usePosition}>
        <p>From Question: {analysis.position}</p>
        <button type="button" onClick={() => {
          update(key, analysis.position);
          document.getElementById(key)?.focus();
        }}>Use it</button>
      </div>}
    </Fragment>);
  }

  return <>
    <StepHeader topic={topic} current="plan" ids={ids} clock={running ? clock : undefined} onNavigate={flush}>
      <EssayLine parts={parts} total={total + " of 4 planned"} current={current} jump={jump} />
    </StepHeader>
    <ChartPage chart={chart} className={css.page}>
      <StepIntro title="Plan your essay">{text.intro}</StepIntro>
      <div className={css.question}><QuestionPanel prompt={question.prompt} fold /></div>
      <ChartFold chart={chart} />
      {slots.map((slot, index) => {
        const bodyIndex = slot === "body-1" ? 0 : 1;
        return <div key={slot}>
          {slot === "body-1" && model && <details className={css.model}>
            <summary>See a model body paragraph</summary>
            <dl>{text.body.steps.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{model[key]}</dd></div>)}</dl>
          </details>}
          <section id={slot} data-open={open === index} data-slot={slot} className={css.block}
            onFocus={() => setCurrent(index)} onBlur={event => {
              if (!event.currentTarget.contains(event.relatedTarget)) setCurrent(undefined);
            }}>
            <h3>
              <button type="button" aria-expanded={open === index} aria-controls={slot + "-fields"}
                onClick={() => open === index ? setOpen(-1) : jump(index)}>
                <span>{labels[slot]}</span><span className={css.count}>{counts[index]}</span>
                <svg aria-hidden width="16" height="16" viewBox="0 0 16 16"><path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
              </button>
            </h3>
            {summaries[slot]?.trim() && <p className={css.summary}>{summaries[slot]}</p>}
            <div id={slot + "-fields"} className={css.fields}>
              {slot === "intro" ? blockFields(text.fields.intro, plan.introduction, (key, value) => updateIntro({ [key]: value }))
                : slot === "conclusion" ? blockFields(text.fields.conclusion, plan.conclusion, (key, value) => updateConclusion({ [key]: value }))
                : <BodyFields body={plan.body[bodyIndex]} slot={slot} type={question.type} text={text.body}
                  ideasHref={practiceHref("ideas", ids.questionId)} flush={flush} update={patch => updateBody(bodyIndex, patch)} />}
            </div>
          </section>
        </div>;
      })}
      <SaveStatus status={status} item="plan" text={planText(plan, task).text} />
      <StepBar>
        <Link className={button.button + " " + button.primary}
          href={practiceHref("write", ids.questionId)} onNavigate={flush}>Next: Write</Link>
      </StepBar>
    </ChartPage>
  </>;
}

export function PlanScreen(props: Props) {
  const state = useDraft(props.ids.questionId);
  if (state.draft) return <LoadedPlan {...props} {...state} draft={state.draft} />;
  return <>
    <StepHeader topic={props.topic} current="plan" ids={props.ids} />
    <main className={css.page} aria-busy="true"><StepIntro title="Plan your essay" /></main>
  </>;
}
