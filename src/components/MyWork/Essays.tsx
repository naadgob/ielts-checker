"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { countWords } from "@/lib/essay/words";
import { formatBand } from "@/lib/review/criteria";
import { practiceHref, resultHref } from "@/lib/steps";
import { createBrowserDraftStore } from "@/lib/storage";
import type { EssayEntry } from "@/lib/storage/my-essays";
import { newAttempt } from "@/lib/storage/new-attempt";
import { submissionText } from "@/lib/submissions";
import type { MyWorkData } from "@/server/student-profile";
import button from "../Button/Button.module.css";
import { newAttemptQuestion } from "../CheckScreen/SubmitEssay";
import { Question } from "../ContentEditor/Fields";
import { Fold } from "../Fold/Fold";
import { Prompt } from "../QuestionPanel/QuestionPanel";
import { When } from "../When/When";
import css from "./MyWork.module.css";

type Check = NonNullable<MyWorkData["scores"]>["checks"][number]["review"];

const count = (words: number) => words + (words === 1 ? " word" : " words");

function note(entry: EssayEntry) {
  switch (entry.kind) {
    case "empty": return "Stopped at " + entry.stepName;
    case "short": return entry.words + " of " + entry.target + " words";
    case "ready": return count(entry.words) + " · Not submitted yet";
    case "changed": return "Changed after you submitted it";
    case "new-attempt": return "New attempt";
    case "removed": return "This question was removed.";
    case "submitted": return entry.latest!.reviewedAt
      ? <>Reviewed by your teacher <When iso={entry.latest!.reviewedAt} day /></>
      : "Waiting for your teacher";
  }
}

function Row({ entry, check }: { entry: EssayEntry; check: Check | undefined }) {
  const router = useRouter();
  const [reading, setReading] = useState(false);
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const { questionId, kind, latest, submissions } = entry;
  const write = practiceHref("write", questionId);
  const historyId = "history-" + questionId;
  const earlier = check && submissionText(check.essay) !== submissionText(entry.essay);

  function startAgain() {
    const store = createBrowserDraftStore();
    const draft = store.get(questionId);
    const next = draft && latest ? newAttempt(draft, latest) : draft;
    if (!next || next === draft || !store.save({ ...next, updatedAt: new Date().toISOString() }).ok) {
      setAsking(false);
      setFailed(true);
      return;
    }
    router.push(write);
  }

  // The first action has a frame, the others are underlined.
  const look = (first: boolean) => first ? button.button + " " + css.action : css.link;
  const read = (label: string, first: boolean) => <button type="button" className={look(first)} aria-expanded={reading}
    aria-controls={historyId} onClick={() => setReading(!reading)}>{label}</button>;

  return <>
    {kind !== "submitted" && kind !== "removed" && <p className={css.prompt}><Prompt text={entry.prompt} /></p>}
    {kind === "short" && <p className={css.note}>You last wrote on <When iso={entry.draft!.updatedAt} day />.</p>}
    {entry.group === "submitted" && latest && <p className={css.note}>
      Submitted <When iso={latest.submittedAt} day /> · {count(countWords(latest.essay))}
    </p>}
    {earlier && <p className={css.note}>This band is for an earlier version.</p>}
    <div className={css.actions}>
      {kind === "empty" && <Link className={look(true)} href={entry.resumeHref} prefetch={false}>Continue with {entry.stepName}</Link>}
      {(kind === "short" || kind === "new-attempt") && <Link className={look(true)} href={write} prefetch={false}>Continue writing</Link>}
      {(kind === "ready" || kind === "changed") && <>
        <Link className={look(true)} href={practiceHref("check", questionId)} prefetch={false}>Check and submit</Link>
        <Link className={look(false)} href={write} prefetch={false}>Continue writing</Link>
      </>}
      {kind === "submitted" && check && <Link className={look(true)} href={resultHref(questionId)} prefetch={false}>See my result</Link>}
      {submissions.length > 0 && (entry.group === "submitted"
        ? read("Read my essay", !(kind === "submitted" && check))
        : read("Read submitted essays", false))}
      {kind === "submitted" && entry.draft && !asking && <button type="button" className={look(false)}
        onClick={() => { setFailed(false); setAsking(true); }}>Start a new attempt</button>}
    </div>
    {kind === "submitted" && asking && <Question action="Start again" text={newAttemptQuestion}
      confirm={startAgain} cancel={() => setAsking(false)} />}
    {failed && <p role="alert" className={css.error}>Could not start a new attempt. Your essay is still here.</p>}
    <div id={historyId} hidden={!reading}>
      {reading && <ol className={css.copies}>
        {submissions.map(item => <li key={item.id}>
          <p className={css.note}><When iso={item.submittedAt} /> · {count(countWords(item.essay))}</p>
          <p className={css.prompt}><Prompt text={item.question} /></p>
          <div className={css.essay}>{item.essay.split("\n").filter(line => line.trim()).map((line, index) => <p key={index}>{line}</p>)}</div>
        </li>)}
      </ol>}
    </div>
  </>;
}

export function Essays({ entries, checks }: { entries: EssayEntry[]; checks: Map<string, Check> }) {
  // Undefined until the student presses a row.
  const [picked, setPicked] = useState<string | null>();
  const groups = [
    ["Not finished", entries.filter(entry => entry.group === "unfinished")],
    ["Submitted", entries.filter(entry => entry.group === "submitted")],
  ] as const;
  const open = picked === undefined ? groups[0][1][0]?.questionId ?? null : picked;

  return <>{groups.map(([title, rows]) => rows.length > 0 && <section key={title} className={css.group}>
    <h2>{title}</h2>
    {rows.map(entry => {
      const check = checks.get(entry.questionId);
      const shown = open === entry.questionId;
      return <Fold key={entry.questionId} id={"essay-" + entry.questionId} title={entry.title}
        sub={<>{note(entry)}{entry.submissions.length > 1 && " · " + entry.submissions.length + "\u00a0attempts"}</>}
        note={check && <span className={css.band}><span className="sr-only">Band </span>{formatBand(check.band)}</span>}
        open={shown} onToggle={() => setPicked(shown ? null : entry.questionId)}>
        <Row entry={entry} check={check} />
      </Fold>;
    })}
  </section>)}</>;
}
