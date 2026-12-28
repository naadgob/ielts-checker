import { getSampleEssays, getTaskPhrases } from "@/lib/content";
import { phraseKey } from "@/lib/content/reading";
import { taskPrompt } from "@/lib/taskText";
import { notFound } from "next/navigation";
import { loadContent, loadTask } from "@/server/content";
import { getPhraseBook } from "@/lib/content/reading";
import { WriteScreen } from "@/components/WriteScreen/WriteScreen";
import { requireStudent } from "@/server/auth/request";

export default async function WritePage({ params }: { params: Promise<{ questionId: string }> }) {
  await requireStudent();
  const { questionId } = await params;
  const task = await loadTask(questionId);
  if (task) {
    const book = getTaskPhrases(task.kind).flatMap(({ phrases }) =>
      phrases.map(({ phrase, example }) => [phraseKey(phrase), example] as [string, string]));
    return <WriteScreen key={questionId} topic={task.name} ids={{ topicId: questionId, questionId }}
      phraseBook={book} question={taskPrompt(task)} chart={task} />;
  }
  const { topics, articles } = await loadContent();
  for (const topic of topics) {
    const question = topic.questions.find(q => q.id === questionId);
    if (!question) continue;
    return <WriteScreen key={questionId} topic={topic.name} ids={{ topicId: topic.id, questionId }}
      phraseBook={[...getPhraseBook(topic, articles, getSampleEssays(topic.id))]} question={question.prompt} type={question.type} />;
  }
  notFound();
}
