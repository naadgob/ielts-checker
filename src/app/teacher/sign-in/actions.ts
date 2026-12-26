"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { checkPassword, teacherPassword } from "@/server/auth/password";
import { cookieOptions, teacherCookie } from "@/server/auth/request";
import { createTeacherSession, deleteSession, teacherDays, teacherHash } from "@/server/auth/sessions";
import { getDb } from "@/server/db";

export type SignInState = { error: string; attempt: number };

const closed = "Teacher sign-in is closed. Check the server settings.";

export async function signInAction(previous: SignInState, form: FormData): Promise<SignInState> {
  const fail = (error: string) => ({ error, attempt: previous.attempt + 1 });
  const password = teacherPassword();
  if (!password) return fail(closed);
  const input = form.get("password");
  const ip = (await headers()).get("x-real-ip") ?? "unknown";

  let db;
  try {
    db = await getDb();
  } catch {
    console.error("The database is not available. Check DATABASE_URL.");
    return fail(closed);
  }
  const result = await checkPassword(db, ip, typeof input === "string" ? input : "", password);
  if (result === "blocked") return fail("Too many tries. Wait 15 minutes.");
  if (result === "wrong") return fail("Wrong password. Try again.");

  const jar = await cookies();
  const old = jar.get(teacherCookie)?.value;
  if (old) await deleteSession(db, teacherHash(old, password));
  jar.set(teacherCookie, await createTeacherSession(db, password), await cookieOptions(teacherDays));
  redirect("/teacher");
}
