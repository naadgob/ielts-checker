import { z } from "zod";
import { isSameOrigin } from "@/server/auth/origin";
import { loadContent } from "@/server/content";
import { getStudent } from "@/server/auth/request";
import { reviewEssay } from "@/server/review";
import { sampleSource } from "@/server/review/sample";

const requestSchema = z.strictObject({ questionId: z.string(), essay: z.string() });

export async function POST(request: Request) {
  // Before the body is read: a check will cost money.
  if (!await getStudent()) return new Response(null, { status: 401 });
  if (!isSameOrigin(request)) return new Response(null, { status: 403 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(null, { status: 400 });
  }
  const input = requestSchema.safeParse(body);
  if (!input.success) return new Response(null, { status: 400 });

  const { questionId, essay } = input.data;
  const question = (await loadContent()).topics.flatMap(topic => topic.questions).find(item => item.id === questionId);
  if (!question) return new Response(null, { status: 404 });

  return Response.json(await reviewEssay({ questionId, question: question.prompt, essay }, sampleSource, new Date()));
}
