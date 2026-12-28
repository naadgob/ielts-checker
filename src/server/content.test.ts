import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getArticles, getTopics } from "@/lib/content";
import {
  articleToForm, blankTopic, checkArticle, checkTopic, cleanArticle, cleanTopic, hasRowText, parsePairs, topicToForm, type TopicForm,
} from "@/lib/content/form";
import { emptyDraft } from "@/lib/storage";
import { buildReport } from "@/lib/plan/report";
import { topicSchema } from "@/types/content";
import { restore } from "../../scripts/restore.mjs";
import { backupStream } from "./backup";
import {
  editorEntry, getContent, saveArticle, saveTopic, setHidden, undoChanges, type SaveResult,
} from "./content";
import { getDb, type Db } from "./db";
import { addStudent } from "./students";
import { questionUse, studentWork } from "./teacher-works";
import { syncWorks } from "./works";

let db: Db;
beforeAll(async () => {
  process.env.DATABASE_URL = "pglite:memory";
  db = await getDb();
});
beforeEach(async () => {
  await db.query("delete from content_items");
  await db.query("delete from content_history");
  await db.query("delete from students");
});

const filled = (patch: Partial<TopicForm> = {}): TopicForm => {
  const form = blankTopic();
  return {
    ...form, name: "Space Travel!", category: "Science", title: "Should we fly to Mars?", text: "First.\r\n\r\nSecond.",
    questions: [{ ...form.questions[0]!, type: "opinion", prompt: "Is it worth it?" }], ...patch,
  };
};
function ok<F>(result: SaveResult<F>) {
  if (!result.ok) throw new Error(result.error + JSON.stringify(result.fields));
  return result;
}
const find = async (id: string, withHidden = false) => (await getContent(db, withHidden)).topics.find(topic => topic.id === id);

describe("the forms", () => {
  it("finds text in nested rows, ignoring spaces, ids and types", () => {
    expect(hasRowText({ phrases: [{ phrase: "  an example " }] })).toBe(true);
    expect(hasRowText({ phrases: [{ phrase: " \n\t " }], id: "saved" })).toBe(false);
    expect(hasRowText({ type: "opinion" })).toBe(false);
    expect(hasRowText("An idea")).toBe(true);
  });

  it("lose nothing from the 21 topics and 8 articles", () => {
    const topics = getTopics(), articles = getArticles();
    expect([topics.length, articles.length]).toEqual([21, 8]);
    for (const topic of topics) {
      const form = topicToForm(topic);
      expect(checkTopic(form), topic.id).toEqual([]);
      expect(cleanTopic(form, topic.id, () => "new")).toStrictEqual(topic);
    }
    for (const article of articles) {
      const form = articleToForm(article);
      expect(checkArticle(form), article.id).toEqual([]);
      expect(cleanArticle(form, article.id)).toStrictEqual(article);
    }
  });

  it("name the fields to fix, in the order of the form", () => {
    expect(checkTopic(blankTopic()).map(error => error.field)).toEqual(["name", "category", "questions.0.prompt", "title", "text"]);
    const form = filled({ collocations: [{ phrase: "a b", meaning: " " }] });
    form.questions[0]!.example.subject = "x";
    form.ideas.first.points = ["one"];
    form.modelParagraph.link = "So.";
    expect(checkTopic(form).map(error => error.field)).toEqual([
      "questions.0.example.keyIssue", "questions.0.example.position", "collocations.0.meaning", "ideas.first.label",
      "modelParagraph.topicSentence", "modelParagraph.explanation", "modelParagraph.example",
    ]);
    const article = articleToForm(getArticles()[0]!);
    article.source.url = "javascript:alert(1)";
    article.sections[0]!.text += " {zebra}";
    expect(checkArticle(article)).toEqual([
      { field: "source.url", message: "Write the full link. It starts with https://" },
      { field: "sections.0.text", message: "\"zebra\" is not in the word list. Add it there, or remove the braces." },
    ]);
  });

  it("splits pasted lines into pairs", () => {
    expect(parsePairs("die out – disappear\r\nfund the arts = pay for art\nwell-known\tfamous\n\nalone")).toEqual([
      { phrase: "die out", meaning: "disappear" }, { phrase: "fund the arts", meaning: "pay for art" },
      { phrase: "well-known", meaning: "famous" }, { phrase: "alone", meaning: "" },
    ]);
    expect(parsePairs("a luxury\tnot needed")).toEqual([{ phrase: "a luxury", meaning: "not needed" }]);
    expect(parsePairs("one - two")).toBeNull();
    expect(parsePairs("well-known\nold-fashioned")).toBeNull();
  });
});

describe("the teacher's edits over the files", () => {
  it("adds a topic at the end with new ids, and changes nothing else", async () => {
    const first = ok(await saveTopic(db, null, 0, filled()));
    expect(first.id).toMatch(/^space-travel-[a-z0-9]{4}$/);
    expect(first.version).toBe(1);
    expect(await editorEntry(db, "topic", first.id)).toMatchObject({ fromFile: false, changed: false });
    const question = first.form.questions[0]!;
    expect(question.id).toMatch(new RegExp(`^${first.id}-[a-z0-9]{4}$`));
    const { topics } = await getContent(db);
    expect(topics.slice(0, -1)).toStrictEqual(getTopics());
    const added = topics.at(-1)!;
    expect(added.text).toBe("First.\n\nSecond.");
    expect([added.modelParagraph, added.questions[0]!.example]).toEqual([undefined, undefined]);
    expect(topicSchema.safeParse(added).success).toBe(true);

    const long = ok(await saveTopic(db, null, 0, filled({ name: "very long ".repeat(30) })));
    expect(long.form.questions[0]!.id.length).toBeLessThanOrEqual(80);
    expect(long.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(ok(await saveTopic(db, null, 0, filled({ name: "Космос" }))).id).toMatch(/^topic-[a-z0-9]{4}$/);
    expect(ok(await saveTopic(db, null, 0, filled({ name: "Task1 maps" }))).id).toMatch(/^topic-task1-maps-[a-z0-9]{4}$/);
  });

  it("keeps the ids of its own questions and gives new ones to all others", async () => {
    const form = topicToForm(getTopics()[0]!);
    const kept = form.questions[0]!.id;
    form.questions = [form.questions[0]!, { ...form.questions[0]! }, { ...form.questions[0]!, id: "art-1" }];
    const ids = ok(await saveTopic(db, getTopics()[0]!.id, 0, form)).form.questions.map(question => question.id);
    expect(ids[0]).toBe(kept);
    expect(new Set([...ids, "art-1"]).size).toBe(4);
  });

  it("replaces a file's topic in its place, and moves it to the end with a new category", async () => {
    const [first] = getTopics();
    ok(await saveTopic(db, first!.id, 0, { ...topicToForm(first!), name: "Renamed" }));
    expect((await getContent(db)).topics[0]!.name).toBe("Renamed");
    ok(await saveTopic(db, first!.id, 1, { ...topicToForm(first!), category: "Elsewhere" }));
    expect((await getContent(db)).topics.at(-1)).toMatchObject({ id: first!.id, category: "Elsewhere" });
  });

  it("refuses the second of two tabs and keeps the first save", async () => {
    const [first] = getTopics();
    const form = topicToForm(first!);
    ok(await saveTopic(db, first!.id, 0, { ...form, name: "One" }));
    for (const version of [0, 7]) {
      expect(await saveTopic(db, first!.id, version, { ...form, name: "Two" })).toEqual(
        { ok: false, error: "This topic was changed in another tab. Copy your text and reload the page." });
    }
    expect((await find(first!.id))!.name).toBe("One");
    expect(await saveTopic(db, "nothing", 0, form)).toMatchObject({ ok: false, error: "This topic is not on the list." });
  });

  it("hides and restores, keeping the edits and the version", async () => {
    const [first] = getTopics();
    await setHidden(db, "topic", first!.id, true);
    expect(await find(first!.id)).toBeUndefined();
    expect(await find(first!.id, true)).toStrictEqual(first);
    expect(await editorEntry(db, "topic", first!.id)).toMatchObject({ hidden: true, changed: false, version: 0, fromFile: true });
    // An open form is still saved, and the topic stays hidden.
    ok(await saveTopic(db, first!.id, 0, { ...topicToForm(first!), name: "Kept" }));
    expect(await find(first!.id)).toBeUndefined();
    await setHidden(db, "topic", first!.id, false);
    expect((await find(first!.id))!.name).toBe("Kept");
    expect(await setHidden(db, "topic", "nothing", true)).toMatchObject({ ok: false });
  });

  it("undoes all changes of a file's entry only, and keeps the last 20 versions", async () => {
    const [first] = getTopics();
    const form = topicToForm(first!);
    for (let version = 0; version < 25; version++) ok(await saveTopic(db, first!.id, version, { ...form, name: "v" + version }));
    expect(await undoChanges(db, "topic", first!.id, 3)).toMatchObject({ ok: false });
    expect(await undoChanges(db, "topic", first!.id, 25)).toEqual({ ok: true });
    expect(await find(first!.id)).toStrictEqual(first);
    expect(await editorEntry(db, "topic", first!.id)).toMatchObject({ changed: false, version: 26 });
    const history = await db.query<{ version: number; value: { name: string } }>(
      "select version, value from content_history order by id");
    expect(history.map(row => row.version)).toEqual(Array.from({ length: 20 }, (_, index) => index + 6));
    expect(history.at(-1)!.value.name).toBe("v24");
    const added = ok(await saveTopic(db, null, 0, filled()));
    expect(await undoChanges(db, "topic", added.id, 1)).toMatchObject({ ok: false });
  });

  it("skips a broken record with one line in the log and no text of it", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const [first] = getTopics();
    for (const [id, value] of [[first!.id, { id: first!.id, name: "secret" }], ["ghost", { name: "secret" }]] as const) {
      await db.query("insert into content_items (kind, id, value, version, updated_at) values ('topic', $1, $2::json, 1, now())",
        [id, JSON.stringify(value)]);
    }
    expect((await getContent(db)).topics).toStrictEqual(getTopics());
    expect(log.mock.calls).toEqual(expect.arrayContaining([[expect.stringContaining("ghost")]]));
    expect(log).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret");
    log.mockRestore();
  });

  it("saves and checks articles, and refuses a too long text", async () => {
    const [article] = getArticles();
    const form = articleToForm(article!);
    const added = ok(await saveArticle(db, null, 0, { ...form, title: "Copy of it" }));
    expect(added.id).toMatch(/^copy-of-it-[a-z0-9]{4}$/);
    expect((await getContent(db)).articles.at(-1)!.title).toBe("Copy of it");
    const huge = { ...form, sections: [{ heading: "h", text: "x".repeat(200_001) }] };
    expect(await saveArticle(db, article!.id, 0, huge)).toMatchObject({ ok: false, error: expect.stringContaining("too long") });
    expect(await saveArticle(db, article!.id, 0, { ...form, title: " " })).toMatchObject({ ok: false, fields: [{ field: "title" }] });
  });

  it("leaves students' work when a question is removed or its type changes", async () => {
    const [first] = getTopics();
    const question = first!.questions[0]!.id;
    const anna = await addStudent(db, "Anna");
    const draft = emptyDraft(question, new Date());
    draft.essay = "My essay";
    draft.plan.body[0].role = "agree";
    await syncWorks(db, anna.id, { student: anna.id, known: {}, changes: [{ kind: "draft", key: question, base: 0, value: draft }] }, new Date());
    expect(await questionUse(db)).toEqual({ [question]: 1 });

    // The same plan under a type without this role.
    const report = buildReport({ topicName: "T", question: "Q", type: "two-part", draft, promptGroups: [] });
    expect(report).toContain("Body 1: -");

    const form = topicToForm(first!);
    form.questions = form.questions.slice(1);
    ok(await saveTopic(db, first!.id, 0, form));
    expect((await find(first!.id))!.questions.map(item => item.id)).not.toContain(question);
    expect((await studentWork(db, anna.id, question, () => undefined))!.draft.essay).toBe("My essay");
  });

  it("goes into the copy and comes back, and an older copy without it still restores", async () => {
    await addStudent(db, "Anna");
    const added = ok(await saveTopic(db, null, 0, filled({ name: "Zero \u0000 name" })));
    await setHidden(db, "topic", getTopics()[1]!.id, true);
    const text = await new Response(backupStream(db)).text();

    const { PGlite } = await import("@electric-sql/pglite");
    const { migrate } = await import("./db/migrations");
    async function fresh() {
      const client = new PGlite();
      const query = (sql: string, params?: unknown[]) => client.query(sql, params);
      const target: Db = { query: async <T>(sql: string, params?: unknown[]) => (await client.query<T>(sql, params)).rows, transaction: run => run(target) };
      await migrate(target);
      return { query, target };
    }
    const copy = JSON.parse(text);
    expect(copy.content).toHaveLength(2);
    const { query, target } = await fresh();
    await restore(query, copy);
    const all = "select kind, id, value::text as value, hidden, version, updated_at from content_items order by id";
    expect(await target.query(all)).toEqual(await db.query(all));
    expect((await getContent(target)).topics.at(-1)!.id).toBe(added.id);

    const old = await fresh();
    await restore(old.query, { format: 1, students: copy.students });
    expect(await old.target.query("select * from content_items")).toEqual([]);

    const taken = await fresh();
    await setHidden(taken.target, "topic", getTopics()[0]!.id, true);
    const hidden = await new Response(backupStream(taken.target)).json();
    expect(hidden.content[0].version).toBe(0);
    const hiddenTarget = await fresh();
    await restore(hiddenTarget.query, hidden);
    expect(await hiddenTarget.target.query("select version, hidden from content_items"))
      .toEqual([{ version: 0, hidden: true }]);
    await expect(restore(taken.query, copy)).rejects.toThrow("already has topic changes");
    const identity = await taken.target.query("select id from database_id");
    await expect(restore(taken.query, { format: 1, students: [] })).rejects.toThrow("already has topic changes");
    expect(await taken.target.query("select id from database_id")).toEqual(identity);
    expect(await taken.target.query("select * from students")).toEqual([]);
  });
});
