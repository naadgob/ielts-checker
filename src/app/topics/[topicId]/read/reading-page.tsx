import { notFound } from "next/navigation";
import { ReadingScreen } from "@/components/ReadingScreen/ReadingScreen";
import { getArticles, getTopics } from "@/lib/content";
import { getPhraseBook, getReadings } from "@/lib/content/reading";

export function readingPage(topicId: string, readingId?: string) {
  const topic = getTopics().find(item => item.id === topicId);
  if (!topic) notFound();

  const articles = getArticles();
  const readings = getReadings(topic, articles);
  const reading = readingId ? readings.find(item => item.id === readingId) : readings[0];
  if (!reading) notFound();

  return <ReadingScreen key={topicId + "/" + reading.id} topic={topic} reading={reading}
    readings={readings.map(({ id, title }) => ({ id, title }))} book={[...getPhraseBook(topic, articles)]} />;
}
