import { isTeacher } from "@/server/auth/request";
import { backupStream } from "@/server/backup";
import { getDb } from "@/server/db";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  if (!await isTeacher()) return new Response(null, { status: 401, headers });
  const now = new Date();
  return new Response(backupStream(await getDb(), now), {
    headers: {
      ...headers,
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="ielts-works-${now.toISOString().slice(0, 10)}.json"`,
      "X-Robots-Tag": "noindex",
    },
  });
}
