import ScoresPage from "./teacher/students/[id]/scores/page";
import MistakesPage from "./teacher/students/[id]/mistakes/page";
import EssaysPage from "./teacher/students/[id]/essays/page";
import OldEssaysPage from "./essays/page";
import MyWorkPage from "./my-work/page";
import type { ComponentProps } from "react";
import type { MyWork } from "@/components/MyWork/MyWork";
import { emptyDraft } from "@/lib/storage";
import { myWork, studentProfile } from "@/server/student-profile";
import { submitEssay } from "@/server/submissions";
import { testReview } from "@/lib/review/test-review";
import type { Review } from "@/types/review";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { blankArticle, blankTask, blankTopic } from "@/lib/content/form";
import { createTeacherSession, signInWithCode } from "@/server/auth/sessions";
import { getDb, type Db } from "@/server/db";
import { addStudent, listStudents, type Student } from "@/server/students";
import { POST as join } from "./api/join/route";
import { POST as analysis } from "./api/review/analysis/route";
import { POST as review } from "./api/review/route";
import TeacherPage from "./teacher/page";
import ArticlePage from "./teacher/articles/[id]/page";
import TopicPage from "./teacher/topics/[id]/page";
import TopicsPage from "./teacher/topics/page";
import TaskPage from "./teacher/tasks/[id]/page";
import StudentPage from "./teacher/students/[id]/page";
import WorkPage from "./teacher/students/[id]/[questionId]/page";
import SubmittedPage from "./teacher/students/[id]/submitted/[submissionId]/page";
import { POST as submit } from "./api/submissions/route";
import { addStudentAction, renameStudentAction, renewCodeAction, setRemovedAction, setSubmissionReviewedAction, signOutAction } from "./teacher/actions";
import { GET as backup } from "./teacher/backup/route";
import { signInAction } from "./teacher/sign-in/actions";
import { saveArticleAction, saveTaskAction, saveTopicAction, setHiddenAction, undoChangesAction } from "./teacher/topics/actions";

const request = vi.hoisted(() => ({ jar: new Map<string, string>(), headers: new Map<string, string>(), options: new Map<string, unknown>() }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => request.jar.has(name) ? { name, value: request.jar.get(name)! } : undefined,
    set: (name: string, value: string, options: unknown) => { request.jar.set(name, value); request.options.set(name, options); },
    delete: (name: string) => { request.jar.delete(name); },
  }),
  headers: async () => ({ get: (name: string) => request.headers.get(name) ?? null }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const password = "test password 123";
let db: Db;
let anna: Student;

beforeAll(async () => {
  process.env.DATABASE_URL = "pglite:memory";
  process.env.TEACHER_PASSWORD = password;
  db = await getDb();
  anna = await addStudent(db, "Anna");
});
beforeEach(() => {
  request.jar.clear();
  request.headers.clear();
  request.options.clear();
});

const own = { host: "site.test", origin: "http://site.test" };
const essay = "Some people think that longer prison sentences are the best way to reduce crime, but I think that education and support work much better.";
const reviewRequest = (headers: Record<string, string> = own) => new Request("http://site.test/api/review", {
  method: "POST", headers: { ...headers, "Content-Type": "application/json" },
  body: JSON.stringify({ questionId: "nothing", essay }),
});
const joinRequest = (code: string, headers: Record<string, string> = own) => new Request("http://site.test/api/join", {
  method: "POST", headers, body: new URLSearchParams({ code }),
});
const signInAsAnna = async () => request.jar.set("student", (await signInWithCode(db, anna.code))!.token);
const redirectTo = (path: string) => ({ digest: expect.stringContaining(`;${path};`) });

it("answers 401 to an analysis request without a student sign-in and does not read the body", async () => {
  const sent = new Request("http://site.test/api/review/analysis", { method: "POST", headers: own, body: "{}" });
  expect((await analysis(sent)).status).toBe(401);
  expect(sent.bodyUsed).toBe(false);
});

describe("POST /api/review", () => {
  it("answers 401 without a student sign-in and does not read the body", async () => {
    const sent = reviewRequest();
    expect((await review(sent)).status).toBe(401);
    expect(sent.bodyUsed).toBe(false);
    request.jar.set("teacher", await createTeacherSession(db, password));
    expect((await review(reviewRequest())).status).toBe(401);
  });

  it("works as before for a student, and refuses another origin", async () => {
    await signInAsAnna();
    // An unknown question: the request got past the sign-in.
    expect((await review(reviewRequest())).status).toBe(404);
    expect((await review(reviewRequest({ host: "site.test", origin: "http://evil.test" }))).status).toBe(403);
  });
});

describe("My work", () => {
  it("requires a student session", async () => {
    await expect(MyWorkPage()).rejects.toMatchObject(redirectTo("/"));
    request.jar.set("teacher", await createTeacherSession(db, password));
    await expect(MyWorkPage()).rejects.toMatchObject(redirectTo("/"));
  });

  it("is where the old address leads", () => {
    expect(() => OldEssaysPage()).toThrow(expect.objectContaining(redirectTo("/my-work")));
  });

  it("gives a student only their own work, without the code, and counts it as for the teacher", async () => {
    const sign = await addStudent(db, "Dana");
    const other = await addStudent(db, "Carl");
    const at = new Date("2026-12-27T12:00:00Z");
    const add = async (student: Student, text: string, band: number, source: Review["source"]) => {
      const questionId = source === "ai" ? "crime-1" : "crime-2";
      const review = testReview({
        questionId, question: "?", essay: text, createdAt: at.toISOString(), source, band,
        checkId: source === "ai" ? crypto.randomUUID() : null,
      });
      const draft = { ...emptyDraft(questionId, at), essay: text };
      for (const [kind, value] of [["draft", draft], ["review", review]] as const) {
        await db.query("insert into works (student_id, kind, key, value, version, updated_at) values ($1, $2, $3, $4::jsonb, 1, $5)",
          [student.id, kind, questionId, JSON.stringify(value), at]);
      }
      await submitEssay(db, student.id, { questionId, topic: "Crime", question: "?" }, text);
    };
    const mine = "He go to school every day and I dont know why people think that crime is a problem for our society today.";
    await add(sign, mine, 6.5, "ai");
    await add(sign, mine + " A sample one.", 9, "sample");
    await add(other, "Secret words of another student: we should to stop and think about the crime in our big cities now.", 4, "ai");

    request.jar.set("student", (await signInWithCode(db, sign.code))!.token);
    const props: ComponentProps<typeof MyWork> = (await MyWorkPage()).props;
    const sent = JSON.stringify(props);
    expect(sent).not.toContain(sign.code);
    expect(sent).not.toContain("Secret");
    expect(props.student).toEqual({ id: sign.id, name: "Dana" });
    expect(props.submissions.map(item => item.questionId).sort()).toEqual(["crime-1", "crime-2"]);
    expect(props.work.scores?.checks.map(({ review }) => [review.questionId, review.band])).toEqual([["crime-1", 6.5]]);

    const teacher = (await studentProfile(db, sign.id))!;
    const student = (await myWork(db, sign.id))!;
    expect(student.mistakes).toEqual(teacher.mistakes);
    expect(student.mistakes.rules.length).toBeGreaterThan(0);
    expect(student.scores).toMatchObject({ band: teacher.scores!.band, byTask: teacher.scores!.byTask, criteria: teacher.scores!.criteria });
    expect(student.titles).toEqual(teacher.titles);
  });
});

describe("POST /api/submissions", () => {
  const essay = "Public libraries can help children learn new skills while their parents work and students gain access to important local services.";
  const send = (body: string, headers: Record<string, string> = own) => new Request("http://site.test/api/submissions", {
    method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body,
  });

  it("authenticates and checks origin before parsing, and stores the current server prompt", async () => {
    const body = JSON.stringify({ questionId: "crime-1", essay });
    const request = send(body);
    expect((await submit(request)).status).toBe(401);
    expect(request.bodyUsed).toBe(false);
    await signInAsAnna();
    const offsite = send(body, { ...own, origin: "http://other.test" });
    expect((await submit(offsite)).status).toBe(403);
    expect(offsite.bodyUsed).toBe(false);
    expect((await submit(send("{"))).status).toBe(400);
    expect((await submit(send(JSON.stringify({ questionId: "unknown", essay })))).status).toBe(404);
    expect((await submit(send(body, { ...own, "If-Match": "stale" }))).status).toBe(412);
    const response = await submit(send(body));
    expect(await response.json()).toMatchObject({ ok: true, submission: { questionId: "crime-1", topic: "Crime", essay } });
  });
});

describe("POST /api/join", () => {
  it.each([{ host: "site.test", origin: "http://evil.test" }, { host: "site.test", origin: "null" }, { host: "site.test" }])(
    "answers 403 for %o", async headers => {
      expect((await join(joinRequest(anna.code, headers as Record<string, string>))).status).toBe(403);
      expect(request.jar.size).toBe(0);
    });

  it("sets an http-only cookie and sends to the start", async () => {
    request.headers.set("x-forwarded-proto", "https");
    const response = await join(joinRequest(anna.code.toLowerCase()));
    expect([response.status, response.headers.get("location")]).toEqual([303, "/"]);
    expect(request.jar.get("student")).toBeTruthy();
    expect(request.options.get("student")).toEqual({ httpOnly: true, sameSite: "lax", path: "/", secure: true, maxAge: 365 * 86400 });
  });

  it("does not sign in with a wrong code", async () => {
    const response = await join(joinRequest("AAAAAAAAAAAA"));
    expect(response.headers.get("location")).toBe("/join/unknown");
    expect(request.jar.size).toBe(0);
  });
});

describe("the teacher's pages", () => {
  const pages = () => [
    () => TeacherPage(),
    ...[StudentPage, ScoresPage, MistakesPage, EssaysPage].map(page => () => page({ params: Promise.resolve({ id: anna.id }) })),
    () => WorkPage({ params: Promise.resolve({ id: anna.id, questionId: "crime-1" }) }),
    () => SubmittedPage({ params: Promise.resolve({ id: anna.id, submissionId: "missing" }) }),
    () => TopicsPage({ searchParams: Promise.resolve({}) }),
    () => TaskPage({ params: Promise.resolve({ id: "new" }) }),
    () => TopicPage({ params: Promise.resolve({ id: "new" }) }),
    () => ArticlePage({ params: Promise.resolve({ id: "new" }) }),
  ];

  it("send a visitor and a student to the sign-in and give them no copy", async () => {
    for (const signedIn of [false, true]) {
      if (signedIn) await signInAsAnna();
      for (const page of pages()) await expect(page()).rejects.toMatchObject(redirectTo("/teacher/sign-in"));
      const response = await backup();
      expect([response.status, await response.text()]).toEqual([401, ""]);
    }
  });

  it("open for the teacher, and an unknown id is not found", async () => {
    request.jar.set("teacher", await createTeacherSession(db, password));
    const response = await backup();
    expect(response.headers.get("content-disposition")).toMatch(/^attachment; filename="ielts-works-\d{4}-\d\d-\d\d\.json"$/);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect((await response.json()).format).toBe(1);
    const missing = { digest: expect.stringContaining("404") };
    for (const id of ["nobody", "00000000-0000-0000-0000-000000000000"]) {
      for (const page of [StudentPage, ScoresPage, MistakesPage, EssaysPage]) {
        await expect(page({ params: Promise.resolve({ id }) })).rejects.toMatchObject(missing);
      }
    }
    await expect(WorkPage({ params: Promise.resolve({ id: anna.id, questionId: "nothing" }) })).rejects.toMatchObject(missing);
  });
});

describe("teacher actions", () => {
  it("all send a visitor and a student to the sign-in and change nothing", async () => {
    const before = await listStudents(db);
    for (const signedIn of [false, true]) {
      if (signedIn) await signInAsAnna();
      for (const action of [
        () => addStudentAction("Eve"), () => renameStudentAction(anna.id, "Other name"),
        () => renewCodeAction(anna.id), () => setRemovedAction(anna.id, true),
        () => setSubmissionReviewedAction(anna.id, "missing", "", new FormData()), () => signOutAction(),
      ]) await expect(action()).rejects.toMatchObject(redirectTo("/teacher/sign-in"));
    }
    expect(await listStudents(db)).toEqual(before);
  });

  it("signs in with the password, adds a student and signs out", async () => {
    const form = new FormData();
    form.set("password", "wrong");
    expect(await signInAction({ error: "", attempt: 0 }, form)).toEqual({ error: "Wrong password. Try again.", attempt: 1 });
    form.set("password", password);
    await expect(signInAction({ error: "", attempt: 1 }, form)).rejects.toMatchObject(redirectTo("/teacher"));
    expect(request.options.get("teacher")).toMatchObject({ httpOnly: true, secure: false, maxAge: 30 * 86400 });
    expect(await addStudentAction("  Boris ")).toMatchObject({ ok: true, name: "Boris" });
    expect(await addStudentAction(" ")).toMatchObject({ ok: false });
    expect(await renameStudentAction(anna.id, " ")).toMatchObject({ ok: false });
    expect(await renameStudentAction(anna.id, "  Anna R.  ")).toEqual({ ok: true, id: anna.id, name: "Anna R." });
    const token = request.jar.get("teacher")!;
    await expect(signOutAction()).rejects.toMatchObject(redirectTo("/teacher/sign-in"));
    request.jar.set("teacher", token);
    await expect(addStudentAction("Eve")).rejects.toMatchObject(redirectTo("/teacher/sign-in"));
  });

  it("stays closed with a short password", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    process.env.TEACHER_PASSWORD = "short";
    const form = new FormData();
    form.set("password", "short");
    expect((await signInAction({ error: "", attempt: 0 }, form)).error).toContain("closed");
    expect(request.jar.size).toBe(0);
    process.env.TEACHER_PASSWORD = password;
    log.mockRestore();
  });
});

describe("the teacher's actions on the content", () => {
  const actions = [
    () => saveTopicAction(null, 0, blankTopic()), () => saveTopicAction("crime", 0, blankTopic()),
    () => saveArticleAction(null, 0, blankArticle()), () => setHiddenAction("topic", "crime", true),
    () => saveTaskAction(null, 0, blankTask()),
    () => undoChangesAction("topic", "crime", 0),
  ];
  const stored = () => db.query("select * from content_items");

  it("refuse a visitor and a student without leaving the form, and change nothing", async () => {
    for (const signedIn of [false, true]) {
      if (signedIn) await signInAsAnna();
      for (const action of actions) expect(await action()).toEqual({ ok: false, error: expect.stringContaining("Sign in again") });
    }
    expect(await stored()).toEqual([]);
  });

  it("check the teacher's input on the server", async () => {
    request.jar.set("teacher", await createTeacherSession(db, password));
    for (const action of [
      () => saveTopicAction("crime", -1, blankTopic()), () => saveTopicAction("crime", 0, { name: "x" }),
      () => saveTopicAction("crime", 0, null), () => saveArticleAction(null, 0, { ...blankArticle(), extra: 1 }),
      () => setHiddenAction("student", "crime", true), () => undoChangesAction("topic", "", 0),
    ]) expect(await action()).toMatchObject({ ok: false });
    expect(await saveTopicAction(null, 0, blankTopic())).toMatchObject({ ok: false, fields: expect.any(Array) });
    expect(await stored()).toEqual([]);
    expect(await setHiddenAction("topic", "crime", true)).toEqual({ ok: true });
    expect(await stored()).toHaveLength(1);
  });
});
