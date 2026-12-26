"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { focusSentence, roleDetails, roleQuestions } from "@/lib/plan/roles";
import { planLabels, planProgress, planSlots, planText } from "@/lib/plan/text";
import { practiceHref, type StepIds } from "@/lib/steps";
import type { Question, Topic } from "@/types/content";
import { paragraphRoles, type BodyParagraphPlan, type Draft } from "@/types/draft";
import { EssayLine, segments } from "../EssayLine/EssayLine";
import { QuestionPanel } from "../QuestionPanel/QuestionPanel";
import { SaveStatus } from "../SaveStatus/SaveStatus";
import { StepBar } from "../StepBar/StepBar";
import { StepIntro } from "../StepIntro/StepIntro";
import { StepHeader, useTimer } from "../StepHeader/StepHeader";
import { TextField } from "../TextField/TextField";
import { useDraft } from "../useDraft";
import button from "../Button/Button.module.css";
import css from "./PlanScreen.module.css";

const peel = [
  ["topicSentence", "Topic sentence", "One important point is that …"],
  ["explanation", "Explain", "This is because …"],
  ["example", "Example", "For example, …"],
  ["link", "Link back", "Therefore, …"],
] as const;

type Props = { topic: string; ids: StepIds; question: Question; model: Topic["modelParagraph"] };
type State = ReturnType<typeof useDraft>;
type Slot = typeof planSlots[number];

function BodyFields({ body, slot, question, ideasHref, flush, update }: {
  body: BodyParagraphPlan; slot: Slot; question: Question; ideasHref: string;
  flush: State["flush"]; update: (patch: Partial<BodyParagraphPlan>) => void;
}) {
  const role = body.role && paragraphRoles[question.type].includes(body.role) ? body.role : null;
  const sentence = focusSentence(role, body.about);
  return <>
    <TextField id={slot + "-about"} label="What is this paragraph about?" placeholder="For example: wearing Western style"
      rows={2} value={body.about} onChange={event => update({ about: event.target.value })} />
    <fieldset className={css.roles}>
      <legend>{roleQuestions[question.type]}</legend>
      <div>
        {paragraphRoles[question.type].map(option => <label key={option} className={css.role}>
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
    </fieldset>
    <TextField id={slot + "-ideas"} label="Ideas for this paragraph"
      hint="Choose one or two. Delete any idea that belongs to the other paragraph."
      placeholder="Your notes from the Ideas step appear here" rows={2}
      value={body.ideas} onChange={event => update({ ideas: event.target.value })} />
    {!body.ideas.trim() && <Link href={ideasHref} onNavigate={flush}>Get ideas</Link>}
    <div className={css.peel}>
      {sentence && <p className={css.focus}>{sentence}</p>}
      {peel.map(([key, label, placeholder], index) =>
        <TextField key={key} number={index + 1} compact id={slot + "-" + key} label={label} rows={2} value={body[key]}
          placeholder={key === "topicSentence" && role ? roleDetails[role][2] : placeholder}
          onChange={event => update({ [key]: event.target.value })} />)}
    </div>
  </>;
}

function LoadedPlan({ topic, ids, question, model, draft, change, flush, status }: Props & State & { draft: Draft }) {
  const { plan, analysis } = draft;
  const progress = planProgress(plan);
  const [open, setOpen] = useState(() => Math.max(0, progress.findIndex(value => value < 1)));
  const [current, setCurrent] = useState<number>();
  const [pending, setPending] = useState<number>();
  const { running, clock } = useTimer(draft.timer, timer => {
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
      const index = planSlots.findIndex(slot => "#" + slot === location.hash);
      if (index >= 0) jump(index);
    }
    followHash();
    window.addEventListener("hashchange", followHash);
    return () => window.removeEventListener("hashchange", followHash);
  }, []);

  useEffect(() => {
    if (pending === undefined) return;
    const section = document.getElementById(planSlots[pending]!);
    const heading = matchMedia("(width < 700px)").matches ? section?.querySelector("h3 button") : section?.querySelector("h3");
    section?.scrollIntoView({ block: "start" });
    if (heading instanceof HTMLElement) heading.focus({ preventScroll: true });
    setPending(undefined);
  }, [pending]);

  const total = progress.filter(value => value === 1).length;
  const counts = progress.map((fill, index) => {
    const fields = index === 1 || index === 2 ? 4 : 2;
    return fill * fields + " of " + fields;
  });
  const parts = segments([]).map((part, index) =>
    ({ ...part, label: planLabels[planSlots[index]!], fill: progress[index] ?? 0, detail: counts[index] + " parts" }));
  const summaries = [
    plan.introduction.paraphrase,
    plan.body[0].topicSentence || plan.body[0].about,
    plan.body[1].topicSentence || plan.body[1].about,
    plan.conclusion.summary,
  ];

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

  return <>
    <StepHeader topic={topic} current="plan" ids={ids} clock={running ? clock : undefined} onNavigate={flush}>
      <EssayLine parts={parts} total={total + " of 4 planned"} current={current} jump={jump} />
    </StepHeader>
    <main className={css.page}>
      <StepIntro title="Plan your essay">
        Each body paragraph has one job.{["opinion", "advantages", "development"].includes(question.type)
          && " If it is about the positive side, everything in it stays on the positive side."}
      </StepIntro>
      <div className={css.question}><QuestionPanel prompt={question.prompt} fold /></div>
      {planSlots.map((slot, index) => {
        const bodyIndex = slot === "body-1" ? 0 : 1;
        return <div key={slot}>
          {slot === "body-1" && <details className={css.model}>
            <summary>See a model body paragraph</summary>
            <dl>{peel.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{model[key]}</dd></div>)}</dl>
          </details>}
          <section id={slot} data-open={open === index} data-slot={slot} className={css.block}
            onFocus={() => setCurrent(index)} onBlur={event => {
              if (!event.currentTarget.contains(event.relatedTarget)) setCurrent(undefined);
            }}>
            <h3 tabIndex={-1}>
              <span className={css.title}>{planLabels[slot]}<span className={css.count}>{counts[index]}</span></span>
              <button type="button" aria-expanded={open === index} aria-controls={slot + "-fields"}
                onClick={() => open === index ? setOpen(-1) : jump(index)}>
                <span>{planLabels[slot]}</span><span className={css.count}>{counts[index]}</span>
                <svg aria-hidden width="16" height="16" viewBox="0 0 16 16"><path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
              </button>
            </h3>
            {summaries[index]?.trim() && <p className={css.summary}>{summaries[index]}</p>}
            <div id={slot + "-fields"} className={css.fields}>
              {slot === "intro" ? <>
                <TextField id="paraphrase" label="Say the question in your own words" placeholder="These days, …"
                  rows={2} value={plan.introduction.paraphrase} onChange={event => updateIntro({ paraphrase: event.target.value })} />
                <TextField id="position" label="Give your position" placeholder="In my view, …" rows={2}
                  value={plan.introduction.position} onChange={event => updateIntro({ position: event.target.value })} />
                {!plan.introduction.position.trim() && analysis.position.trim() && <div className={css.usePosition}>
                  <p>From Question: {analysis.position}</p>
                  <button type="button" onClick={() => {
                    updateIntro({ position: analysis.position });
                    document.getElementById("position")?.focus();
                  }}>Use it</button>
                </div>}
              </> : slot === "conclusion" ? <>
                <TextField id="summary" label="Your main ideas" hint="Repeat them briefly in different words. Add nothing new."
                  placeholder="In conclusion, …" rows={2} value={plan.conclusion.summary}
                  onChange={event => updateConclusion({ summary: event.target.value })} />
                <TextField id="answer" label="Your answer to the question" hint="It must match your position in the introduction."
                  placeholder="Overall, …" rows={2} value={plan.conclusion.answer}
                  onChange={event => updateConclusion({ answer: event.target.value })} />
              </> : <BodyFields body={plan.body[bodyIndex]} slot={slot} question={question}
                ideasHref={practiceHref("ideas", ids.questionId)} flush={flush} update={patch => updateBody(bodyIndex, patch)} />}
            </div>
          </section>
        </div>;
      })}
      <SaveStatus status={status} item="plan" text={planText(plan).text} />
      <StepBar>
        <Link className={button.button + " " + button.primary}
          href={practiceHref("write", ids.questionId)} onNavigate={flush}>Next: Write</Link>
      </StepBar>
    </main>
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
