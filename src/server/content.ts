import "server-only";
import { randomInt } from "node:crypto";
import { cache } from "react";
import type { z } from "zod";
import { getArticles, getTasks, getTopics } from "@/lib/content";
import {
  checkArticle, checkTask, checkTopic, cleanArticle, cleanTask, cleanTopic,
  type ArticleForm, type FieldError, type TaskForm, type TopicForm, articleToForm, taskToForm, topicToForm,
} from "@/lib/content/form";
import { taskOf } from "@/lib/tasks";
import { articleSchema, task1Schema, topicSchema, type Article, type Task1, type Topic } from "@/types/content";
import { getDb, type Db } from "./db";
import { missingPictures } from "./pictures";

// The files in content/ are the base. The teacher's edits lie on top of them in the database.

export type Kind = "topic" | "article" | "task";
type Values = { topic: Topic; article: Article; task: Task1 };
export interface ContentRow { id: string; value: unknown; hidden: boolean; version: number }

export const maxSize = 200_000;
const historyLimit = 20;

function read<T extends { id: string }>(schema: z.ZodType<T>, kind: Kind, row: ContentRow | undefined): T | undefined {
  if (!row || row.value === null) return undefined;
  const parsed = schema.safeParse(row.value);
  if (parsed.success && parsed.data.id === row.id) return parsed.data;
  // Without the text: it is the teacher's.
  console.error(`A saved ${kind} could not be read: ${row.id}.`);
}

/** An entry from the database replaces the file's one with the same id. New and moved entries come last. */
export function overlay<T extends { id: string; category?: string }>(
  kind: Kind, files: T[], rows: ContentRow[], schema: z.ZodType<T>, withHidden = false,
): T[] {
  const saved = new Map(rows.map(row => [row.id, row]));
  const shown = (id: string) => withHidden || !saved.get(id)?.hidden;
  const items: T[] = [], last: T[] = [];
  for (const file of files) {
    const item = read(schema, kind, saved.get(file.id)) ?? file;
    saved.has(file.id) && !shown(file.id) || (item.category === file.category ? items : last).push(item);
  }
  const known = new Set(files.map(file => file.id));
  for (const row of rows) {
    if (known.has(row.id) || !shown(row.id)) continue;
    const item = read(schema, kind, row);
    if (item) last.push(item);
  }
  return [...items, ...last.sort((a, b) => a.id < b.id ? -1 : 1)];
}

const rowsOf = (db: Db, kind: Kind) =>
  db.query<ContentRow>("select id, value, hidden, version from content_items where kind = $1", [kind]);

export async function getContent(db: Db, withHidden = false) {
  const [topics, articles, tasks] = await Promise.all([rowsOf(db, "topic"), rowsOf(db, "article"), rowsOf(db, "task")]);
  return {
    topics: overlay<Topic>("topic", getTopics(), topics, topicSchema, withHidden),
    articles: overlay<Article>("article", getArticles(), articles, articleSchema, withHidden),
    tasks: overlay<Task1>("task", getTasks(), tasks, task1Schema, withHidden),
  };
}

/** Read once per request. Hidden entries are only for the teacher. */
export const loadContent = cache(async (withHidden = false) => getContent(await getDb(), withHidden));

/** A Task 1 task. Hidden ones are only for the teacher. */
export const loadTask = async (id: string, withHidden = false) =>
  (await loadContent(withHidden)).tasks.find(task => task.id === id);

const filesOf = (kind: Kind): { id: string }[] => ({ topic: getTopics, article: getArticles, task: getTasks })[kind]();
const listOf = (content: Awaited<ReturnType<typeof getContent>>, kind: Kind): { id: string }[] =>
  ({ topic: content.topics, article: content.articles, task: content.tasks })[kind];

/** What the editor needs to know about one entry, null when there is none. */
export async function editorEntry<K extends Kind>(db: Db, kind: K, id: string) {
  const value = listOf(await getContent(db, true), kind).find(item => item.id === id);
  if (!value) return null;
  const [row] = await db.query<{ version: number; hidden: boolean; changed: boolean }>(
    "select version, hidden, value is not null as changed from content_items where kind = $1 and id = $2", [kind, id]);
  const fromFile = filesOf(kind).some(item => item.id === id);
  return {
    value: value as Values[K],
    version: row?.version ?? 0, hidden: !!row?.hidden, changed: fromFile && !!row?.changed, fromFile,
  };
}

const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
const suffix = () => Array.from({ length: 4 }, () => chars[randomInt(chars.length)]).join("");
/** At most 70 characters, so a topic's question ids stay within 80. */
const slug = (name: string, fallback: string) => {
  const cut = (text: string) => text.slice(0, 70).replace(/-+$/, "");
  const words = cut(name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")) || fallback;
  // Ids that start like this belong to Task 1.
  return taskOf(words + "-") === 1 ? cut(fallback + "-" + words) : words;
};

export function newId(base: string, taken: ReadonlySet<string>) {
  let id: string;
  do id = base + "-" + suffix(); while (taken.has(id));
  return id;
}

export type SaveResult<F> =
  | { ok: true; id: string; version: number; form: F }
  | { ok: false; error: string; fields?: FieldError[] };

const refused = (error: string) => ({ ok: false as const, error });
const conflict = (kind: Kind) => refused(`This ${kind} was changed in another tab. Copy your text and reload the page.`);
const missing = (kind: Kind) => refused(`This ${kind} is not on the list.`);

/** Null when the version is not the current one: another tab was first. */
async function write(db: Db, kind: Kind, id: string, version: number, value: string | null) {
  return db.transaction(async tx => {
    const [row] = await tx.query<{ value: string | null; version: number }>(
      "select value::text as value, version from content_items where kind = $1 and id = $2 for update", [kind, id]);
    if ((row?.version ?? 0) !== version) return null;
    const now = new Date();
    if (!row) {
      const added = await tx.query(
        `insert into content_items (kind, id, value, version, updated_at) values ($1, $2, $3::json, 1, $4)
         on conflict do nothing returning id`, [kind, id, value, now]);
      return added.length ? 1 : null;
    }
    if (row.value !== null) {
      await tx.query("insert into content_history (kind, item_id, version, value, saved_at) values ($1, $2, $3, $4::json, $5)",
        [kind, id, row.version, row.value, now]);
      await tx.query(
        `delete from content_history where kind = $1 and item_id = $2 and id not in
         (select id from content_history where kind = $1 and item_id = $2 order by id desc limit $3)`, [kind, id, historyLimit]);
    }
    await tx.query("update content_items set value = $3::json, version = $4, updated_at = $5 where kind = $1 and id = $2",
      [kind, id, value, version + 1, now]);
    return version + 1;
  });
}

async function store<T extends { id: string }>(db: Db, kind: Kind, value: T, version: number, schema: z.ZodType<T>) {
  const parsed = schema.safeParse(value);
  if (!parsed.success) return refused("This could not be saved. Check the fields.");
  const json = JSON.stringify(parsed.data);
  if (Buffer.byteLength(json) > maxSize) return refused("The text is too long to save. Make it shorter.");
  const next = await write(db, kind, parsed.data.id, version, json);
  return next === null ? conflict(kind) : { ok: true as const, value: parsed.data, version: next };
}

const invalid = (fields: FieldError[]) => ({ ok: false as const, error: "Not saved. Check the marked fields.", fields });

/** A null id adds a new topic. */
export async function saveTopic(db: Db, id: string | null, version: number, form: TopicForm): Promise<SaveResult<TopicForm>> {
  const { topics } = await getContent(db, true);
  const current = id === null ? undefined : topics.find(topic => topic.id === id);
  if (id !== null && !current) return missing("topic");
  const errors = checkTopic(form);
  if (errors.length) return invalid(errors);

  const rows = await db.query<{ id: string }>("select id from content_items where kind = 'topic'");
  const topicId = current?.id ?? newId(slug(form.name, "topic"), new Set([...topics, ...rows].map(item => item.id)));
  const taken = new Set(topics.flatMap(topic => topic.questions.map(question => question.id)));
  // Only this topic's ids are kept, each once: students' work is tied to them.
  const own = new Set(current?.questions.map(question => question.id));
  const questions = form.questions.map(question => ({ ...question, id: own.delete(question.id) ? question.id : "" }));
  const topic = cleanTopic({ ...form, questions }, topicId, () => {
    const next = newId(topicId, taken);
    taken.add(next);
    return next;
  });
  const done = await store<Topic>(db, "topic", topic, version, topicSchema);
  return done.ok ? { ok: true, id: topicId, version: done.version, form: topicToForm(done.value) } : done;
}

export async function saveArticle(db: Db, id: string | null, version: number, form: ArticleForm): Promise<SaveResult<ArticleForm>> {
  const { articles } = await getContent(db, true);
  if (id !== null && !articles.some(article => article.id === id)) return missing("article");
  const errors = checkArticle(form);
  if (errors.length) return invalid(errors);

  const rows = await db.query<{ id: string }>("select id from content_items where kind = 'article'");
  const articleId = id ?? newId(slug(form.title, "article"), new Set([...articles, ...rows].map(item => item.id)));
  const done = await store<Article>(db, "article", cleanArticle(form, articleId), version, articleSchema);
  return done.ok ? { ok: true, id: articleId, version: done.version, form: articleToForm(done.value) } : done;
}

/** A null id adds a new task. */
export async function saveTask(db: Db, id: string | null, version: number, form: TaskForm): Promise<SaveResult<TaskForm>> {
  const { tasks } = await getContent(db, true);
  const current = id === null ? undefined : tasks.find(task => task.id === id);
  if (id !== null && !current) return missing("task");
  // What stays without pictures is decided here, from the stored task or the file, never by the browser.
  const drawn = (task?: Task1) => task && !task.visuals.some(visual => visual.type === "picture") ? task.visuals : undefined;
  const drawings = drawn(current) ?? drawn(getTasks().find(task => task.id === id)) ?? [];
  const errors = checkTask(form, drawings.length > 0);
  const gone = new Set(await missingPictures(db, form.pictures.map(item => item.picture)));
  form.pictures.forEach((item, index) => {
    if (gone.has(item.picture)) errors.push({ field: `pictures.${index}.picture`, message: "This picture is no longer saved. Choose it again." });
  });
  if (errors.length) return invalid(errors);

  const rows = await db.query<{ id: string }>("select id from content_items where kind = 'task'");
  // 69 characters of the name at most: the whole id stays within 80.
  const taskId = current?.id
    ?? newId("task1-" + slug(form.name, "task").slice(0, 69).replace(/-+$/, ""), new Set([...tasks, ...rows].map(item => item.id)));
  const done = await store<Task1>(db, "task", cleanTask(form, taskId, drawings), version, task1Schema);
  return done.ok ? { ok: true, id: taskId, version: done.version, form: taskToForm(done.value) } : done;
}

/** Hiding keeps the edits and the version, so an open form can still be saved. */
export async function setHidden(db: Db, kind: Kind, id: string, hidden: boolean) {
  if (!listOf(await getContent(db, true), kind).some(item => item.id === id)) return missing(kind);
  await db.query(
    `insert into content_items (kind, id, hidden, version, updated_at) values ($1, $2, $3, 0, $4)
     on conflict (kind, id) do update set hidden = excluded.hidden, updated_at = excluded.updated_at`,
    [kind, id, hidden, new Date()]);
  return { ok: true as const };
}

/** Back to the file's version. The edits stay in content_history. */
export async function undoChanges(db: Db, kind: Kind, id: string, version: number) {
  if (!filesOf(kind).some(item => item.id === id)) return missing(kind);
  return await write(db, kind, id, version, null) === null ? conflict(kind) : { ok: true as const };
}
