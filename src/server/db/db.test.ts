import { PGlite } from "@electric-sql/pglite";
import { afterAll, describe, expect, it } from "vitest";
import { getDb, type Db } from "./index";
import { migrate, steps } from "./migrations";

describe("database", () => {
  const url = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "pglite:memory";
  afterAll(() => { process.env.DATABASE_URL = url; });

  it("migrates once when two first calls come together, and again without changes", async () => {
    const [first, second] = await Promise.all([getDb(), getDb()]);
    expect(first).toBe(second);
    await Promise.all([migrate(first), migrate(first)]);
    const versions = await first.query<{ version: number }>("select version from schema_version order by version");
    expect(versions.map(row => row.version)).toEqual(steps.map((_, index) => index + 1));
    expect(await first.query("select * from students")).toEqual([]);
  });

  it("rolls a failed transaction back", async () => {
    const db = await getDb();
    await expect(db.transaction(async tx => {
      await tx.query("insert into students (name, code) values ($1, $2)", ["Kate", "AAAAAAAAAAAA"]);
      throw new Error("stop");
    })).rejects.toThrow("stop");
    expect(await db.query("select * from students")).toEqual([]);
  });

  it("adds the works tables to a database that already has students", async () => {
    const db = await getDb();
    await db.query("drop table works, work_history, content_items, content_history, review_checks, database_id, submissions, pictures");
    await db.query("delete from schema_version where version > 1");
    await db.query("insert into students (name, code) values ($1, $2)", ["Kate", "BBBBBBBBBBBB"]);
    await migrate(db);
    expect(await db.query("select name from students")).toEqual([{ name: "Kate" }]);
    expect(await db.query("select * from works")).toEqual([]);
    expect(await db.query("select * from work_history")).toEqual([]);
    expect(await db.query("select * from submissions")).toEqual([]);
  });

  it("adds the analysis columns to checks that are already there", async () => {
    const client = new PGlite();
    const db: Db = { query: async <T>(sql: string, params?: unknown[]) => (await client.query<T>(sql, params)).rows, transaction: run => run(db) };
    await db.query("create table schema_version (version integer primary key)");
    // The database as it was before the step of the two requests.
    for (const [index, step] of steps.slice(0, 7).entries()) {
      for (const sql of step) await db.query(sql);
      await db.query("insert into schema_version (version) values ($1)", [index + 1]);
    }
    await db.query("insert into students (name, code) values ('Kate', 'CCCCCCCCCCCC')");
    await db.query(`insert into review_checks (student_id, at, input_tokens, output_tokens)
      select id, now(), 1, 2 from students, generate_series(1, 2)`);
    await migrate(db);
    const row = { input_tokens: 1, output_tokens: 2, check_id: null, bands: null, analysis: null, analysis_tries: 0 };
    expect(await db.query("select input_tokens, output_tokens, check_id, bands, analysis, analysis_tries from review_checks"))
      .toEqual([row, row]);
    await client.close();
  });
});
