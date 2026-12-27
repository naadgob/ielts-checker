import { afterAll, describe, expect, it } from "vitest";
import { getDb } from "./index";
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
});
