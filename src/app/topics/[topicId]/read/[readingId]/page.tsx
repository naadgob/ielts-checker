import { readingPage } from "../reading-page";
import { requireStudent } from "@/server/auth/request";

export default async function ReadPage({ params }: { params: Promise<{ topicId: string; readingId: string }> }) {
  await requireStudent();
  const { topicId, readingId } = await params;
  return readingPage(topicId, readingId);
}
