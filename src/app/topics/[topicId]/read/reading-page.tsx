import { notFound } from "next/navigation";
import { ReadingScreen } from "@/components/ReadingScreen/ReadingScreen";
import { getSampleEssays } from "@/lib/content";
import { getPhraseBook, getReadings } from "@/lib/content/reading";
import { loadContent } from "@/server/content";

export async function readingPage(topicId: string, readingId?: string) {
  const { topics, articles } = await loadContent();
  const topic = topics.find(item => item.id === topicId);
  if (!topic) notFound();

  const essays = getSampleEssays(topic.id);
  const readings = getReadings(topic, articles, essays);
  const reading = readingId ? readings.find(item => item.id === readingId) : readings[0];
  if (!reading) notFound();

  return <ReadingScreen key={topicId + "/" + reading.id} topic={topic} reading={reading}
    readings={readings.map(({ id, title }) => ({ id, title }))} book={[...getPhraseBook(topic, articles, essays)]} />;
}
