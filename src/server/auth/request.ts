import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "../db";
import type { Student } from "../students";
import { teacherPassword } from "./password";
import { findStudentByToken, isTeacherToken } from "./sessions";

export const studentCookie = "student";
export const teacherCookie = "teacher";

// The cookie is read first: that keeps every page dynamic, and the build never asks the database.

/** The layout and the page both ask: the database is read once for one request. */
export const getStudent = cache(async (): Promise<Student | null> => {
  const token = (await cookies()).get(studentCookie)?.value;
  return token ? findStudentByToken(await getDb(), token) : null;
});

export async function requireStudent(): Promise<Student> {
  return await getStudent() ?? redirect("/");
}

export async function isTeacher() {
  const token = (await cookies()).get(teacherCookie)?.value;
  if (!token) return false;
  const password = teacherPassword();
  return password ? isTeacherToken(await getDb(), token, password) : false;
}

export async function requireTeacher(): Promise<void> {
  if (!await isTeacher()) redirect("/teacher/sign-in");
}

export async function cookieOptions(days: number) {
  // A phone on the home network opens the site over http.
  const secure = (await headers()).get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";
  return { httpOnly: true, sameSite: "lax", path: "/", secure, maxAge: days * 24 * 60 * 60 } as const;
}
