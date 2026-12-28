import "server-only";
import { countWords } from "@/lib/essay/words";
import { analyzeEssay } from "@/lib/essay";
import { task1Checks } from "@/lib/essay/task1";
import { shapes } from "@/lib/plan/shape";
import { stepsOf } from "@/lib/steps";
import { kindNames } from "@/lib/taskText";
import { taskOf } from "@/lib/tasks";
import type { QuestionType, Task1Kind } from "@/types/content";
import { criterionIds, type Review } from "@/types/review";
import { syncItemSchema } from "@/types/sync";
import { loadContent } from "./content";
import type { Db } from "./db";
import { latestStudentSubmissions } from "./submissions";
import { studentWorks, type WorkRow, type WorkSummary } from "./teacher-works";

const questionTypes: Record<QuestionType, string> = {
  opinion: "Agree or disagree", discussion: "Discuss both views",
  advantages: "Advantages and disadvantages", development: "Positive or negative development",
  "problem-solution": "Causes and solutions", "two-part": "Two-part question",
};

type Question = { title: string; label: string; prompt: string; kind?: Task1Kind };
export type WorkStatus = "finished" | "short" | "unwritten";

export function workStatus(work: WorkRow): WorkStatus {
  return !work.essay ? "unwritten" : work.words >= shapes[taskOf(work.questionId)].words ? "finished" : "short";
}

/** The step under the name the student sees: Task 1 calls Ideas "Details". */
export function stepName({ questionId, step }: WorkRow) {
  return stepsOf(taskOf(questionId)).find(([id]) => id === step?.toLowerCase())?.[1];
}

/** Different marked words, "He go" and "he go" once. */
export function distinctMarks(marks: string[]) {
  const lower = marks.map(mark => mark.toLowerCase());
  return marks.filter((_, i) => lower.indexOf(lower[i]!) === i);
}

export function daysWithoutWork(last: string | null, now: number) {
  return last === null ? null : Math.max(0, Math.floor((now - Date.parse(last)) / 86_400_000));
}

export function orderStudents<T extends { name: string; work: WorkSummary }>(students: T[], now: number) {
  return students.map(student => ({ ...student, days: daysWithoutWork(student.work.last, now) }))
    .sort((a, b) => {
      const overdue = (days: number | null) => days !== null && days >= 7 ? days : 0;
      return overdue(b.days) - overdue(a.days) || a.name.localeCompare(b.name, "en");
    });
}

const ruleNames: Record<string, string> = {
  "subject-verb": "The verb does not agree with the subject",
  apostrophe: "Missing apostrophe", modal: "“To” after a modal verb",
  uncountable: "Plural of an uncountable noun", "although-but": "“Although” together with “but”",
};
const task1Names = { overview: "No overview", numbers: "No exact numbers", opinion: "Gives an opinion" };

export type EssayRef = { questionId: string; title: string; date: string };
type Example = { work: EssayRef; before: string; mark: string; after: string; message: string };
type Rule = { id: string; title: string; examples: Example[] };
type Repeat = { word: string; uses: { work: EssayRef; count: number }[] };
type TaskIssue = { id: string; title: string; works: EssayRef[] };

function example(essay: string, start: number, end: number, work: EssayRef, message: string): Example {
  // Match the sentence boundaries of the existing analysis, including abbreviated names and decimals.
  const masked = essay.replace(/\b(?:[A-Za-z]\.){2,}|\b(?:Mr|Mrs|Ms|Dr|Prof)\.|\d\.(?=\d)/g,
    token => token.replaceAll(".", "_"));
  const left = Math.max(masked.lastIndexOf(".", start - 1), masked.lastIndexOf("!", start - 1),
    masked.lastIndexOf("?", start - 1), masked.lastIndexOf("\n", start - 1), masked.lastIndexOf("\r", start - 1)) + 1;
  const tail = /[.!?]+|[\r\n]/.exec(masked.slice(end));
  const right = tail ? end + tail.index + (/^[.!?]/.test(tail[0]) ? tail[0].length : 0) : essay.length;
  return { work, before: essay.slice(left, start).trimStart(), mark: essay.slice(start, end),
    after: essay.slice(end, right).trimEnd(), message };
}

export function countMistakes(essays: { work: EssayRef; essay: string; question?: Question }[]) {
  const rules = new Map<string, Rule>(), repeats = new Map<string, Repeat>(), taskIssues = new Map<string, TaskIssue>();
  let analyzed = 0, task1Count = 0;
  for (const { work, essay, question } of essays) {
    if (!essay.trim()) continue;
    analyzed++;
    const analysis = analyzeEssay({ essay, question: question?.prompt ?? "", phrases: [] });
    for (const issue of analysis.issues) {
      const rule = rules.get(issue.rule) ?? { id: issue.rule, title: ruleNames[issue.rule] ?? issue.message, examples: [] };
      rule.examples.push(example(essay, issue.start, issue.end, work, issue.message));
      rules.set(issue.rule, rule);
    }
    if (question) for (const { word, count, fromQuestion } of analysis.repeatedWords) {
      if (fromQuestion) continue;
      const row = repeats.get(word) ?? { word, uses: [] };
      row.uses.push({ work, count });
      repeats.set(word, row);
    }
    if (taskOf(work.questionId) === 1) task1Count++;
    if (question?.kind) for (const check of task1Checks(essay, question.kind)) {
      if (check.ok) continue;
      const row = taskIssues.get(check.id) ?? { id: check.id, title: task1Names[check.id], works: [] };
      row.works.push(work);
      taskIssues.set(check.id, row);
    }
  }
  const rankedRules = Array.from(rules.values(), rule => ({
    ...rule, marks: distinctMarks(rule.examples.map(({ mark }) => mark)).slice(0, 2), essays: new Set(rule.examples.map(({ work }) => work.questionId)).size,
  })).sort((a, b) => b.essays - a.essays || b.examples.length - a.examples.length);
  const rankedRepeats = [...repeats.values()].filter(row => row.uses.length >= 2)
    .map(row => ({ ...row, maximum: Math.max(...row.uses.map(use => use.count)),
      total: row.uses.reduce((sum, use) => sum + use.count, 0) }))
    .sort((a, b) => b.uses.length - a.uses.length || b.total - a.total);
  return { analyzed, task1Count, rules: rankedRules, repeats: rankedRepeats,
    taskIssues: [...taskIssues.values()].sort((a, b) => b.works.length - a.works.length) };
}

const mean = (values: number[]) => Math.round(values.reduce((sum, value) => sum + value, 0) / values.length * 2) / 2;

export function countScores(reviews: Review[], drafts: ReadonlyMap<string, string>) {
  const checks = reviews.filter(review => review.source === "ai").sort((a, b) =>
    Date.parse(b.createdAt) - Date.parse(a.createdAt)).map(review => {
    const draft = drafts.get(review.questionId);
    return { review, changed: draft !== undefined && draft !== review.essay };
  });
  if (!checks.length) return null;
  const criteria = criterionIds.map(id => ({ id, band: mean(checks.map(({ review }) => review.bands[id])) }));
  const byTask = ([2, 1] as const).flatMap(task => {
    const bands = checks.filter(({ review }) => taskOf(review.questionId) === task).map(({ review }) => review.band);
    return bands.length ? [{ task, band: mean(bands), count: bands.length }] : [];
  });
  return { checks, criteria, byTask, band: mean(checks.map(({ review }) => review.band)) };
}

export function parseProfileItems(rows: { kind: string; key: string; value: unknown; version: number; updated_at: Date }[]) {
  const drafts = new Map<string, string>();
  const reviews: Review[] = [];
  for (const { kind, key, value, version, updated_at } of rows) {
    let item = syncItemSchema.safeParse({ kind, key, value, version }).data;
    if (!item && kind === "draft" && value && typeof value === "object") {
      item = syncItemSchema.safeParse({ kind, key, value: { ...value, updatedAt: updated_at.toISOString() }, version }).data;
    }
    if (item?.kind === "draft") drafts.set(key, item.value.essay);
    // Records of the old form count as absent, as on the result page.
    if (item?.kind === "review" && "format" in item.value && item.value.source === "ai") reviews.push(item.value);
  }
  return { drafts, reviews };
}

/** What the teacher's profile and the student's "My work" are both counted from. */
async function studentData(db: Db, id: string) {
  const result = await studentWorks(db, id);
  if (!result) return null;

  const [rows, content, submissions] = await Promise.all([
    db.query<Parameters<typeof parseProfileItems>[0][number]>(
      "select kind, key, value, version, updated_at from works where student_id = $1 and kind in ('draft', 'review')", [id]),
    loadContent(true),
    latestStudentSubmissions(db, id),
  ]);
  const questions = new Map<string, Question>([
    ...content.topics.flatMap(topic => topic.questions.map(q =>
      [q.id, { title: topic.name, label: questionTypes[q.type], prompt: q.prompt }] as const)),
    ...content.tasks.map(task => [task.id, { title: "Task 1: " + task.name,
      label: kindNames[task.kind], prompt: task.prompt, kind: task.kind }] as const),
  ]);
  const submitted = new Map(submissions.map(item => [item.questionId, item]));
  const title = (key: string) => {
    const snapshot = submitted.get(key);
    return questions.get(key)?.title ?? (snapshot
      ? (taskOf(key) === 1 ? "Task 1: " : "") + snapshot.topic
      : "This question was removed.");
  };
  const { drafts, reviews } = parseProfileItems(rows);
  const essays = result.works.flatMap(work => {
    const essay = drafts.get(work.questionId);
    return essay?.trim() ? [{ work: { questionId: work.questionId, title: title(work.questionId), date: work.updatedAt },
      essay, question: questions.get(work.questionId) }] : [];
  });
  return {
    result, submissions, questions, submitted, title, reviews,
    scores: countScores(reviews, drafts),
    mistakes: countMistakes(essays),
    titles: Object.fromEntries(reviews.map(review => [review.questionId, title(review.questionId)])),
  };
}

export async function studentProfile(db: Db, id: string) {
  const data = await studentData(db, id);
  if (!data) return null;
  const { result, submissions, questions, submitted, title, reviews, scores, mistakes, titles } = data;
  const reviewByQuestion = new Map(reviews.map(review => [review.questionId, review.band]));
  const withDraft = new Set(result.works.map(work => work.questionId));
  const fromSubmissions = submissions.filter(item => !withDraft.has(item.questionId)).map((item): WorkRow => ({
    questionId: item.questionId, essay: true, words: countWords(item.essay), step: null, updatedAt: item.submittedAt,
  }));
  const works = [...result.works, ...fromSubmissions].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  return {
    student: result.student,
    scores,
    mistakes,
    titles,
    works: works.map(work => {
      const snapshot = submitted.get(work.questionId);
      return { ...work, title: title(work.questionId), label: questions.get(work.questionId)?.label,
        status: workStatus(work), stoppedAt: stepName(work), target: shapes[taskOf(work.questionId)].words,
        submission: snapshot ? snapshot.reviewedAt ? "Reviewed" : "To review" : null,
        band: reviewByQuestion.get(work.questionId) };
    }),
  };
}

/** The student's own page: the same numbers, and no record of the student (it holds the sign-in code). */
export async function myWork(db: Db, id: string) {
  const data = await studentData(db, id);
  if (!data) return null;
  const { result, scores, mistakes, titles } = data;
  return {
    name: result.student.name,
    /** Questions with work on the server, which the browser may not have received yet. */
    started: result.works.map(work => work.questionId),
    scores: scores && { ...scores, checks: scores.checks.map(({ changed, review }) => {
      const { questionId, band, createdAt, essay, bands } = review;
      const analysis = review.analysis && { criteria: review.analysis.criteria };
      return { changed, review: { questionId, band, createdAt, essay, bands, analysis } };
    }) },
    mistakes,
    titles,
  };
}

export type MyWorkData = NonNullable<Awaited<ReturnType<typeof myWork>>>;
export type Profile = NonNullable<Awaited<ReturnType<typeof studentProfile>>>;
export type ProfileWork = Profile["works"][number];
