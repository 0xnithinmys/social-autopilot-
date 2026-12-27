// Applies db/schema.sql to DATABASE_URL. Usage: DATABASE_URL=... npm run db:migrate
import { readFile } from "node:fs/promises";
import pg from "pg";

// Locally, fall back to .env.local so `npm run db:migrate` just works. Real environment variables win.
try {
  process.loadEnvFile?.(new URL("../.env.local", import.meta.url));
} catch {}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const sql = await readFile(new URL("../db/schema.sql", import.meta.url), "utf8");
const client = new pg.Client({
  connectionString: url,
  ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: true },
});
await client.connect();
try {
  await client.query(sql);
  console.log("Schema applied.");
} finally {
  await client.end();
}
