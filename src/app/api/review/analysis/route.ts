import { taskOf } from "@/lib/tasks";
import { isSameOrigin } from "@/server/auth/origin";
import { getStudent } from "@/server/auth/request";
import { loadTask } from "@/server/content";
import { getDb } from "@/server/db";
import { aiKeys } from "@/server/review/ai";
import { analysisSource } from "@/server/review/analysis";
import { analyseCheck, type AnalysisWriter } from "@/server/review/stored";
import { taskPictures } from "@/server/review/task";
import { visualText } from "@/server/review/visual-text";
import { analysisRequestSchema } from "@/types/review";

export const maxDuration = 300;

export async function POST(request: Request) {
  // Before the body is read: an analysis costs money.
  const student = await getStudent();
  if (!student) return new Response(null, { status: 401 });
  if (!isSameOrigin(request)) return new Response(null, { status: 403 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(null, { status: 400 });
  }
  const input = analysisRequestSchema.safeParse(body);
  if (!input.success) return new Response(null, { status: 400 });

  const db = await getDb();
  const keys = aiKeys();
  const writer: AnalysisWriter | null = keys && (async ({ questionId, question, essay, bands }, spent) => {
    // Hidden tasks too: the essay was checked while the student could see it.
    const task = taskOf(questionId) === 1 ? await loadTask(questionId, true) : undefined;
    if (taskOf(questionId) === 1 && !task) throw new Error("The task is gone");
    const pictures = await taskPictures(db, task);
    if (!pictures) throw new Error("A picture is gone");
    return analysisSource(keys.openai)({ question, essay, bands, data: task && visualText(task), pictures }, spent);
  });
  return Response.json(await analyseCheck(db, student.id, input.data.checkId, writer));
}
