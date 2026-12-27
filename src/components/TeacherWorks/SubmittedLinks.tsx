import Link from "next/link";
import { countWords } from "@/lib/essay/words";
import { submittedHref } from "@/lib/submissions";
import type { Submission } from "@/types/submission";
import { When } from "../When/When";
import css from "./TeacherWorks.module.css";

export function SubmittedLinks({ studentId, submissions }: { studentId: string; submissions: Submission[] }) {
  if (!submissions.length) return null;
  return <section className={css.submitted}>
    <h2>Submitted</h2>
    <ul>
      {submissions.map(item => <li key={item.id}>
        <Link className={css.link} href={submittedHref(studentId, item.id)} prefetch={false}>
          <When iso={item.submittedAt} /> · {countWords(item.essay)} words
        </Link>
        {item.reviewedAt && <p className={css.meta}>Reviewed <When iso={item.reviewedAt} day /></p>}
      </li>)}
    </ul>
  </section>;
}
