// One database handle for the whole server. With DATABASE_URL it talks to Postgres (Orchard's
// managed Postgres in production); without it, an embedded PGlite in .data/ so local dev needs
// nothing installed.

import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { resolve } from "node:path";
import { mkdirSync } from "node:fs";
import pg from "pg";
import * as schema from "../db/schema";

export type DB = NodePgDatabase<typeof schema>;

let instance: DB | null = null;
let ready: Promise<void> | null = null;

const migrationsFolder = () => resolve(process.env.MIGRATIONS_DIR ?? resolve(process.cwd(), "drizzle"));

async function init(): Promise<void> {
  if (env.databaseUrl) {
    const pool = new pg.Pool({ connectionString: env.databaseUrl, max: Number(process.env.DATABASE_POOL_SIZE ?? 10) });
    const db = drizzlePg(pool, { schema });
    // Several replicas may start at once; only one runs migrations.
    const client = await pool.connect();
    try {
      await client.query("select pg_advisory_lock(727274)");
      await migratePg(db, { migrationsFolder: migrationsFolder() });
    } finally {
      await client.query("select pg_advisory_unlock(727274)").catch(() => {});
      client.release();
    }
    instance = db;
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle: drizzlePglite } = await import("drizzle-orm/pglite");
    const { migrate: migratePglite } = await import("drizzle-orm/pglite/migrator");
    const dir = resolve(env.pgliteDir);
    mkdirSync(dir, { recursive: true });
    const client = new PGlite(dir);
    const db = drizzlePglite(client, { schema });
    await migratePglite(db, { migrationsFolder: migrationsFolder() });
    instance = db as unknown as DB;
    console.info(`[db] no DATABASE_URL, using embedded PGlite at ${dir}`);
  }
}

/** Resolves once the database is connected and migrated. */
export function dbReady() {
  ready ??= init().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}

/** The database. Only valid after dbReady() (a server plugin awaits it at startup; middleware awaits per request). */
export const db = new Proxy({} as DB, {
  get(_t, prop) {
    if (!instance) throw new Error("Database not ready yet");
    const v = (instance as unknown as Record<string | symbol, unknown>)[prop];
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(instance) : v;
  },
});

