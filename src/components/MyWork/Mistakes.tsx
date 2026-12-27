"use client";

import Link from "next/link";
import { practiceHref } from "@/lib/steps";
import type { MyWorkData } from "@/server/student-profile";
import { Fold } from "../Fold/Fold";
import { RuleExamples } from "../StudentProfile/Details";
import { essayCount } from "../StudentProfile/WorkList";
import { When } from "../When/When";
import { mistakeRows } from "./view";
import css from "./MyWork.module.css";

export function Mistakes({ mistakes, linked, open, onToggle }: {
  mistakes: MyWorkData["mistakes"]; /** Questions the student can still open. */ linked: Set<string>;
  open: string | null; onToggle: (key: string | null) => void;
}) {
  const rows = mistakeRows(mistakes);
  const href = (questionId: string) => linked.has(questionId) ? practiceHref("check", questionId) : undefined;
  const source = (work: MyWorkData["mistakes"]["repeats"][number]["uses"][number]["work"], extra?: string) => {
    const text = <>{work.title}, <When iso={work.date} day />{extra}</>;
    const to = href(work.questionId);
    return to ? <Link className={css.source} href={to} prefetch={false}>{text}</Link>
      : <span className={css.source}>{text}</span>;
  };

  return <>
    {mistakes.analyzed > 0 && <p className={css.note}>
      Found automatically in {essayCount(mistakes.analyzed)}. It does not find everything.
    </p>}
    {rows.length === 0 && <p>{mistakes.analyzed ? "Nothing found yet." : "No essays yet."}</p>}
    {rows.map((row, index) => {
      const shown = open === row.key;
      return <Fold key={row.key} id={"mistake-" + index} title={row.title}
        sub={"rule" in row ? row.rule.marks.join(", ")
          : "repeat" in row ? "up to " + row.repeat.maximum + " times in one essay"
          : "in " + row.issue.works.length + " of " + essayCount(mistakes.task1Count)}
        note={<span className={css.count}>{"rule" in row ? row.rule.examples.length
          : essayCount("repeat" in row ? row.repeat.uses.length : row.issue.works.length)}</span>}
        open={shown} onToggle={() => onToggle(shown ? null : row.key)}>
        {"rule" in row ? <RuleExamples examples={row.rule.examples} href={href} />
          : "repeat" in row ? <>
            <p className={css.note}>Three times or more in one essay. Words from the question are not counted.</p>
            <ul className={css.sources}>{row.repeat.uses.map(({ work, count }) =>
              <li key={work.questionId}>{source(work, " · " + count + " times")}</li>)}</ul>
          </> : <ul className={css.sources}>{row.issue.works.map(work => <li key={work.questionId}>{source(work)}</li>)}</ul>}
      </Fold>;
    })}
  </>;
}
