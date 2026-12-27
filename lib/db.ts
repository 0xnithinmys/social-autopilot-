import "server-only";
import { randomUUID } from "node:crypto";
import { Pool, types, type QueryResultRow } from "pg";
import { env } from "./env";

// Return DATE columns as "YYYY-MM-DD" strings. The default turns them into local-midnight Date objects,
// which shifts the day depending on the server's time zone.
types.setTypeParser(1082, (v: string) => v);

// One pool per server process (kept on globalThis so dev reloads do not leak connections).
const g = globalThis as unknown as { __saPool?: Pool };

export function pool(): Pool {
  if (!g.__saPool) {
    g.__saPool = new Pool({
      connectionString: env("DATABASE_URL"),
      // Azure Database for PostgreSQL requires TLS. Set DATABASE_SSL=false only for a local database.
      ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: true },
      max: 10,
      idleTimeoutMillis: 30_000,
    });
    // An idle connection that drops (database restart, deploy handover) must not crash the whole app.
    g.__saPool.on("error", (e) => console.error(`[db] idle connection dropped: ${e.message}`));
  }
  return g.__saPool;
}

export async function q<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await pool().query<T>(text, params);
  return res.rows;
}

export async function q1<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}

/**
 * Runs fn while holding a named lease, so two overlapping calls never do the same work twice. Returns null without
 * running fn if someone else holds it. The lease is renewed while fn runs and expires by itself after a crash.
 */
export async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T | null> {
  const owner = randomUUID();
  const got = await q1(
    `INSERT INTO leases (key, owner, until) VALUES ($1, $2, now() + interval '3 minutes')
     ON CONFLICT (key) DO UPDATE SET owner = EXCLUDED.owner, until = EXCLUDED.until WHERE leases.until < now() RETURNING key`,
    [key, owner],
  );
  if (!got) return null;
  const beat = setInterval(() => q("UPDATE leases SET until = now() + interval '3 minutes' WHERE key = $1 AND owner = $2", [key, owner]).catch(() => {}), 45_000);
  try {
    return await fn();
  } finally {
    clearInterval(beat);
    await q("DELETE FROM leases WHERE key = $1 AND owner = $2", [key, owner]).catch(() => {});
  }
}

/** Runs the jobs a few at a time. One that fails does not stop the others. */
export async function eachLimit<T>(items: T[], limit: number, fn: (x: T) => Promise<unknown>): Promise<void> {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: Math.min(limit, queue.length) }, async () => {
      for (let x = queue.shift(); x !== undefined; x = queue.shift()) await fn(x).catch((e) => console.error("[work]", e));
    }),
  );
}
