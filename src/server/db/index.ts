import "server-only";
import { mkdirSync } from "node:fs";
import { migrate } from "./migrations";

export interface Db {
  query<T>(sql: string, params?: unknown[]): Promise<T[]>;
  transaction<T>(run: (db: Db) => Promise<T>): Promise<T>;
}

type Query = Db["query"];

/** Inside a transaction a nested one joins the outer one. */
function joined(query: Query): Db {
  const db: Db = { query, transaction: run => run(db) };
  return db;
}

async function openLocal(target: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (target !== "memory") mkdirSync(/* turbopackIgnore: true */ target, { recursive: true });
  const client = target === "memory" ? new PGlite() : new PGlite(target);
  return {
    async query<T>(sql: string, params?: unknown[]) {
      return (await client.query<T>(sql, params)).rows;
    },
    transaction: run => client.transaction(tx => run(joined(
      async <T>(sql: string, params?: unknown[]) => (await tx.query<T>(sql, params)).rows,
    ))),
  };
}

async function openServer(connectionString: string): Promise<Db> {
  const [{ default: pg }, { attachDatabasePool }] = await Promise.all([import("pg"), import("@vercel/functions")]);
  const pool = new pg.Pool({ connectionString, idleTimeoutMillis: 5000, connectionTimeoutMillis: 15_000 });
  pool.on("error", () => console.error("A database connection was lost."));
  attachDatabasePool(pool);
  return {
    async query<T>(sql: string, params?: unknown[]) {
      return (await pool.query(sql, params)).rows as T[];
    },
    async transaction(run) {
      const client = await pool.connect();
      let broken = false;
      // pg.Pool handles errors on idle clients, but checked-out clients emit their own.
      const onConnectionError = () => { broken = true; };
      client.on("error", onConnectionError);
      try {
        await client.query("begin");
        const result = await run(joined(async <T>(sql: string, params?: unknown[]) => (await client.query(sql, params)).rows as T[]));
        await client.query("commit");
        return result;
      } catch (error) {
        if (!broken) await client.query("rollback").catch(() => { broken = true; });
        throw error;
      } finally {
        client.release(broken);
        client.off("error", onConnectionError);
      }
    },
  };
}

async function open() {
  const url = process.env.DATABASE_URL ?? "";
  let db: Db;
  if (url.startsWith("pglite:")) db = await openLocal(url.slice("pglite:".length));
  else if (/^postgres(ql)?:\/\//.test(url)) db = await openServer(url);
  else throw new Error("DATABASE_URL is not set. Use postgres://… or pglite:<folder>.");
  await migrate(db);
  return db;
}

/** One connection per process: in dev PGlite must not open the same folder twice. */
export function getDb(): Promise<Db> {
  const store = globalThis as typeof globalThis & { ieltsDb?: Promise<Db> };
  store.ieltsDb ??= open().catch(error => {
    store.ieltsDb = undefined;
    throw error;
  });
  return store.ieltsDb;
}
