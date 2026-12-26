import { readingPage } from "./reading-page";

export default async function ReadPage({ params }: { params: Promise<{ topicId: string }> }) {
  const { topicId } = await params;
  return readingPage(topicId);
}
