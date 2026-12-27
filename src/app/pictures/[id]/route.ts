import { getStudent, isTeacher } from "@/server/auth/request";
import { getDb } from "@/server/db";
import { findPicture } from "@/server/pictures";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!await getStudent() && !await isTeacher()) return new Response(null, { status: 401 });
  const picture = await findPicture(await getDb(), (await params).id);
  if (!picture) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(picture.bytes), {
    headers: {
      "Content-Type": picture.type,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
      // A picture never changes: a new one has a new id.
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Robots-Tag": "noindex",
    },
  });
}
