"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { roleDetails } from "@/lib/plan/roles";
import { formatBand } from "@/lib/review/criteria";
import { shapes } from "@/lib/plan/shape";
import { taskOf } from "@/lib/tasks";
import { analysisNames, planNames } from "@/lib/taskText";
import type { Task1 } from "@/types/content";
import { countWords } from "@/lib/essay/words";
import type { StudentWork as Work } from "@/server/teacher-works";
import { Band } from "../Band/Band";
import { CopyText } from "../CopyText/CopyText";
import { Fold } from "../Fold/Fold";
import { QuestionPanel } from "../QuestionPanel/QuestionPanel";
import { ChartFold } from "../Visual/ChartPage";
import type { Submission } from "@/types/submission";
import { SubmittedLinks } from "./SubmittedLinks";
import { When } from "../When/When";
import css from "./TeacherWorks.module.css";

type Field = readonly [label: string, value: string];
type Props = {
  work: Work; submissions: Submission[]; topic?: string; prompt?: string; ideaPrompts: { id: string; label: string }[];
  /** The Task 1 drawing. */
  chart?: Task1;
};

const words = (count: number) => `${count} ${count === 1 ? "word" : "words"}`;
const written = (fields: Field[]) => fields.filter(([, value]) => value.trim());

function Fields({ fields }: { fields: Field[] }) {
  return <dl className={css.fields}>
    {fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
  </dl>;
}

function Section({ id, title, note, children }: { id: string; title: string; note?: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <Fold id={id} title={title} note={note ? <span className={css.count}>{note}</span> : undefined}
    open={open} onToggle={() => setOpen(!open)}>{children}</Fold>;
}

export function StudentWork({ work, topic, prompt, ideaPrompts, chart, submissions }: Props) {
  const { student, draft, review, phrases, versions } = work;
  const { essay, plan, analysis, ideaNotes } = draft;

  const task = taskOf(draft.questionId);
  const { slots, labels: paragraphNames, intro, body: steps } = shapes[task];
  const names = planNames[task];
  const headings = analysisNames[task];

  const analysisFields = written([
    [headings.subject, analysis.subject], [headings.keyIssue, analysis.keyIssue], [headings.position, analysis.position],
  ]);
  // Notes to questions that are gone from the content stay readable.
  const labels = new Map([...task === 2 ? [["idea", "What is the idea in this question?"] as const] : [],
    ...ideaPrompts.map(({ id, label }) => [id, label] as const)]);
  const ideas = [...new Set([...labels.keys(), ...Object.keys(ideaNotes)])]
    .flatMap(id => ideaNotes[id]?.trim() ? [{ id, label: labels.get(id) ?? "Other idea", value: ideaNotes[id] }] : []);
  const bodyFields = (body: typeof plan.body[number]) => written([
    [names.about, body.about], ["Side", body.role ? roleDetails[body.role][0] : ""], [names.ideas, body.ideas],
    ...steps.map(key => [names[key], body[key]] as const),
  ]);
  const fields = {
    intro: written(intro.map(key => [names[key], plan.introduction[key]] as const)),
    "body-1": bodyFields(plan.body[0]),
    "body-2": bodyFields(plan.body[1]),
    conclusion: written([[names.summary, plan.conclusion.summary], [names.answer, plan.conclusion.answer]]),
  };
  const blocks = slots.map(slot => ({ slot, title: paragraphNames[slot], fields: fields[slot] }))
    .filter(block => block.fields.length);
  const checked = review?.source === "ai" ? review : null;

  return <>
    <Band title={student.name} wide>
      <Link className={css.link} href={"/teacher/students/" + student.id}>Back to the list</Link>
    </Band>
    <main className={css.page}>
      <div className={css.work}>
        <div className={css.head}>
          {topic ? <>
            <h2>{topic}</h2>
            <QuestionPanel prompt={prompt!} />
            <ChartFold chart={chart} always />
          </> : <h2>This question was removed.</h2>}
        </div>

        <section className={css.essay}>
          <h2 className="sr-only">Essay</h2>
          {essay.trim() ? <>
            <div className={css.text}>
              {essay.split("\n").filter(line => line.trim()).map((line, index) => <p key={index}>{line}</p>)}
            </div>
            <p className={css.meta}><span>{words(countWords(essay))}</span> · <span>last change <When iso={draft.updatedAt} /></span></p>
            <CopyText label="Copy essay" fieldLabel="Essay" text={essay} primary />
          </> : <p>{versions.length ? "The essay was erased. See Earlier versions." : "No essay yet."}</p>}
          {checked && <div className={css.result}>
            <p><strong>Estimated band {formatBand(checked.band)}</strong></p>
            {checked.analysis && <p>{checked.analysis.priorities[0]!.how}</p>}
            {checked.essay !== essay && <p>The essay changed after this check.</p>}
          </div>}
        </section>

        <div className={css.side}>
          <SubmittedLinks studentId={student.id} submissions={submissions} />
          {analysisFields.length > 0 && <Section id="analysis" title={task === 1 ? "Task analysis" : "Question analysis"}>
            <Fields fields={analysisFields} />
          </Section>}
          {ideas.length > 0 && <Section id="ideas" title={task === 1 ? "Details" : "Ideas"} note={ideas.length}>
            <dl className={css.fields}>
              {ideas.map(idea => <div key={idea.id}><dt>{idea.label}</dt><dd>{idea.value}</dd></div>)}
            </dl>
          </Section>}
          {blocks.length > 0 && <Section id="plan" title="Plan">
            {blocks.map(block => <div key={block.slot} className={css.block}>
              <h4 data-slot={block.slot}>{block.title}</h4>
              <Fields fields={block.fields} />
            </div>)}
          </Section>}
          {phrases.length > 0 && <Section id="phrases" title="Saved phrases" note={phrases.length}>
            <ul className={css.phrases}>{phrases.map((phrase, index) => <li key={index}><mark>{phrase}</mark></li>)}</ul>
          </Section>}
          {versions.length > 0 && <Section id="versions" title="Earlier versions" note={versions.length}>
            <ul className={css.versions}>
              {versions.map((version, index) => <li key={index}>
                <p className={css.meta}><When iso={version.savedAt} /> · {words(version.words)}</p>
                {version.otherDevice && <p className={css.meta}>From another device</p>}
                <p className={css.old}>{version.essay}</p>
                <CopyText label="Copy" fieldLabel="Earlier version" text={version.essay} />
              </li>)}
            </ul>
          </Section>}
        </div>
      </div>
    </main>
  </>;
}
