import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import type { Db } from "../db";

const minLength = 12;
const limit = 10;
const window = 15 * 60 * 1000;
const keep = 24 * 60 * 60 * 1000;

const sha256 = (value: string) => createHash("sha256").update(value).digest();

/** Null closes the teacher sign-in. */
export function teacherPassword() {
  const password = process.env.TEACHER_PASSWORD ?? "";
  if (password.length >= minLength) return password;
  console.error(`TEACHER_PASSWORD is not set or shorter than ${minLength} characters. Teacher sign-in is closed.`);
  return null;
}

export async function checkPassword(db: Db, ip: string, input: string, password: string, now = new Date()): Promise<"ok" | "wrong" | "blocked"> {
  const hash = sha256(ip).toString("hex");
  return db.transaction(async tx => {
    // One address is checked in turn, so parallel requests cannot pass the limit.
    await tx.query("select pg_advisory_xact_lock(hashtext($1))", [hash]);
    await tx.query("delete from login_failures where at <= $1", [new Date(now.getTime() - keep)]);
    const [row] = await tx.query<{ failures: number }>(
      "select count(*)::int as failures from login_failures where ip_hash = $1 and at > $2", [hash, new Date(now.getTime() - window)]);
    if (row!.failures >= limit) return "blocked";
    if (timingSafeEqual(sha256(input), sha256(password))) return "ok";
    await tx.query("insert into login_failures (ip_hash, at) values ($1, $2)", [hash, now]);
    return "wrong";
  });
}
