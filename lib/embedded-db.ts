// Embedded Postgres (PGlite) for a low-cost single-instance deployment: the database runs inside the app process and
// keeps its files on persistent storage (/home on Azure App Service). Enabled with EMBEDDED_DB=1; the app then
// connects to it like any Postgres server (DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/postgres,
// DATABASE_SSL=false).
//
// Only one process may open the data directory. During a deployment App Service starts the new instance before it
// stops the old one, so the instances hand over through a lock file: the new one asks for the lock, the old one
// closes the database cleanly and lets go, and the new one opens it.
// PGlite is loaded at run time only (never bundled): it is a large WebAssembly build with optional Node-only
// dependencies that bundlers cannot resolve, and it is only needed when EMBEDDED_DB=1.
type PGliteModule = typeof import("@electric-sql/pglite");
type SocketModule = typeof import("@electric-sql/pglite-socket");
import { hostname } from "node:os";
import { mkdir, readdir, readFile, rm, stat, utimes, writeFile } from "node:fs/promises";
import path from "node:path";

const g = globalThis as unknown as { __kiteDb?: Promise<void> };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const say = (m: string) => console.log(`[embedded-db] ${m}`);

async function readText(f: string) {
  try {
    return (await readFile(f, "utf8")).trim();
  } catch {
    return null;
  }
}

async function ageMs(f: string) {
  try {
    return Date.now() - (await stat(f)).mtimeMs;
  } catch {
    return Infinity;
  }
}

export function startEmbeddedDb(): Promise<void> {
  g.__kiteDb ??= start();
  return g.__kiteDb;
}

async function start() {
  const dir = process.env.EMBEDDED_DB_DIR?.trim() || "/home/data/kite/db";
  const port = Number(process.env.EMBEDDED_DB_PORT ?? 5432);
  const lock = `${dir}.lock`;
  const takeover = `${dir}.takeover`;
  const me = `${hostname()}:${process.pid}:${Date.now()}`;
  await mkdir(path.dirname(dir), { recursive: true });

  // 1. Ask for the lock and wait until the holder lets go (or stops sending heartbeats).
  await writeFile(takeover, me);
  const deadline = Date.now() + 180_000;
  for (;;) {
    const holder = await readText(lock);
    if (!holder || holder === me || (await ageMs(lock)) > 45_000) break;
    if (Date.now() > deadline) {
      say(`lock still held by ${holder}; taking over`);
      break;
    }
    await sleep(1000);
  }
  await writeFile(lock, me);
  if ((await readText(takeover)) === me) await rm(takeover, { force: true });

  // 2. Open the database and apply the schema (every statement is idempotent).
  const pgliteName = "@electric-sql/pglite";
  const socketName = "@electric-sql/pglite-socket";
  const { PGlite } = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ pgliteName)) as PGliteModule;
  const { PGLiteSocketServer } = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ socketName)) as SocketModule;
  const db = await PGlite.create(dir);
  const schema = await readFile(path.join(process.cwd(), "db", "schema.sql"), "utf8");
  await db.exec(schema);
  const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1", maxConnections: 20 });
  await server.start();
  say(`ready on 127.0.0.1:${port} (data in ${dir})`);

  let closed = false;
  const close = async (why: string) => {
    if (closed) return;
    closed = true;
    clearInterval(beat);
    clearInterval(backups);
    say(`closing: ${why}`);
    try {
      await server.stop();
      await db.close();
    } finally {
      if ((await readText(lock)) === me) await rm(lock, { force: true });
    }
  };

  // 3. Heartbeat; hand the database over when a newer instance asks for it.
  const beat = setInterval(async () => {
    try {
      const want = await readText(takeover);
      if (want && want !== me) return void (await close(`handing over to ${want}`));
      const now = new Date();
      await utimes(lock, now, now);
    } catch (e) {
      say(`heartbeat failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }, 5_000);

  // 4. A compressed copy of the database once a day, keeping the last 7.
  const backupDir = path.join(path.dirname(dir), "backups");
  const backup = async () => {
    try {
      await mkdir(backupDir, { recursive: true });
      const files = (await readdir(backupDir)).filter((f) => f.endsWith(".tar.gz")).sort();
      const today = `kite-${new Date().toISOString().slice(0, 10)}.tar.gz`;
      if (files.includes(today)) return;
      const blob = await db.dumpDataDir("gzip");
      await writeFile(path.join(backupDir, today), Buffer.from(await blob.arrayBuffer()));
      for (const old of [...files, today].sort().slice(0, -7)) await rm(path.join(backupDir, old), { force: true });
      say(`backup written: ${today}`);
    } catch (e) {
      say(`backup failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  setTimeout(backup, 5 * 60_000);
  const backups = setInterval(backup, 6 * 3600_000);

  for (const sig of ["SIGTERM", "SIGINT"] as const)
    process.once(sig, () => {
      close(sig).finally(() => process.exit(0));
    });
}
