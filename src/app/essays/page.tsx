import Link from "next/link";
import { Band } from "@/components/Band/Band";
import { MyEssays } from "@/components/MyEssays/MyEssays";
import css from "@/components/MyEssays/MyEssays.module.css";
import { getTasks } from "@/lib/content";
import { taskPrompt } from "@/lib/taskText";
import { requireStudent } from "@/server/auth/request";
import { loadContent } from "@/server/content";
import { getDb } from "@/server/db";
import { studentSubmissions } from "@/server/submissions";
import { privateMetadata } from "../private-metadata";

export const metadata = privateMetadata;

export default async function EssaysPage() {
  const student = await requireStudent();
  const [content, submissions] = await Promise.all([loadContent(), studentSubmissions(await getDb(), student.id)]);
  const questions = [
    ...content.topics.flatMap(topic => topic.questions.map(question => ({
      questionId: question.id, topic: topic.name, prompt: question.prompt,
    }))),
    ...getTasks().map(task => ({ questionId: task.id, topic: task.name, prompt: taskPrompt(task) })),
  ];
  return <>
    <Band title="My essays"><Link className={css.link} href="/">Topics</Link></Band>
    <MyEssays questions={questions} submissions={submissions} />
  </>;
}
