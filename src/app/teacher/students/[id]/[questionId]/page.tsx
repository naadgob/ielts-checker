import { notFound } from "next/navigation";
import Link from "next/link";
import { Band } from "@/components/Band/Band";
import { SubmittedLinks } from "@/components/TeacherWorks/SubmittedLinks";
import css from "@/components/TeacherWorks/TeacherWorks.module.css";
import { findStudent } from "@/server/students";
import { questionSubmissions } from "@/server/submissions";
import { StudentWork } from "@/components/TeacherWorks/StudentWork";
import { getDetailPrompts, getIdeaPrompts } from "@/lib/content";
import { taskPrompt } from "@/lib/taskText";
import { requireTeacher } from "@/server/auth/request";
import { loadContent, loadTask } from "@/server/content";
import { getDb } from "@/server/db";
import { studentWork } from "@/server/teacher-works";
import { privateMetadata } from "../../../../private-metadata";

export const metadata = privateMetadata;

export default async function WorkPage({ params }: { params: Promise<{ id: string; questionId: string }> }) {
  await requireTeacher();
  const { id, questionId } = await params;
  // The phrases of Task 1 are saved under its own id, those of Task 2 under the topic.
  const task = await loadTask(questionId, true);
  const topic = task ? undefined
    : (await loadContent(true)).topics.find(item => item.questions.some(question => question.id === questionId));
  const db = await getDb();
  const [work, submissions] = await Promise.all([
    studentWork(db, id, questionId, () => task ? task.id : topic?.id),
    questionSubmissions(db, id, questionId),
  ]);
  if (!work) {
    const student = submissions.length && await findStudent(db, id);
    if (!student) notFound();
    return <>
      <Band title={student.name} wide><Link className={css.link} href={"/teacher/students/" + id}>Back to the list</Link></Band>
      <main className={css.page}><div className={css.column}>
        <p>No synced draft yet.</p>
        <SubmittedLinks studentId={id} submissions={submissions} />
      </div></main>
    </>;
  }
  const prompts = task ? getDetailPrompts(task.kind) : getIdeaPrompts().flatMap(group => group.prompts);
  return <StudentWork work={work} submissions={submissions} chart={task} topic={task ? "Task 1: " + task.name : topic?.name}
    prompt={task ? taskPrompt(task) : topic?.questions.find(item => item.id === questionId)!.prompt}
    ideaPrompts={prompts.map(({ id, label }) => ({ id, label }))} />;
}
