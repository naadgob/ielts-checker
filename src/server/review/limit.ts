import type { Review } from "@/types/review";
import type { Db } from "../db";
import type { Usage } from "./ai";
import { LimitReached, type ReviewSource } from "./index";

// Every check costs money. Both limits are for the last 24 hours.
export const studentLimit = 5;
export const siteLimit = 60;

/** Takes a place before the request, or throws. A student has one check at a time. */
export function takeCheck(db: Db, studentId: string, now = new Date()): Promise<string> {
  return db.transaction(async tx => {
    // Two presses must not both see the last free place.
    await tx.query("select pg_advisory_xact_lock($1)", [1804201802]);
    const day = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const running = new Date(now.getTime() - 4 * 60 * 1000);
    const [used] = await tx.query<{ own: number; site: number; running: number }>(
      `select count(*) filter (where student_id = $1)::int as own, count(*)::int as site,
         count(*) filter (where student_id = $1 and input_tokens is null and at > $3)::int as running
       from review_checks where at > $2`, [studentId, day, running]);
    // Not a used-up limit: the student only has to wait for the other check.
    if (used!.running) throw new Error("Another check is running");
    if (used!.own >= studentLimit || used!.site >= siteLimit) throw new LimitReached();
    const [row] = await tx.query<{ id: string }>(
      "insert into review_checks (student_id, at) values ($1, $2) returning id", [studentId, now]);
    return row!.id;
  });
}

/** An answer with tokens keeps the place; no answer gives it back. */
export function limitedSource(db: Db, studentId: string, create: (spent: (usage: Usage) => void) => ReviewSource): ReviewSource {
  return {
    id: "ai",
    async run(input) {
      const id = await takeCheck(db, studentId);
      let usage: Usage | undefined;
      let checkId: string | undefined;
      try {
        const answer = await create(value => { usage = value; }).run(input);
        checkId = answer.checkId;
        return answer;
      } finally {
        if (usage) {
          await db.query("update review_checks set input_tokens = $2, output_tokens = $3, check_id = $4 where id = $1",
            [id, usage.input_tokens, usage.output_tokens, checkId ?? null]);
        } else await db.query("delete from review_checks where id = $1", [id]);
      }
    },
  };
}

/** What the second request needs, so that nothing but the id comes from the browser. */
export async function saveCheck(db: Db, { checkId, questionId, question, essay, bands }: Review) {
  await db.query("update review_checks set question_id = $2, question = $3, essay = $4::json, bands = $5::json where check_id = $1",
    [checkId, questionId, question, JSON.stringify(essay), JSON.stringify(bands)]);
}
