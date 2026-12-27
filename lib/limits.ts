import "server-only";
import { headers } from "next/headers";
import { q1 } from "./db";

/** Counts one try. False once there were more than `max` in the window. */
export async function allow(key: string, max: number, minutes: number): Promise<boolean> {
  const r = await q1<{ n: number }>(
    `INSERT INTO rate_limits (key, n) VALUES ($1, 1)
     ON CONFLICT (key) DO UPDATE SET
       n = CASE WHEN rate_limits.window_start < now() - make_interval(mins => $2) THEN 1 ELSE rate_limits.n + 1 END,
       window_start = CASE WHEN rate_limits.window_start < now() - make_interval(mins => $2) THEN now() ELSE rate_limits.window_start END
     RETURNING n`,
    [key, minutes],
  );
  return (r?.n ?? 1) <= max;
}

/** The visitor's address. The proxy in front of the app adds the real one last; earlier entries can be made up. */
export async function clientIp(): Promise<string> {
  const last = (await headers()).get("x-forwarded-for")?.split(",").pop()?.trim() ?? "local";
  return last.replace(/^(\d+\.\d+\.\d+\.\d+):\d+$/, "$1");
}
