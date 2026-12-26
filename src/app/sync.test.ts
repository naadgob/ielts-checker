import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getTopics } from "@/lib/content";
import { emptyDraft } from "@/lib/storage";
import { signInWithCode } from "@/server/auth/sessions";
import { getDb, type Db } from "@/server/db";
import { addStudent, type Student } from "@/server/students";
import { syncResponseSchema, type SyncChange, type SyncItem } from "@/types/sync";
import { POST as signOut } from "./api/sign-out/route";
import { POST as sync } from "./api/sync/route";

const request = vi.hoisted(() => ({ jar: new Map<string, string>() }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => request.jar.has(name) ? { name, value: request.jar.get(name)! } : undefined,
    delete: (name: string) => { request.jar.delete(name); },
  }),
}));

let db: Db;
let anna: Student, boris: Student;
beforeAll(async () => {
  process.env.DATABASE_URL = "pglite:memory";
  db = await getDb();
  anna = await addStudent(db, "Anna");
  boris = await addStudent(db, "Boris");
});
beforeEach(async () => {
  request.jar.clear();
  await db.query("delete from work_history");
  await db.query("delete from works");
});

const signIn = async (student: Student) => request.jar.set("student", (await signInWithCode(db, student.code))!.token);
const own = { host: "site.test", origin: "http://site.test" };
const post = (body: unknown, headers: Record<string, string> = own) => new Request("http://site.test/api/sync", {
  method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body),
});
const draft = (essay: string, time = 1000, key = "crime-1") => ({ ...emptyDraft(key, new Date(time)), essay });
const change = (essay: string, time = 1000, base = 0, key = "crime-1"): SyncChange =>
  ({ kind: "draft", key, base, value: draft(essay, time, key) });
const body = (changes: SyncChange[] = [], known: Record<string, number> = {}, student = anna.id) => ({ student, known, changes });

async function send(changes: SyncChange[] = [], known: Record<string, number> = {}, student = anna.id) {
  const response = await sync(post(body(changes, known, student)));
  expect(response.status).toBe(200);
  return syncResponseSchema.parse(await response.json()).items;
}
const essayOf = (item: SyncItem | undefined) => item?.kind === "draft" ? item.value.essay : undefined;
const history = () => db.query<{ version: number; conflict: boolean; essay: string }>(
  "select version, conflict, value->>'essay' as essay from work_history order by id");

describe("refused requests", () => {
  it("401 without a student sign-in, before the body is read", async () => {
    const sent = post(body([change("x")]), { host: "site.test", origin: "http://evil.test" });
    expect((await sync(sent)).status).toBe(401);
    expect(sent.bodyUsed).toBe(false);
  });

  it("403 for another origin or none", async () => {
    await signIn(anna);
    for (const headers of [{ host: "site.test", origin: "http://evil.test" }, { host: "site.test" }] as Record<string, string>[])
      expect((await sync(post(body([change("x")]), headers))).status).toBe(403);
    expect(await db.query("select * from works")).toEqual([]);
  });

  it.each([
    ["more than 1 MB", () => body([change("a".repeat(1024 * 1024))])],
    ["not JSON", () => "{"],
    ["an empty body", () => ""],
    ["the wrong shape", () => ({ ...body(), extra: 1 })],
    ["a value of another question", () => body([{ ...change("x"), key: "crime-2" }])],
    ["two changes of one work", () => body([change("a"), change("b")])],
    ["a key with other signs", () => body([change("x", 1000, 0, "crime/1")])],
    ["a key of 81 signs", () => body([change("x", 1000, 0, "a".repeat(81))])],
  ])("400 for %s", async (_name, make) => {
    await signIn(anna);
    expect((await sync(post(make()))).status).toBe(400);
    expect(await db.query("select * from works")).toEqual([]);
  });

  it("409 for another student, and Anna can neither read nor change the works of Boris", async () => {
    await signIn(boris);
    await send([change("secret of Boris")], {}, boris.id);
    request.jar.clear();
    await signIn(anna);
    const response = await sync(post(body([change("Anna was here", 9000, 1)], {}, boris.id)));
    expect(response.status).toBe(409);
    expect(await response.text()).toBe("");
    expect(await send()).toEqual([]);
    const rows = await db.query<{ student_id: string; essay: string }>("select student_id, value->>'essay' as essay from works");
    expect(rows).toEqual([{ student_id: boris.id, essay: "secret of Boris" }]);
  });

  it("400 above 500 works, while changes of the old ones still go", async () => {
    await signIn(anna);
    await db.query(
      `insert into works (student_id, kind, key, version, value, updated_at)
       select $1, 'phrases', 't' || n, 1, '["a"]', now() from generate_series(1, 499) as n`, [anna.id]);
    expect((await sync(post(body([change("500th")])))).status).toBe(200);
    expect((await sync(post(body([change("501st", 1000, 0, "crime-2")])))).status).toBe(400);
    expect((await sync(post(body([change("edit", 2000, 1)])))).status).toBe(200);
    expect(await db.query("select count(*)::int as count from works")).toEqual([{ count: 500 }]);
  });
});

describe("exchange", () => {
  beforeEach(() => signIn(anna));

  it("takes a new work and an edit, and gives no new version for the same value", async () => {
    expect(await send([change("one")])).toMatchObject([{ kind: "draft", key: "crime-1", version: 1 }]);
    const [edited] = await send([change("two", 2000, 1)], { "draft:crime-1": 1 });
    expect([edited!.version, essayOf(edited)]).toEqual([2, "two"]);
    const [again] = await send([change("two", 2000, 1)], { "draft:crime-1": 1 });
    expect(again!.version).toBe(2);
    expect((await send([], { "draft:crime-1": 2 }))).toEqual([]);
  });

  it("answers with the result of every change and only what is newer than known, each once", async () => {
    const phrases: SyncChange = { kind: "phrases", key: "crime", base: 0, value: ["a"] };
    await send([change("one"), change("other", 1000, 0, "crime-2"), phrases]);
    const items = await send([change("one", 1000, 1)], { "draft:crime-1": 1, "draft:crime-2": 1 });
    expect(items.map(item => item.kind + ":" + item.key).sort()).toEqual(["draft:crime-1", "phrases:crime"]);
    // A new device knows nothing and gets everything.
    expect(await send()).toHaveLength(3);
  });

  it("lets the later text win when devices disagree, both ways, and keeps the other", async () => {
    await send([change("base", 1000)]);
    await send([change("laptop", 3000, 1)]);
    const [older] = await send([change("phone, earlier", 2000, 1)]);
    expect([older!.version, essayOf(older)]).toEqual([2, "laptop"]);
    const [newer] = await send([change("phone, later", 4000, 1)]);
    expect([newer!.version, essayOf(newer)]).toEqual([3, "phone, later"]);
    expect(await history()).toEqual([
      { version: 1, conflict: false, essay: "base" },
      { version: 1, conflict: true, essay: "phone, earlier" },
      { version: 2, conflict: true, essay: "laptop" },
    ]);
  });

  it("joins saved phrases", async () => {
    const phrases = (value: string[], base: number): SyncChange => ({ kind: "phrases", key: "crime", base, value });
    await send([phrases(["a"], 0)]);
    await send([phrases(["a", "b"], 1)]);
    const [joined] = await send([phrases(["a", "c"], 1)]);
    expect(joined).toEqual({ kind: "phrases", key: "crime", version: 3, value: ["a", "b", "c"] });
  });

  it("orders two requests that come at once and loses nothing", async () => {
    await send([change("base", 1000)]);
    const [first, second] = await Promise.all([send([change("phone", 2000, 1)]), send([change("laptop", 3000, 1)])]);
    const [row] = await db.query<{ version: number; essay: string }>("select version, value->>'essay' as essay from works");
    expect(row!.essay).toBe("laptop");
    // Whoever came first made version 2; the answers agree with the database.
    expect([first[0]!.version, second[0]!.version]).toContain(row!.version);
    const spare = await history();
    expect(spare.map(entry => entry.essay).sort()).toEqual(["base", "phone"]);
    expect(spare.find(entry => entry.essay === "phone")!.conflict).toBe(true);
  });

  it("gives versions 1 and 2 to two first saves at once", async () => {
    const answers = await Promise.all([send([change("phone", 1000)]), send([change("laptop", 2000)])]);
    expect(answers.map(items => items[0]!.version).sort()).toEqual([1, 2]);
    expect(await history()).toEqual([{ version: 1, conflict: true, essay: "phone" }]);
  });

  it("returns every sign as it was", async () => {
    const essay = "null\u0000 half \ud83d emoji \udc00, Привет, ёж. Қазақстан, әңгіме 😀 \"quoted\" \\ \r\n\t";
    const value = { ...draft(essay), ideaNotes: { "why\u0000": essay } };
    await send([{ kind: "draft", key: "crime-1", base: 0, value }]);
    const [item] = await send();
    expect(item!.value).toStrictEqual(value);
    // And it can be replaced, so the sync has not stopped.
    await send([change("after", 5000, 1)]);
  });

  it("takes every question and topic of the content as a key", () => {
    const keys = getTopics().flatMap(topic => [topic.id, ...topic.questions.map(question => question.id)]);
    expect(keys.filter(key => !/^[A-Za-z0-9_-]{1,80}$/.test(key))).toEqual([]);
  });
});

describe("POST /api/sign-out", () => {
  const out = (headers: Record<string, string> = own) => signOut(new Request("http://site.test/api/sign-out", { method: "POST", headers }));

  it("ends the session and the cookie", async () => {
    await signIn(anna);
    const token = request.jar.get("student")!;
    const response = await out();
    expect([response.status, response.headers.get("location")]).toEqual([303, "/"]);
    expect(request.jar.size).toBe(0);
    request.jar.set("student", token);
    expect((await sync(post(body()))).status).toBe(401);
  });

  it("refuses another origin and changes nothing", async () => {
    await signIn(anna);
    expect((await out({ host: "site.test", origin: "http://evil.test" })).status).toBe(403);
    expect((await sync(post(body()))).status).toBe(200);
  });
});
