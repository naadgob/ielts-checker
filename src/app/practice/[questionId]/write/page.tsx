import { notFound } from "next/navigation";
import { loadContent } from "@/server/content";
import { getPhraseBook } from "@/lib/content/reading";
import { WriteScreen } from "@/components/WriteScreen/WriteScreen";
import { requireStudent } from "@/server/auth/request";

export default async function WritePage({ params }: { params: Promise<{ questionId: string }> }) {
  await requireStudent();
  const { questionId } = await params;
  const { topics, articles } = await loadContent();
  for (const topic of topics) {
    const question = topic.questions.find(q => q.id === questionId);
    if (!question) continue;
    return <WriteScreen key={questionId} topic={topic.name} ids={{ topicId: topic.id, questionId }}
      phraseBook={[...getPhraseBook(topic, articles)]} question={question.prompt} type={question.type} />;
  }
  notFound();
}
