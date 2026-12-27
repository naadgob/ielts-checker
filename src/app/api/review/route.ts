import { z } from "zod";
import { taskPrompt } from "@/lib/taskText";
import { isSameOrigin } from "@/server/auth/origin";
import { loadContent, loadTask } from "@/server/content";
import { getStudent } from "@/server/auth/request";
import { getDb } from "@/server/db";
import { findPicture, type PictureType } from "@/server/pictures";
import { reviewEssay } from "@/server/review";
import { aiSource, createClient, studentKey } from "@/server/review/ai";
import { limitedSource } from "@/server/review/limit";
import { sampleSource } from "@/server/review/sample";
import { visualText } from "@/server/review/visual-text";

const requestSchema = z.strictObject({ questionId: z.string(), essay: z.string() });

// An AI check can take minutes.
export const maxDuration = 240;

export async function POST(request: Request) {
  // Before the body is read: a check costs money.
  const student = await getStudent();
  if (!student) return new Response(null, { status: 401 });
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
  const task = await loadTask(questionId);
  const question = task ? taskPrompt(task)
    : (await loadContent()).topics.flatMap(topic => topic.questions).find(item => item.id === questionId)?.prompt;
  if (!question) return new Response(null, { status: 404 });

  const key = studentKey();
  // The example review needs no pictures.
  const pictures: { type: PictureType; data: string }[] = [];
  for (const visual of key ? task?.visuals ?? [] : []) {
    if (visual.type !== "picture") continue;
    const found = await findPicture(await getDb(), visual.picture);
    // A check without the picture would judge numbers it cannot see.
    if (!found) return Response.json({ ok: false, reason: "unavailable" });
    pictures.push({ type: found.type, data: found.bytes.toString("base64") });
  }
  const source = key
    ? limitedSource(await getDb(), student.id, spent => aiSource(createClient(key), spent))
    : sampleSource;
  return Response.json(await reviewEssay({ questionId, question, essay, data: task && visualText(task), pictures }, source, new Date()));
}
