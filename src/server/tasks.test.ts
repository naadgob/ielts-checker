import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import sample from "../../content/task1/sample-review.json";
import { GET as readPicture } from "@/app/pictures/[id]/route";
import { POST as analysis } from "@/app/api/review/analysis/route";
import { POST as review } from "@/app/api/review/route";
import { POST as upload } from "@/app/teacher/pictures/route";
import { getTasks } from "@/lib/content";
import { blankTask, checkTask, cleanTask, taskToForm, type TaskForm } from "@/lib/content/form";
import { rubric } from "@/lib/taskText";
import { task1Schema } from "@/types/content";
import { restore } from "../../scripts/restore.mjs";
import { backupStream } from "./backup";
import { editorEntry, getContent, saveTask, setHidden, undoChanges, type SaveResult } from "./content";
import { getDb, type Db } from "./db";
import { migrate } from "./db/migrations";
import { addPicture, findPicture, maxPictureBytes, missingPictures, pictureType } from "./pictures";
import { rawAnalysis, rawBands } from "./review/test-answers";
import { visualText } from "./review/visual-text";
import { myWork } from "./student-profile";
import { addStudent } from "./students";
import { submissionQuestion } from "./submissions";

const who = vi.hoisted(() => ({ teacher: false, student: null as null | { id: string } }));
vi.mock("@/server/auth/request", () => ({ isTeacher: async () => who.teacher, getStudent: async () => who.student }));

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 1, 2, 0xff]);
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1]);
const webp = Buffer.from("RIFF\0\0\0\0WEBPVP8 ", "latin1");

let db: Db;
beforeAll(async () => {
  process.env.DATABASE_URL = "pglite:memory";
  db = await getDb();
});
beforeEach(async () => {
  for (const table of ["content_items", "content_history", "pictures", "students"]) await db.query("delete from " + table);
  who.teacher = false;
  who.student = null;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const form = (picture: string, patch: Partial<TaskForm> = {}): TaskForm => ({
  ...blankTask(), name: "Sales", kind: "bar", prompt: "The chart shows sales.",
  pictures: [{ picture, width: 800, height: 600, title: "", numbers: "" }], ...patch,
});
function ok(result: SaveResult<TaskForm>) {
  if (!result.ok) throw new Error(result.error + JSON.stringify(result.fields));
  return result;
}
const find = async (id: string, withHidden = false) => (await getContent(db, withHidden)).tasks.find(task => task.id === id);

const send = (body: Buffer, headers: Record<string, string> = {}) => new Request("http://site.test/teacher/pictures", {
  method: "POST", headers: { host: "site.test", origin: "http://site.test", ...headers }, body: new Uint8Array(body),
});
const read = (id: string) => readPicture(new Request("http://site.test/pictures/" + id), { params: Promise.resolve({ id }) });

describe("pictures", () => {
  it("are known by their first bytes only", () => {
    expect([png, jpeg, webp].map(pictureType)).toEqual(["image/png", "image/jpeg", "image/webp"]);
    for (const other of ["<svg xmlns='http://www.w3.org/2000/svg'/>", "<!DOCTYPE html>", "GIF89a", "RIFF\0\0\0\0WAVE", ""]) {
      expect(pictureType(Buffer.from(other, "latin1"))).toBeNull();
    }
  });

  it("are taken from the teacher of this site only, without reading the body of others", async () => {
    who.student = { id: "x" };
    const visitor = send(png);
    expect([(await upload(visitor)).status, visitor.bodyUsed]).toEqual([401, false]);
    who.teacher = true;
    const offsite = send(png, { origin: "http://evil.test" });
    expect([(await upload(offsite)).status, offsite.bodyUsed]).toEqual([403, false]);
    expect(await db.query("select id from pictures")).toEqual([]);
  });

  it("are refused when too large or not a picture, whatever the header says", async () => {
    who.teacher = true;
    const large = Buffer.concat([png, Buffer.alloc(maxPictureBytes)]);
    expect((await upload(send(large, { "content-length": "10" }))).status).toBe(413);
    for (const bytes of [Buffer.from("<svg/>"), Buffer.from("<script>alert(1)</script>"), Buffer.alloc(0)]) {
      expect((await upload(send(bytes, { "content-type": "image/png" }))).status).toBe(415);
    }
    expect(await db.query("select id from pictures")).toEqual([]);
  });

  it("come back byte for byte to signed-in people only", async () => {
    who.teacher = true;
    const { id } = await (await upload(send(png, { "content-type": "text/html" }))).json() as { id: string };
    who.teacher = false;
    expect((await read(id)).status).toBe(401);
    who.student = { id: "x" };
    const response = await read(id);
    expect(response.status).toBe(200);
    expect(Buffer.from(await response.arrayBuffer())).toEqual(png);
    expect(Object.fromEntries(response.headers)).toMatchObject({
      "content-type": "image/png", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'",
      "cache-control": "private, max-age=31536000, immutable", "x-robots-tag": "noindex",
    });
    for (const unknown of ["nothing", "00000000-0000-0000-0000-000000000000"]) expect((await read(unknown)).status).toBe(404);
  });

  it("that no task or earlier version names go away after two days", async () => {
    const old = new Date(Date.now() - 3 * 86_400_000);
    const add = async (bytes: Buffer) => (await db.query<{ id: string }>(
      "insert into pictures (type, bytes, created_at) values ('image/png', $1, $2) returning id", [bytes, old]))[0]!.id;
    const ids = [await add(png), await add(png), await add(png)] as const;
    const { id, version } = ok(await saveTask(db, null, 0, form(ids[1])));
    ok(await saveTask(db, id, version, form(ids[0])));
    const recent = (await addPicture(db, png, new Date(Date.now() - 86_400_000)))!;
    await addPicture(db, png);
    expect(await missingPictures(db, [...ids, recent])).toEqual([ids[2]]);
  });
});

describe("the task form", () => {
  it("loses nothing from the file tasks", () => {
    const tasks = getTasks();
    expect(tasks.length).toBe(10);
    for (const task of tasks) {
      const typed = taskToForm(task);
      expect(checkTask(typed, true), task.id).toEqual([]);
      expect(cleanTask(typed, task.id, task.visuals)).toStrictEqual(task);
    }
  });

  it("names the fields to fix", () => {
    expect(checkTask(blankTask(), false).map(error => error.field)).toEqual(["name", "kind", "prompt", "pictures"]);
    const typed = form("x", { example: { subject: "s", keyIssue: "", position: "" } });
    typed.pictures = Array(4).fill(typed.pictures[0]);
    expect(checkTask(typed, false).map(error => error.field)).toEqual(["pictures", "example.keyIssue", "example.position"]);
  });

  it("takes off the standing words of the exam, however they are typed", () => {
    for (const prompt of [
      "The chart shows sales." + rubric,
      "You should spend about 20 minutes on this task.\n\nThe chart shows sales.\n\nsummarize the information by  selecting and reporting the main features,\nand make comparisons where relevant.\r\nWrite at least 150 words\n",
      "you should spend about 20 minutes on this task The chart shows sales." + rubric + rubric,
    ]) expect(cleanTask(form("x", { prompt }), "task1-a", []).prompt).toBe("The chart shows sales.");
    expect(checkTask(form("x", { prompt: rubric }), false).map(error => error.field)).toEqual(["prompt"]);
  });
});

describe("the teacher's tasks", () => {
  it("adds a task with a new id at the end", async () => {
    const picture = (await addPicture(db, png))!;
    const added = ok(await saveTask(db, null, 0, form(picture, { name: "very long ".repeat(30) })));
    expect(added.id).toMatch(/^task1-very-long-[a-z0-9-]+$/);
    expect(added.id.length).toBeLessThanOrEqual(80);
    const { tasks } = await getContent(db);
    expect(tasks.slice(0, -1)).toStrictEqual(getTasks());
    expect(task1Schema.safeParse(tasks.at(-1)).success).toBe(true);
    expect(tasks.at(-1)!.example).toBeUndefined();
    expect(await submissionQuestion(db, added.id)).toMatchObject({ question: "The chart shows sales." + rubric });
  });

  it("counts work on a teacher's task in the student's My work", async () => {
    const picture = (await addPicture(db, png))!;
    const { id: questionId } = ok(await saveTask(db, null, 0, form(picture)));
    const student = await addStudent(db, "Anna");
    const part = { about: "", role: null, ideas: "", topicSentence: "", explanation: "", example: "", link: "" };
    const draft = { questionId, analysis: { subject: "", keyIssue: "", position: "" }, ideaNotes: {},
      plan: { introduction: { paraphrase: "", position: "" }, body: [part, part], conclusion: { summary: "", answer: "" } },
      essay: "Sales rose in May.", timer: { remainingMs: 1000, startedAt: null }, updatedAt: "2026-12-27T10:00:00.000Z" };
    await db.query("insert into works (student_id, kind, key, version, value, updated_at) values ($1, 'draft', $2, 1, $3::json, now())",
      [student.id, questionId, JSON.stringify(draft)]);
    const work = await myWork(db, student.id);
    expect(work).toMatchObject({ started: [questionId], mistakes: { analyzed: 1, task1Count: 1 } });
    expect(work!.mistakes.taskIssues.find(issue => issue.id === "overview")!.works[0]!.title).toBe("Task 1: Sales");
  });

  it("needs a picture that is stored", async () => {
    expect(await saveTask(db, null, 0, form("00000000-0000-4000-8000-000000000000"))).toMatchObject(
      { ok: false, fields: [{ field: "pictures.0.picture" }] });
    expect(await saveTask(db, null, 0, form("x", { pictures: [] }))).toMatchObject({ ok: false, fields: [{ field: "pictures" }] });
    expect(await db.query("select id from content_items")).toEqual([]);
  });

  it("keeps the site's drawings until a picture takes their place, and brings them back", async () => {
    const [file] = getTasks();
    const { id } = file!;
    ok(await saveTask(db, id, 0, { ...taskToForm(file!), name: "Renamed" }));
    expect(await find(id)).toStrictEqual({ ...file, name: "Renamed" });
    const picture = (await addPicture(db, png))!;
    ok(await saveTask(db, id, 1, { ...taskToForm(file!), pictures: form(picture).pictures }));
    expect((await find(id))!.visuals).toMatchObject([{ type: "picture", picture }]);
    ok(await saveTask(db, id, 2, taskToForm(file!)));
    expect(await find(id)).toStrictEqual(file);
  });

  it("refuses the second of two tabs, hides, restores and undoes", async () => {
    const [file] = getTasks();
    const { id } = file!;
    const typed = { ...taskToForm(file!), name: "One" };
    ok(await saveTask(db, id, 0, typed));
    expect(await saveTask(db, id, 0, typed)).toEqual(
      { ok: false, error: "This task was changed in another tab. Copy your text and reload the page." });
    await setHidden(db, "task", id, true);
    expect([await find(id), await submissionQuestion(db, id)]).toEqual([undefined, null]);
    expect((await find(id, true))!.name).toBe("One");
    expect(await submissionQuestion(db, id, true)).toMatchObject({ topic: "One" });
    expect(await editorEntry(db, "task", id)).toMatchObject({ hidden: true, fromFile: true, changed: true });
    await setHidden(db, "task", id, false);
    expect(await undoChanges(db, "task", id, 1)).toEqual({ ok: true });
    expect(await find(id)).toStrictEqual(file);
    expect(await saveTask(db, "task1-nothing", 0, typed)).toMatchObject({ ok: false, error: "This task is not on the list." });
  });

  it("goes into the copy with its picture and comes back byte for byte", async () => {
    await addStudent(db, "Anna");
    const picture = (await addPicture(db, png))!;
    await addPicture(db, jpeg);
    ok(await saveTask(db, null, 0, form(picture)));
    const copy = JSON.parse(await new Response(backupStream(db)).text());
    expect(copy.pictures).toHaveLength(2);

    async function fresh() {
      const client = new PGlite();
      const target: Db = { query: async <T>(sql: string, params?: unknown[]) => (await client.query<T>(sql, params)).rows, transaction: run => run(target) };
      await migrate(target);
      return { query: (sql: string, params?: unknown[]) => client.query(sql, params), target };
    }
    const { query, target } = await fresh();
    const damaged = structuredClone(copy);
    damaged.pictures[0].data = Buffer.from("changed").toString("base64");
    await expect(restore(query, damaged)).rejects.toThrow("checksum");
    expect(await target.query("select id from students")).toEqual([]);
    await restore(query, copy);
    const all = "select id, type, bytes, created_at from pictures order by id";
    expect(await target.query(all)).toEqual(await db.query(all));
    expect((await findPicture(target, picture))!.bytes).toEqual(png);

    const old = await fresh();
    const { pictures: _, ...older } = copy;
    await expect(restore(old.query, older)).rejects.toThrow("picture is missing");
    await restore(old.query, { format: 1, students: [], pictures: copy.pictures.map(({ id, type, data, createdAt }: Record<string, string>) =>
      ({ id, type, data, createdAt })) });
    expect((await findPicture(old.target, picture))!.bytes).toEqual(png);
    await expect(restore(old.query, { format: 1, students: [] })).rejects.toThrow("already has pictures");
  });
});

describe("the AI check of a teacher's task", () => {
  it("writes the typed numbers, or says to read the picture", () => {
    const task = cleanTask(form("x"), "task1-a", []);
    expect(visualText(task)).toBe("Bar chart (attached picture)\nThe numbers were not typed in. Read them from the attached picture.");
    Object.assign(task.visuals[0]!, { title: "Sales", numbers: "2000: 5" });
    expect(visualText(task)).toBe("Bar chart (attached picture): Sales\n2000: 5");
  });

  it("sends the pictures before the text, and nothing new without them", async () => {
    vi.stubEnv("ANTHROPIC_BASE_URL", "http://fake.test");
    vi.stubEnv("ANTHROPIC_API_KEY", "test");
    vi.stubEnv("OPENAI_API_KEY", "test");
    vi.stubEnv("AI_REVIEW", "on");
    const api = vi.fn(async (_url: string, _init: RequestInit) => Response.json({
      id: "msg_1", type: "message", role: "assistant", model: "claude-sonnet-5-6", stop_reason: "end_turn", stop_sequence: null,
      usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: "text", text: JSON.stringify(rawBands()) }],
    }));
    vi.stubGlobal("fetch", api);
    who.student = await addStudent(db, "Anna");
    const own = ok(await saveTask(db, null, 0, form((await addPicture(db, png))!)));
    const check = async (questionId: string) => {
      const response = await review(new Request("http://site.test/api/review", {
        method: "POST", headers: { host: "site.test", origin: "http://site.test" },
        body: JSON.stringify({ questionId, essay: sample.essay }),
      }));
      expect(response.status).toBe(200);
      // For the second request below.
      checkId = (await response.json()).review.checkId;
      return JSON.parse(api.mock.calls.at(-1)![1].body as string).messages[0].content;
    };
    let checkId = "";
    const analyse = async () => (await analysis(new Request("http://site.test/api/review/analysis", {
      method: "POST", headers: { host: "site.test", origin: "http://site.test" }, body: JSON.stringify({ checkId }),
    }))).json();
    const content = await check(own.id);
    expect(content[0]).toEqual({ type: "image", source: { type: "base64", media_type: "image/png", data: png.toString("base64") } });
    expect(content[1]).toMatchObject({ type: "text", text: expect.stringContaining("<task>The chart shows sales.") });
    expect(content).toHaveLength(2);
    const bandsAnswer = api.getMockImplementation()!;
    api.mockImplementation(async () => Response.json({ status: "completed", usage: { input_tokens: 1, output_tokens: 1 },
      output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(rawAnalysis()) }] }] }));
    // A picture that is gone between the two requests costs no attempt.
    const [kept] = await db.query<{ id: string }>("select id from pictures");
    await db.query("update pictures set id = gen_random_uuid()");
    const calls = api.mock.calls.length;
    expect(await analyse()).toEqual({ ok: false, reason: "unavailable" });
    expect(api).toHaveBeenCalledTimes(calls);
    expect(await db.query("select analysis_tries as tries from review_checks where check_id = $1", [checkId])).toEqual([{ tries: 0 }]);
    await db.query("update pictures set id = $1", [kept!.id]);
    // A task hidden after the check is still analysed, with its picture before the text.
    await setHidden(db, "task", own.id, true);
    expect(await analyse()).toMatchObject({ ok: true });
    const [, user] = JSON.parse(api.mock.calls.at(-1)![1].body as string).input;
    expect(user.content[0]).toEqual({ type: "input_image", image_url: "data:image/png;base64," + png.toString("base64") });
    expect(user.content[1].text).toContain("<task>The chart shows sales.");
    await setHidden(db, "task", own.id, false);
    api.mockImplementation(bandsAnswer);
    expect(typeof await check(getTasks()[0]!.id)).toBe("string");

    await setHidden(db, "task", own.id, true);
    expect((await review(new Request("http://site.test/api/review", {
      method: "POST", headers: { host: "site.test", origin: "http://site.test" },
      body: JSON.stringify({ questionId: own.id, essay: sample.essay }),
    }))).status).toBe(404);
  });
});
