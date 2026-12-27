import Link from "next/link";
import type { ReactNode } from "react";
import { formatBand } from "@/lib/review/criteria";
import type { Profile } from "@/server/student-profile";
import { Band } from "../Band/Band";
import { When } from "../When/When";
import { EditName } from "./EditName";
import { EssayTabs, MistakeRules, ScoreCriteria } from "./Details";
import { criterionLabels, essayCount, essayHref, WorkList, workCounts } from "./WorkList";
import css from "./StudentProfile.module.css";

export type ProfileTab = "profile" | "scores" | "mistakes" | "essays";
const routes = { scores: "Scores", mistakes: "Mistakes", essays: "Essays" };
const noScores = "No scores yet. They appear when AI has checked an essay.";
const noMistakes = (count: number) => count ? "Nothing found yet." : "No essays yet.";

function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return <div className={css.heading}><h2>{title}</h2>{children}</div>;
}

function Line({ title, description, detail }: { title: string; description: ReactNode; detail: ReactNode }) {
  return <li className={css.row}>
    <span><strong>{title}</strong><span className={css.sub}>{description}</span></span>
    <span className={css.meta}>{detail}</span>
  </li>;
}

function MistakeNote({ count }: { count: number }) {
  return count > 0 && <p className={css.note}>
    Found automatically in {essayCount(count)}. It does not find everything.
  </p>;
}

function Overview({ profile, base }: { profile: Profile; base: string }) {
  const { mistakes, scores, works, student } = profile;
  const count = workCounts(works);
  const focus = [
    ...mistakes.rules.map(rule => ({ key: rule.id, title: rule.title,
      description: rule.marks.join(", "),
      detail: <>{rule.examples.length} {rule.examples.length === 1 ? "time" : "times"}<br />in {essayCount(rule.essays)}</> })),
    ...mistakes.repeats.map(repeat => ({ key: "repeat-" + repeat.word, title: "Repeats “" + repeat.word + "”",
      description: "up to " + repeat.maximum + " times in one essay", detail: "in " + essayCount(repeat.uses.length) })),
    ...mistakes.taskIssues.map(issue => ({ key: issue.id, title: issue.title,
      description: issue.works.map(work => work.title).join(" · "),
      detail: "in " + issue.works.length + " of " + essayCount(mistakes.task1Count) })),
  ].slice(0, 3);

  return <>
    {scores ? <div className={css.criteria} aria-label="Average by criterion">
      {scores.criteria.map(({ id, band }) => <div key={id}><span>{criterionLabels[id]}</span><strong>{formatBand(band)}</strong></div>)}
    </div> : <section><Heading title="Average band" /><p className={css.sub}>{noScores}</p></section>}
    <section>
      <Heading title="What to work on">
        {focus.length > 0 && <Link className={css.link} href={base + "/mistakes"}>All mistakes</Link>}
      </Heading>
      <MistakeNote count={mistakes.analyzed} />
      {focus.length ? <ul className={css.list}>{focus.map(({ key, ...item }) => <Line key={key} {...item} />)}</ul>
        : <p className={css.sub}>{noMistakes(mistakes.analyzed)}</p>}
    </section>
    <section>
      <Heading title="Essays">
        {works.length > 0 && <Link className={css.link} href={base + "/essays"}>All {works.length} {works.length === 1 ? "work" : "works"}</Link>}
      </Heading>
      {works.length > 0 && <p className={css.note}>{count.finished} full length · {count.short} too short · {count.unwritten} not written yet</p>}
      <WorkList id={student.id} works={works.slice(0, 3)} />
    </section>
  </>;
}

function Scores({ profile }: { profile: Profile }) {
  const { scores, student, titles } = profile;
  if (!scores) return <p className={css.sub}>{noScores}</p>;
  return <>
    <p className={css.note}>{scores.byTask.map(({ task, band, count }) =>
      "Task " + task + ": " + formatBand(band) + ", " + essayCount(count)).join(" · ")}</p>
    <ScoreCriteria id={student.id} scores={scores} titles={titles} />
    <section>
      <Heading title="By essay" />
      <ul className={css.list}>
        {scores.checks.map(({ review, changed }) => <li key={review.questionId}>
          <Link className={css.row} href={essayHref(student.id, review.questionId)} prefetch={false}>
            <span>
              <strong>{titles[review.questionId]}</strong>
              <span className={css.note}>{scores.criteria.map(({ id }) => criterionLabels[id] + " " + review.criteria[id].band).join(" · ")}</span>
              {changed && <span className={css.note}>The essay changed after this check.</span>}
            </span>
            <span className={css.meta}><strong className={css.bandNumber}>{formatBand(review.band)}</strong><When iso={review.createdAt} day /></span>
          </Link>
        </li>)}
      </ul>
    </section>
  </>;
}

function Mistakes({ profile }: { profile: Profile }) {
  const { student, mistakes } = profile;
  const { analyzed, rules, repeats, taskIssues, task1Count } = mistakes;
  return <>
    <MistakeNote count={analyzed} />
    {rules.length + repeats.length + taskIssues.length === 0 && <p className={css.sub}>{noMistakes(analyzed)}</p>}
    {rules.length > 0 && <MistakeRules id={student.id} rules={rules} />}
    {repeats.length > 0 && <section>
      <Heading title="Repeated words" />
      <p className={css.note}>Three times or more in one essay. Words from the question are not counted.</p>
      <ul className={css.list}>{repeats.map(({ word, uses }) => <Line key={word} title={word}
        description={uses.map(({ work, count }) => work.title + " " + count).join(" · ")}
        detail={"in " + essayCount(uses.length)} />)}</ul>
    </section>}
    {taskIssues.length > 0 && <section><Heading title="Task 1" />
      <ul className={css.list}>{taskIssues.map(({ id, title, works }) => <Line key={id} title={title}
        description={works.map(work => work.title).join(" · ")}
        detail={"in " + works.length + " of " + essayCount(task1Count)} />)}</ul>
    </section>}
  </>;
}

export function StudentProfile({ profile, tab }: { profile: Profile; tab: ProfileTab }) {
  const { student, scores, works } = profile;
  const base = "/teacher/students/" + student.id;
  const overview = tab === "profile";
  return <>
    <Band title={overview ? student.name : routes[tab]}>
      <Link className={css.link} href={overview ? "/teacher" : base}>{overview ? "Students" : student.name}</Link>
    </Band>
    <main>
      {(overview || tab === "scores") && scores && <div className={css.hero}>
        <div className={css.heroInner}>
          <p className={css.big}>{formatBand(scores.band)}</p>
          <div>
            <h2>Average band</h2>
            <p>Estimated by AI, {essayCount(scores.checks.length)}</p>
            {overview ? <Link className={css.link} href={base + "/scores"}>All scores</Link>
              : scores.checks.length > 1 && <p>First {formatBand(scores.checks.at(-1)!.review.band)} · latest {formatBand(scores.checks[0]!.review.band)}</p>}
          </div>
        </div>
      </div>}
      <div className={css.page}>
        {overview && <EditName id={student.id} name={student.name} />}
        {overview ? <Overview profile={profile} base={base} /> : tab === "scores" ? <Scores profile={profile} />
          : tab === "mistakes" ? <Mistakes profile={profile} /> : <div><EssayTabs id={student.id} works={works} /></div>}
      </div>
    </main>
  </>;
}
