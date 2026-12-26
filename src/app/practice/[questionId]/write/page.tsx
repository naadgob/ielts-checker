import { notFound } from "next/navigation";
import { getArticles, getTopics } from "@/lib/content";
import { getPhraseBook } from "@/lib/content/reading";
import { WriteScreen } from "@/components/WriteScreen/WriteScreen";
import { requireStudent } from "@/server/auth/request";

export default async function WritePage({ params }: { params: Promise<{ questionId: string }> }) {
  await requireStudent();
  const { questionId } = await params;
  for (const topic of getTopics()) {
    const question = topic.questions.find(q => q.id === questionId);
    if (!question) continue;
    return <WriteScreen key={questionId} topic={topic.name} ids={{ topicId: topic.id, questionId }}
      phraseBook={[...getPhraseBook(topic, getArticles())]} question={question.prompt} />;
  }
  notFound();
}
