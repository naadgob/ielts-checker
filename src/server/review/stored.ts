import type { Analysis, AnalysisResult, Bands } from "@/types/review";
import type { Db } from "../db";
import type { Usage } from "./ai";
import { TimedOut } from "./analysis";
import { buildAnalysis } from "./build";

export const analysisTries = 3;
// Longer than the route may run: an attempt this old was cut off.
const runningFor = 5 * 60 * 1000;

export type StoredCheck = { questionId: string; question: string; essay: string; bands: Bands };
/** As AnalysisSource, but for a stored check. Throws also when the input cannot be put together. */
export type AnalysisWriter = (check: StoredCheck, spent: (usage: Usage) => void) => Promise<unknown>;

type Row = StoredCheck & { id: string; analysis: Analysis | null; tries: number; startedAt: Date | null };

/** Takes one of the attempts under a lock of the row, or says why not. */
function claim(db: Db, studentId: string, checkId: string, write: boolean, now: Date) {
  return db.transaction(async tx => {
    const [row] = await tx.query<Row>(
      `select id, question_id as "questionId", question, essay, bands, analysis,
         analysis_tries as tries, analysis_started_at as "startedAt"
       from review_checks where check_id = $1 and student_id = $2 and bands is not null for update`, [checkId, studentId]);
    if (!row) return { ok: false, reason: "not-found" } as const;
    if (row.analysis) return { ok: true, analysis: row.analysis } as const;
    if (row.startedAt && now.getTime() - row.startedAt.getTime() < runningFor) return { ok: false, reason: "running" } as const;
    if (row.tries >= analysisTries) return { ok: false, reason: "limit" } as const;
    // Switched off since the bands: a ready analysis is still given, a new one is not paid for.
    if (!write) return { ok: false, reason: "unavailable" } as const;
    await tx.query("update review_checks set analysis_tries = analysis_tries + 1, analysis_started_at = $2 where id = $1", [row.id, now]);
    return { row };
  });
}

/** studentId comes from the session: another student's check is not found. */
export async function analyseCheck(
  db: Db, studentId: string, checkId: string, writer: AnalysisWriter | null, now = new Date(),
): Promise<AnalysisResult> {
  const claimed = await claim(db, studentId, checkId, writer !== null, now);
  if (!claimed.row) return claimed;
  const { row } = claimed;

  let usage: Usage | undefined, answer: unknown, answered = true, timedOut = false;
  try {
    answer = await writer!(row, value => { usage = value; });
  } catch (error) {
    answered = false;
    timedOut = error instanceof TimedOut;
  }
  const analysis = answered ? buildAnalysis(row.essay, answer) : null;
  // Saved before the browser hears of it: a closed tab must not cost a second request.
  if (usage) {
    await db.query(
      `update review_checks set analysis = coalesce($2::json, analysis), analysis_started_at = null,
         analysis_input_tokens = coalesce(analysis_input_tokens, 0) + $3,
         analysis_output_tokens = coalesce(analysis_output_tokens, 0) + $4 where id = $1`,
      [row.id, analysis && JSON.stringify(analysis), usage.input_tokens, usage.output_tokens]);
  } else if (analysis) {
    await db.query("update review_checks set analysis = $2::json, analysis_started_at = null where id = $1",
      [row.id, JSON.stringify(analysis)]);
  } else if (timedOut) {
    // The try counts: otherwise a slow model could be paid for again and again.
    await db.query("update review_checks set analysis_started_at = null where id = $1", [row.id]);
  } else {
    // Nothing was paid: the attempt is given back.
    await db.query("update review_checks set analysis_tries = analysis_tries - 1, analysis_started_at = null where id = $1", [row.id]);
  }
  if (analysis) return { ok: true, analysis };
  return { ok: false, reason: answered ? "bad-answer" : "unavailable" };
}
