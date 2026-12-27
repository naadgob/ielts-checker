import { isSameOrigin } from "@/server/auth/origin";
import { isTeacher } from "@/server/auth/request";
import { getDb } from "@/server/db";
import { addPicture, maxPictureBytes } from "@/server/pictures";

const status = (code: number) => new Response(null, { status: code });

/** Undefined when the body is too large. The size is counted while reading: a header can lie. */
async function readBytes(request: Request): Promise<Buffer | undefined> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of (request.body ?? []) as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > maxPictureBytes) return undefined;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function POST(request: Request) {
  // Before the body is read.
  if (!await isTeacher()) return status(401);
  if (!isSameOrigin(request)) return status(403);

  try {
    const bytes = await readBytes(request);
    if (!bytes) return status(413);
    const id = await addPicture(await getDb(), bytes);
    return id ? Response.json({ id }) : status(415);
  } catch (error) {
    console.error("A picture was not saved.", (error as { code?: string }).code ?? "");
    return status(500);
  }
}
