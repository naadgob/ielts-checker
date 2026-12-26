import { cookies } from "next/headers";
import { isSameOrigin } from "@/server/auth/origin";
import { studentCookie } from "@/server/auth/request";
import { deleteSession, studentHash } from "@/server/auth/sessions";
import { getDb } from "@/server/db";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response(null, { status: 403 });
  const jar = await cookies();
  const token = jar.get(studentCookie)?.value;
  if (token) await deleteSession(await getDb(), studentHash(token));
  jar.delete(studentCookie);
  return new Response(null, { status: 303, headers: { Location: "/" } });
}
