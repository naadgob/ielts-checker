import { readingPage } from "../reading-page";

export default async function ReadPage({ params }: { params: Promise<{ topicId: string; readingId: string }> }) {
  const { topicId, readingId } = await params;
  return readingPage(topicId, readingId);
}
