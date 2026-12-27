import "server-only";
import { q } from "./db";
import { maybeWid } from "./tenant";

type Level = "info" | "warn" | "error";

/** Writes to the job log shown on the Activity page (and to stdout for Azure log stream). */
export async function log(level: Level, message: string, detail?: unknown): Promise<void> {
  const line = `[autopilot] ${level.toUpperCase()} ${message}`;
  if (level === "error") console.error(line, detail ?? "");
  else console.log(line, detail ?? "");
  try {
    await q("INSERT INTO job_log (workspace_id, level, message, detail) VALUES ($1, $2, $3, $4)", [
      maybeWid(),
      level,
      message.slice(0, 1000),
      detail === undefined ? null : JSON.stringify(detail, errorReplacer),
    ]);
  } catch (e) {
    console.error("[autopilot] could not write job_log", e);
  }
}

function errorReplacer(_k: string, v: unknown) {
  return v instanceof Error ? { name: v.name, message: v.message } : v;
}

export function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
