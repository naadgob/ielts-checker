"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { formatBand } from "@/lib/review/criteria";
import { myEssays, type EssayQuestion } from "@/lib/storage/my-essays";
import { getResume } from "@/lib/storage/resume";
import { taskOf } from "@/lib/tasks";
import type { MyWorkData } from "@/server/student-profile";
import type { Submission } from "@/types/submission";
import { Places } from "../Band/Band";
import button from "../Button/Button.module.css";
import plaque from "../Plaque.module.css";
import { SignOut } from "../SignOut/SignOut";
import { essayCount } from "../StudentProfile/WorkList";
import { TabPanel, Tabs } from "../Tabs/Tabs";
import { ThemeSwitch } from "../ThemeSwitch/ThemeSwitch";
import { Resume } from "../TopicList/TopicList";
import { useDraftList } from "../useDraftList";
import { Essays } from "./Essays";
import { Mistakes } from "./Mistakes";
import { Scores } from "./Scores";
import { mistakeRows, tabOf, workSummary, type WorkTab } from "./view";
import css from "./MyWork.module.css";

/** Asks the server again after a sync and on return. Not more often than once in five seconds. */
function useServerRefresh() {
  const router = useRouter();
  useEffect(() => {
    let last = 0, timer: ReturnType<typeof setTimeout> | undefined;
    const run = () => {
      timer = undefined;
      // Without a connection the loaded page stays.
      if (!navigator.onLine) return;
      last = Date.now();
      router.refresh();
    };
    const refresh = () => { timer ??= setTimeout(run, Math.max(300, last + 5000 - Date.now())); };
    const events = ["ielts:sync", "ielts:synced", "focus"] as const;
    // "Back" shows the page as it was loaded before.
    refresh();
    for (const event of events) window.addEventListener(event, refresh);
    return () => {
      clearTimeout(timer);
      for (const event of events) window.removeEventListener(event, refresh);
    };
  }, [router]);
}

type Props = {
  student: { id: string; name: string };
  questions: EssayQuestion[];
  submissions: Submission[];
  work: MyWorkData;
};

export function MyWork({ student, questions, submissions, work }: Props) {
  useServerRefresh();
  const drafts = useDraftList();
  const { scores, mistakes, titles } = work;
  const param = useSearchParams().get("tab");
  // Kept here as well: the row of tabs measures the new panel at once.
  const [picked, setPicked] = useState(param);
  const tab = tabOf(picked, !!scores);
  const rows = mistakeRows(mistakes);
  // Undefined until the student presses a row: the first one is open.
  const [openRow, setOpenRow] = useState<string | null>();
  const open = openRow === undefined ? rows[0]?.key ?? null : openRow;
  const [jump, setJump] = useState(0);

  // Null until the browser has been read.
  const entries = drafts && myEssays(drafts, submissions, questions);
  const linked = new Set(questions.map(question => question.questionId));
  // On a new device the drafts come a moment later: that is not "nothing here".
  const empty = entries?.length === 0 && !scores && !work.started.some(id => linked.has(id));
  const checks = new Map(scores?.checks.map(({ review }) => [review.questionId, review]));
  const unfinished = new Set(entries?.filter(entry => entry.group === "unfinished").map(entry => entry.questionId));
  const found = drafts && getResume(drafts.filter(draft => unfinished.has(draft.questionId)),
    questions.map(({ questionId, topic }) => ({
      name: (taskOf(questionId) === 1 ? "Task 1: " : "") + topic, questions: [{ id: questionId }],
    })));
  // A new attempt keeps its plan: the plaque leads where the row does.
  const again = entries?.some(entry => entry.questionId === found?.questionId && entry.kind === "new-attempt");
  const resume = found && again ? { ...found, step: "write" as const } : found;
  const focus = rows[0];
  const latest = scores?.checks[0]?.review, first = scores?.checks.at(-1)?.review;

  function change(next: WorkTab) {
    setPicked(next);
    window.history.replaceState(null, "", next === "essays" ? "/my-work" : "/my-work?tab=" + next);
  }

  useEffect(() => {
    if (!jump) return;
    const row = document.querySelector<HTMLElement>('[aria-controls="mistake-0"]');
    row?.scrollIntoView({ block: "nearest" });
    row?.focus({ preventScroll: true });
  }, [jump]);

  return <main aria-busy={entries === null}>
    <div className={css.cover}>
      <div className={css.column}>
        <h1 className="sr-only">My work</h1>
        <Places current="work" />
        <div className={css.head}>
          {scores ? <div className={css.average}>
            <p className={css.big}>{formatBand(scores.band)}</p>
            <div>
              <h2>Average band</h2>
              <p>Estimated by AI, {essayCount(scores.checks.length)}</p>
              {scores.checks.length > 1 && <p>First {formatBand(first!.band)} · latest {formatBand(latest!.band)}</p>}
            </div>
          </div> : <div>
            <h2>Hi, {student.name}</h2>
            {entries && entries.length > 0 && <p>{workSummary(entries)}</p>}
          </div>}
          {!empty && (focus ? <button type="button" className={plaque.plaque + " " + css.focus} onClick={() => {
            setOpenRow(focus.key);
            change("mistakes");
            setJump(jump + 1);
          }}>
            <span>
              <span className={plaque.caption}>Work on this first</span>
              <strong>{focus.title}</strong>
            </span>
            <svg aria-hidden width="16" height="16" viewBox="0 0 16 16"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
          </button> : resume && <div className={css.resume}><Resume resume={resume} /></div>)}
        </div>
      </div>
    </div>
    <div className={css.page}>
      <div className={css.column}>
        {empty ? <div className={css.empty}>
          <p>Nothing here yet. Choose a topic and write your first essay.</p>
          <Link className={button.button + " " + button.primary + " " + css.action} href="/">Choose a topic</Link>
        </div> : <>
          <Tabs label="My work" selected={tab} onChange={change} tabs={[
            { id: "essays", label: "Essays", count: entries?.length },
            { id: "mistakes", label: "Mistakes", count: rows.length },
            ...(scores ? [{ id: "scores" as const, label: "Scores" }] : []),
          ]} />
          <TabPanel id="essays" selected={tab}>
            {entries && <Essays entries={entries} checks={checks} />}
          </TabPanel>
          <TabPanel id="mistakes" selected={tab}>
            <Mistakes mistakes={mistakes} linked={linked} open={open} onToggle={setOpenRow} />
          </TabPanel>
          {scores && <TabPanel id="scores" selected={tab}>
            <Scores scores={scores} titles={titles} linked={linked} />
          </TabPanel>}
        </>}
        <div className={css.foot}>
          <SignOut id={student.id} name={student.name} />
          <ThemeSwitch />
        </div>
      </div>
    </div>
  </main>;
}
