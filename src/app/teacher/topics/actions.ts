"use server";

import { z } from "zod";
import { articleFormSchema, taskFormSchema, topicFormSchema } from "@/lib/content/form";
import { isTeacher } from "@/server/auth/request";
import { saveArticle, saveTask, saveTopic, setHidden, undoChanges } from "@/server/content";
import { getDb } from "@/server/db";

// Anyone can call an action with any arguments, so each one checks the teacher and its input.

const id = z.string().min(1).max(80);
const version = z.int().nonnegative();
const kind = z.enum(["topic", "article", "task"]);
const refused = { ok: false as const, error: "This could not be saved. Reload the page and try again." };

// Not a redirect: that would take away what is typed in the open form.
const signedOut = { ok: false as const, error: "Your sign-in has ended. Sign in again in a new tab, then come back here and save." };

// None of them revalidates: that would draw the open form anew and drop what is typed in it.

export async function saveTopicAction(topicId: string | null, current: number, form: unknown) {
  if (!await isTeacher()) return signedOut;
  const input = z.tuple([id.nullable(), version, topicFormSchema]).safeParse([topicId, current, form]);
  return input.success ? saveTopic(await getDb(), ...input.data) : refused;
}

export async function saveArticleAction(articleId: string | null, current: number, form: unknown) {
  if (!await isTeacher()) return signedOut;
  const input = z.tuple([id.nullable(), version, articleFormSchema]).safeParse([articleId, current, form]);
  return input.success ? saveArticle(await getDb(), ...input.data) : refused;
}

export async function saveTaskAction(taskId: string | null, current: number, form: unknown) {
  if (!await isTeacher()) return signedOut;
  const input = z.tuple([id.nullable(), version, taskFormSchema]).safeParse([taskId, current, form]);
  return input.success ? saveTask(await getDb(), ...input.data) : refused;
}

export async function setHiddenAction(entry: string, entryId: string, hidden: boolean) {
  if (!await isTeacher()) return signedOut;
  const input = z.tuple([kind, id, z.boolean()]).safeParse([entry, entryId, hidden]);
  if (!input.success) return refused;
  return setHidden(await getDb(), ...input.data);
}

export async function undoChangesAction(entry: string, entryId: string, current: number) {
  if (!await isTeacher()) return signedOut;
  const input = z.tuple([kind, id, version]).safeParse([entry, entryId, current]);
  return input.success ? undoChanges(await getDb(), ...input.data) : refused;
}
