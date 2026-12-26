import Link from "next/link";
import { stepsOf } from "@/lib/steps";
import { taskOf } from "@/lib/tasks";
import type { WorkRow } from "@/server/teacher-works";
import { Band } from "../Band/Band";
import { When } from "../When/When";
import css from "./TeacherWorks.module.css";

type Row = WorkRow & { question?: { topic: string; prompt: string } };

export function StudentWorks({ id, name, works }: { id: string; name: string; works: Row[] }) {
  return <>
    <Band title={name}>
      <Link className={css.link} href="/teacher">Students</Link>
    </Band>
    <main className={css.page}>
      <div className={css.column}>
        {!works.length && <p>{name} has not started yet.</p>}
        <ul className={css.list}>
          {works.map(work => <li key={work.questionId}>
            <Link className={css.row} href={`/teacher/students/${id}/${encodeURIComponent(work.questionId)}`} prefetch={false}>
              <span className={css.about}>
                <span className={css.topic}>{work.question ? work.question.topic : "This question was removed."}</span>
                {work.question && <span className={css.prompt}>{work.question.prompt}</span>}
              </span>
              <span className={css.meta}>
                <span>{work.erased ? "Essay erased" : work.essay || !work.step ? `${work.words} ${work.words === 1 ? "word" : "words"}` : stepsOf(taskOf(work.questionId)).find(([id]) => id === work.step?.toLowerCase())?.[1]}</span>
                <When iso={work.updatedAt} />
              </span>
            </Link>
          </li>)}
        </ul>
      </div>
    </main>
  </>;
}
