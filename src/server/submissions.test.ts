import { PGlite } from "@electric-sql/pglite";
import { beforeAll, expect, it } from "vitest";
import { getTopics } from "@/lib/content";
import { topicToForm } from "@/lib/content/form";
import { restore } from "../../scripts/restore.mjs";
import { backupStream } from "./backup";
import { saveTopic } from "./content";
import { getDb, type Db } from "./db";
import { migrate } from "./db/migrations";
import { addStudent, setRemoved } from "./students";
import { findSubmission, latestSubmission, questionSubmissions, reviewQueue, setSubmissionReviewed,
  submissionQuestion, submitEssay } from "./submissions";
import { questionUse } from "./teacher-works";

const essay = "A well designed school can guide every child towards practical skills while giving teachers space to support each young person.";
const question = { questionId: "evening", topic: "Education", question: "What should schools teach?" };
const later = new Date("2026-12-27T13:00:00Z");
let db: Db;

beforeAll(async () => {
  process.env.DATABASE_URL = "pglite:memory";
  db = await getDb();
});

it("keeps the submitted prompt and essay after the teacher edits the question", async () => {
  const { id } = await addStudent(db, "Snapshot");
  const topic = getTopics()[0]!;
  const idOfQuestion = topic.questions[0]!.id;
  const original = (await submissionQuestion(db, idOfQuestion))!;
  const result = await submitEssay(db, id, original, essay);
  expect(result.ok).toBe(true);
  const form = topicToForm(topic);
  form.questions[0]!.prompt = "A revised classroom question?";
  expect((await saveTopic(db, topic.id, 0, form)).ok).toBe(true);
  expect((await submissionQuestion(db, idOfQuestion))?.question).toBe(form.questions[0]!.prompt);
  expect(await latestSubmission(db, id, idOfQuestion)).toMatchObject({ ...original, essay });
  expect(await questionUse(db)).toMatchObject({ [idOfQuestion]: 1 });
});

it("accepts one copy for concurrent presses, strips NUL, and orders changed essays at the same instant", async () => {
  const { id } = await addStudent(db, "Concurrent");
  const [a, b] = await Promise.all([submitEssay(db, id, question, essay + "\0", later), submitEssay(db, id, question, essay, later)]);
  expect(a).toMatchObject({ ok: true, submission: { essay } });
  expect(a).toEqual(b);
  expect(await questionSubmissions(db, id, question.questionId)).toHaveLength(1);
  await submitEssay(db, id, question, essay + " Another point.", later);
  await submitEssay(db, id, question, essay + " The last point.", later);
  expect((await latestSubmission(db, id, question.questionId))?.essay).toBe(essay + " The last point.");
});

it("enforces the limits and allows retries of the identical last submission", async () => {
  const { id } = await addStudent(db, "Limits");
  const nineteen = "word ".repeat(18) + "word";
  const twenty = nineteen + " word";
  const maximum = twenty.padEnd(8000);
  expect(await submitEssay(db, id, question, nineteen, later)).toEqual({ ok: false, reason: "too-short" });
  expect(await submitEssay(db, id, question, maximum + " ", later)).toEqual({ ok: false, reason: "too-long" });
  expect((await submitEssay(db, id, question, maximum, later)).ok).toBe(true);
  const versions = Array.from({ length: 19 }, (_, i) => essay + " " + i);
  for (const version of versions) expect((await submitEssay(db, id, question, version, later)).ok).toBe(true);
  expect((await submitEssay(db, id, question, versions.at(-1)!, later)).ok).toBe(true);
  expect(await submitEssay(db, id, question, essay, later)).toEqual({ ok: false, reason: "limit" });
  expect((await submitEssay(db, id, question, essay, new Date(later.getTime() + 24 * 60 * 60 * 1000 + 1))).ok).toBe(true);
});

it("lists only the latest unreviewed copy for active students and scopes reading and review to the student", async () => {
  const student = await addStudent(db, "Queue");
  const other = await addStudent(db, "Other");
  const at = new Date("2026-12-27T12:00:00Z");
  await submitEssay(db, student.id, question, essay, at);
  const changed = await submitEssay(db, student.id, question, essay + " Revised.", later);
  const copy = changed.ok ? changed.submission : null;
  expect(copy).not.toBeNull();
  const mine = async () => (await reviewQueue(db)).filter(item => item.studentId === student.id).map(item => item.id);
  expect(await mine()).toEqual([copy!.id]);
  expect(await findSubmission(db, other.id, copy!.id)).toBeNull();
  expect(await setSubmissionReviewed(db, other.id, copy!.id, true)).toBeNull();
  expect((await setSubmissionReviewed(db, student.id, copy!.id, true))?.reviewedAt).toBeTruthy();
  expect(await mine()).toEqual([]);
  expect((await setSubmissionReviewed(db, student.id, copy!.id, false))?.reviewedAt).toBeNull();
  expect(await mine()).toEqual([copy!.id]);
  await setSubmissionReviewed(db, student.id, copy!.id, true);
  const third = await submitEssay(db, student.id, question, essay + " Third.", later);
  expect(await mine()).toEqual(third.ok ? [third.submission.id] : []);
  await setRemoved(db, student.id, true);
  expect(await mine()).toEqual([]);
  expect(await submitEssay(db, student.id, question, essay, later)).toEqual({ ok: false, reason: "unavailable" });
});

it("backs up and restores submitted copies, and restores older files without them", async () => {
  const student = await addStudent(db, "Backup");
  const result = await submitEssay(db, student.id, question, essay, later);
  if (!result.ok) throw new Error(result.reason);
  const reviewed = await setSubmissionReviewed(db, student.id, result.submission.id, true);
  const backup = await new Response(backupStream(db)).json();
  const entry = backup.students.find((item: { id: string }) => item.id === student.id);
  expect(backup.format).toBe(1);
  expect(entry.submissions).toHaveLength(1);
  const file = { format: 1, students: [entry] };
  for (const old of [false, true]) {
    const pglite = new PGlite();
    const query = pglite.query.bind(pglite);
    const local: Db = {
      query: async (sql, args) => (await query(sql, args)).rows as never,
      transaction: async run => pglite.transaction(async tx => run({
        ...local, query: async (sql, args) => (await tx.query(sql, args)).rows as never,
      })),
    };
    try {
      await migrate(local);
      await restore(query, old ? { ...file, students: [{ ...entry, submissions: undefined }] } : file);
      expect(await questionSubmissions(local, student.id, question.questionId)).toEqual(old ? [] : [reviewed]);
    } finally {
      await pglite.close();
    }
  }
});
