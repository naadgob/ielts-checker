import { recordId } from "@/lib/sync/store";
import { isSameOrigin } from "@/server/auth/origin";
import { getStudent } from "@/server/auth/request";
import { getDb } from "@/server/db";
import { syncWorks } from "@/server/works";
import { syncRequestSchema } from "@/types/sync";

const maxBytes = 1024 * 1024;
const keyPattern = /^[A-Za-z0-9_-]{1,80}$/;
const status = (code: number) => new Response(null, { status: code });

/** Undefined when the body is too large or is not JSON. The size is counted while reading: a header can lie. */
async function readJson(request: Request): Promise<unknown> {
  if (!request.body) return undefined;
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.byteLength;
      if (size > maxBytes) return undefined;
      chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return undefined;
  }
}

export async function POST(request: Request) {
  // Before the body is read.
  const student = await getStudent();
  if (!student) return status(401);
  if (!isSameOrigin(request)) return status(403);

  const input = syncRequestSchema.safeParse(await readJson(request));
  if (!input.success) return status(400);
  const { changes } = input.data;
  if (!changes.every(change => keyPattern.test(change.key)) || new Set(changes.map(recordId)).size !== changes.length) return status(400);
  // Another student has signed in in a neighbouring tab.
  if (input.data.student !== student.id) return status(409);

  try {
    const result = await syncWorks(await getDb(), student.id, input.data);
    return result ? Response.json(result) : status(400);
  } catch (error) {
    // Only the code: a database error can quote the work itself.
    console.error("Sync failed.", (error as { code?: string }).code ?? "");
    return status(500);
  }
}
