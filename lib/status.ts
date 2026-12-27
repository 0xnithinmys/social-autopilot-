import "server-only";
import { q, q1 } from "./db";
import { wid } from "./tenant";

/** The visible steps of a run, in order. */
export const STEPS = [
  { id: "access", label: "Checking account access" },
  { id: "research", label: "Editor: choosing the topic" },
  { id: "write", label: "Writer: drafting the post" },
  { id: "design", label: "Designer: making the images" },
  { id: "schedule", label: "Choosing the posting time" },
  { id: "publish", label: "Publishing" },
] as const;
export type StepId = (typeof STEPS)[number]["id"];
export type Outcome = "ok" | "error" | "nothing";

export type RunStatus = {
  running: boolean;
  trigger: string | null;
  step: StepId | null;
  detail: string | null;
  done: StepId[];
  started_at: Date | null;
  updated_at: Date | null;
  finished_at: Date | null;
  outcome: Outcome | null;
  message: string | null;
};

/** Progress of one run, written to run_status so the dashboard can show it live. Never throws. */
export class Run {
  private done: StepId[] = [];
  private current: StepId | null = null;

  static async start(trigger: string): Promise<Run> {
    const r = new Run();
    await safe(
      q(
        `INSERT INTO run_status (workspace_id, running, trigger, started_at, updated_at) VALUES ($1, true, $2, now(), now())
         ON CONFLICT (workspace_id) DO UPDATE SET running = true, trigger = EXCLUDED.trigger, step = NULL, detail = NULL, done = '[]',
           started_at = now(), updated_at = now(), finished_at = NULL, outcome = NULL, message = NULL`,
        [wid(), trigger],
      ),
    );
    return r;
  }

  async step(id: StepId, detail: string | null = null): Promise<void> {
    if (this.current && this.current !== id && !this.done.includes(this.current)) this.done.push(this.current);
    this.current = id;
    await safe(q("UPDATE run_status SET step = $2, detail = $3, done = $4, updated_at = now() WHERE workspace_id = $1", [wid(), id, detail, JSON.stringify(this.done)]));
  }

  async finish(outcome: Outcome, message: string | null): Promise<void> {
    if (outcome !== "error" && this.current && !this.done.includes(this.current)) this.done.push(this.current);
    await safe(
      q("UPDATE run_status SET running = false, step = $2, done = $3, finished_at = now(), updated_at = now(), outcome = $4, message = $5 WHERE workspace_id = $1", [
        wid(),
        outcome === "error" ? this.current : null,
        JSON.stringify(this.done),
        outcome,
        message,
      ]),
    );
  }
}

export async function getRunStatus(): Promise<RunStatus | null> {
  const s = await q1<RunStatus>("SELECT running, trigger, step, detail, done, started_at, updated_at, finished_at, outcome, message FROM run_status WHERE workspace_id = $1", [wid()]).catch(() => null);
  // A run that stopped reporting for 10 minutes crashed or was cut off.
  if (s?.running && s.updated_at && Date.now() - new Date(s.updated_at).getTime() > 10 * 60_000) {
    return { ...s, running: false, outcome: "error", message: "The last run stopped without finishing. It will try again on the next scheduled run." };
  }
  return s;
}

async function safe(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    console.error("[autopilot] could not write run status", e);
  }
}
