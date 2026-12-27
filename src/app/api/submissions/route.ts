import { z } from "zod";
import { getStudent } from "@/server/auth/request";
import { isSameOrigin } from "@/server/auth/origin";
import { getDb } from "@/server/db";
import { submissionPromptVersion, submissionQuestion, submitEssay } from "@/server/submissions";
import type { SubmitResult } from "@/types/submission";

const requestSchema = z.strictObject({ questionId: z.string(), essay: z.string() });
const unavailable = { ok: false, reason: "unavailable" } satisfies SubmitResult;

export async function POST(request: Request) {
  try {
    const student = await getStudent();
    if (!student) return new Response(null, { status: 401 });
    if (!isSameOrigin(request)) return new Response(null, { status: 403 });

    const input = requestSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) return new Response(null, { status: 400 });
    const db = await getDb();
    const { questionId, essay } = input.data;
    const question = await submissionQuestion(db, questionId);
    if (!question) return new Response(null, { status: 404 });
    const version = request.headers.get("if-match");
    if (version && version !== submissionPromptVersion(question.question)) return Response.json(unavailable, { status: 412 });
    return Response.json(await submitEssay(db, student.id, question, essay));
  } catch (error) {
    console.error("Submission failed.", (error as { code?: string }).code ?? "");
    return Response.json(unavailable, { status: 503 });
  }
}
