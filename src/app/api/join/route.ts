import { cookies } from "next/headers";
import { isSameOrigin } from "@/server/auth/origin";
import { cookieOptions, studentCookie } from "@/server/auth/request";
import { deleteSession, signInWithCode, studentDays, studentHash } from "@/server/auth/sessions";
import { getDb } from "@/server/db";

// 303 makes the browser load the whole page again, now with the cookie.
const seeOther = (location: string) => new Response(null, { status: 303, headers: { Location: location } });

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response(null, { status: 403 });
  let code;
  try {
    code = (await request.formData()).get("code");
  } catch {
    return new Response(null, { status: 400 });
  }
  if (typeof code !== "string") return new Response(null, { status: 400 });

  const db = await getDb();
  const signedIn = await signInWithCode(db, code);
  // Not a possible code, so this page says that the link does not work.
  if (!signedIn) return seeOther("/join/unknown");

  const jar = await cookies();
  const previous = jar.get(studentCookie)?.value;
  if (previous) await deleteSession(db, studentHash(previous));
  jar.set(studentCookie, signedIn.token, await cookieOptions(studentDays));
  return seeOther("/");
}
