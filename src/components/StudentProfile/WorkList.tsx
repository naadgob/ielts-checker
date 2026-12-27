import Link from "next/link";
import { formatBand } from "@/lib/review/criteria";
import type { ProfileWork } from "@/server/student-profile";
import { When } from "../When/When";
import css from "./StudentProfile.module.css";

export const essayHref = (id: string, question: string) => "/teacher/students/" + id + "/" + encodeURIComponent(question);

export function WorkList({ id, works }: { id: string; works: ProfileWork[] }) {
  if (!works.length) return <p className={css.note}>No work yet.</p>;
  return <ul className={css.list}>
    {works.map(work => <li key={work.questionId}>
      <Link className={css.row} href={essayHref(id, work.questionId)} prefetch={false}>
        <span>
          <strong>{work.title}</strong>
          {work.label && <span className={css.sub}>{work.label}</span>}
        </span>
        <span className={css.meta}>
          {work.band !== undefined && <>Band {formatBand(work.band)} · </>}
          {work.erased ? "Essay erased" : work.status === "unwritten" ? "Stopped at " + work.stoppedAt :
            work.status === "short" ? work.words + " of " + work.target + " words" : work.words + " words"}
          <When iso={work.updatedAt} />
          {work.submission && <span>{work.submission}</span>}
        </span>
      </Link>
    </li>)}
  </ul>;
}

export const criterionLabels = { task: "Task", coherence: "Coherence", vocabulary: "Vocabulary", grammar: "Grammar" };
export const essayCount = (count: number) => count + (count === 1 ? " essay" : " essays");
export const statusLabels = { finished: "Full length", short: "Too short", unwritten: "Not written" };

export function workCounts(works: ProfileWork[]) {
  const counts = { finished: 0, short: 0, unwritten: 0 };
  for (const work of works) counts[work.status]++;
  return counts;
}
