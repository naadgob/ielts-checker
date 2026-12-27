"use client";

import Link from "next/link";
import { useState } from "react";
import { countWords } from "@/lib/essay/words";
import { myEssays, type EssayQuestion } from "@/lib/storage/my-essays";
import { taskOf } from "@/lib/tasks";
import type { Submission } from "@/types/submission";
import { Fold } from "../Fold/Fold";
import { When } from "../When/When";
import { useDraftList } from "../useDraftList";
import css from "./MyEssays.module.css";

function History({ questionId, items }: { questionId: string; items: Submission[] }) {
  const [open, setOpen] = useState(false);
  return <div className={css.history}>
    <Fold id={"history-" + questionId} title="Submitted essays" open={open} onToggle={() => setOpen(!open)}
      note={<span className={css.note}>{items.length}</span>}>
      <ol className={css.copies}>
        {items.map(item => <li key={item.id} className={css.copy}>
          <p className={css.note}><When iso={item.submittedAt} /> · {countWords(item.essay)} words</p>
          <p className={css.prompt}>{item.question}</p>
          <div className={css.essay}>{item.essay.split("\n").filter(line => line.trim()).map((line, index) => <p key={index}>{line}</p>)}</div>
        </li>)}
      </ol>
    </Fold>
  </div>;
}

const steps = { question: "Question", ideas: "Ideas", plan: "Plan", write: "Write" };

export function MyEssays({ questions, submissions }: { questions: EssayQuestion[]; submissions: Submission[] }) {
  const drafts = useDraftList();
  const entries = myEssays(drafts ?? [], submissions, questions);
  return <main className={css.page} aria-busy={drafts === null}>
    {entries.length === 0 && drafts && <p>No essays yet. Choose a topic to start.</p>}
    <ul className={css.list}>
      {entries.map(entry => {
        const details = <>
          <span><strong>{taskOf(entry.questionId) === 1 ? "Task 1: " : ""}{entry.topic}</strong>
            <span className={css.preview}>{entry.prompt}</span></span>
          <span className={css.status}>
            {entry.words ? `${entry.words} ${entry.words === 1 ? "word" : "words"}` : "Stopped at " + steps[entry.step]}
            {entry.status && <span>{entry.status}</span>}
          </span>
        </>;
        return <li key={entry.questionId} className={css.entry}>
          {entry.href ? <Link className={css.row} href={entry.href}>{details}</Link> : <div className={css.row}>{details}</div>}
          {entry.submissions.length > 0 && <History questionId={entry.questionId} items={entry.submissions} />}
        </li>;
      })}
    </ul>
  </main>;
}
