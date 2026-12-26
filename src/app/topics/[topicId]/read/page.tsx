import { readingPage } from "./reading-page";
import { requireStudent } from "@/server/auth/request";

export default async function ReadPage({ params }: { params: Promise<{ topicId: string }> }) {
  await requireStudent();
  const { topicId } = await params;
  return readingPage(topicId);
}
