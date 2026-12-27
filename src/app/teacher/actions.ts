"use server";

import { submittedHref } from "@/lib/submissions";
import { setSubmissionReviewed } from "@/server/submissions";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireTeacher, teacherCookie } from "@/server/auth/request";
import { teacherPassword } from "@/server/auth/password";
import { deleteSession, teacherHash } from "@/server/auth/sessions";
import { getDb } from "@/server/db";
import { addStudent, parseName, renameStudent, renewCode, setRemoved, type Student } from "@/server/students";

export type ActionResult = { ok: true; id: string; name: string } | { ok: false; error: string };

// Anyone can call an action with any arguments, so each one checks the teacher and its input.

function done(student: Student | null): ActionResult {
  revalidatePath("/teacher");
  return student ? { ok: true, id: student.id, name: student.name } : { ok: false, error: "This student is not on the list." };
}

export async function addStudentAction(input: string): Promise<ActionResult> {
  await requireTeacher();
  const name = parseName(input);
  if (!name) return { ok: false, error: "Write a name of 1 to 60 characters." };
  return done(await addStudent(await getDb(), name));
}

export async function renameStudentAction(id: string, input: string): Promise<ActionResult> {
  await requireTeacher();
  const name = parseName(input);
  if (!name) return { ok: false, error: "Write a name of 1 to 60 characters." };
  const student = await renameStudent(await getDb(), String(id), name);
  if (student) revalidatePath("/teacher/students/" + student.id);
  return done(student);
}

export async function renewCodeAction(id: string): Promise<ActionResult> {
  await requireTeacher();
  return done(await renewCode(await getDb(), String(id)));
}

export async function setRemovedAction(id: string, removed: boolean): Promise<ActionResult> {
  await requireTeacher();
  return done(await setRemoved(await getDb(), String(id), removed === true));
}

export async function setSubmissionReviewedAction(id: string, submissionId: string, _state: string, form: FormData) {
  await requireTeacher();
  const reviewed = form.get("reviewed");
  if (reviewed !== "yes" && reviewed !== "no") return "Something went wrong. Try again.";
  try {
    const submission = await setSubmissionReviewed(await getDb(), id, submissionId, reviewed === "yes");
    if (!submission) return "This submission is not on the list.";
    const profile = "/teacher/students/" + id;
    for (const path of ["/teacher", profile, profile + "/essays", profile + "/" + submission.questionId,
      submittedHref(id, submissionId)]) revalidatePath(path);
    return "";
  } catch (error) {
    console.error("Review update failed.", (error as { code?: string }).code ?? "");
    return "Something went wrong. Try again.";
  }
}

export async function signOutAction() {
  await requireTeacher();
  const jar = await cookies();
  await deleteSession(await getDb(), teacherHash(jar.get(teacherCookie)!.value, teacherPassword()!));
  jar.delete(teacherCookie);
  redirect("/teacher/sign-in");
}
