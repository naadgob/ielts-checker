import Link from "next/link";
import { notFound } from "next/navigation";
import { Band } from "@/components/Band/Band";
import { CopyText } from "@/components/CopyText/CopyText";
import { QuestionPanel } from "@/components/QuestionPanel/QuestionPanel";
import { essayHref } from "@/components/StudentProfile/WorkList";
import { ReviewSubmission } from "@/components/TeacherWorks/ReviewSubmission";
import { ChartFold } from "@/components/Visual/ChartPage";
import { When } from "@/components/When/When";
import css from "@/components/TeacherWorks/TeacherWorks.module.css";
import { countWords } from "@/lib/essay/words";
import { taskOf } from "@/lib/tasks";
import { requireTeacher } from "@/server/auth/request";
import { loadTask } from "@/server/content";
import { getDb } from "@/server/db";
import { findStudent } from "@/server/students";
import { findSubmission, submissionQuestion } from "@/server/submissions";
import { privateMetadata } from "../../../../../private-metadata";

export const metadata = privateMetadata;

export default async function SubmittedPage({ params }: { params: Promise<{ id: string; submissionId: string }> }) {
  await requireTeacher();
  const { id, submissionId } = await params;
  const db = await getDb();
  const [student, submission] = await Promise.all([findStudent(db, id), findSubmission(db, id, submissionId)]);
  if (!student || !submission) notFound();
  const current = await submissionQuestion(db, submission.questionId, true);
  const task = await loadTask(submission.questionId, true);
  return <>
    <Band title={student.name} wide><Link className={css.link} href="/teacher">Students</Link></Band>
    <main className={css.page}>
      <div className={css.work}>
        <div className={css.head}>
          <h2>{taskOf(submission.questionId) === 1 ? "Task 1: " : ""}{submission.topic}</h2>
          <QuestionPanel prompt={submission.question} />
          {current && current.question !== submission.question && <p className={css.meta}>The question was changed after this essay.</p>}
          <ChartFold chart={task} always />
        </div>
        <section className={css.essay} aria-label="Submitted essay">
          <p className={css.meta}>{countWords(submission.essay)} words · Submitted <When iso={submission.submittedAt} /></p>
          <div className={css.text}>
            {submission.essay.split("\n").filter(line => line.trim()).map((line, index) => <p key={index}>{line}</p>)}
          </div>
          <CopyText label="Copy essay" fieldLabel="Submitted essay" text={submission.essay} />
          <Link className={css.link} href={essayHref(id, submission.questionId)}>See draft</Link>
        </section>
        <div className={css.side}>
          <ReviewSubmission id={submission.id} studentId={id} reviewedAt={submission.reviewedAt} />
        </div>
      </div>
    </main>
  </>;
}
