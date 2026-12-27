import "server-only";
import { q, q1 } from "./db";
import { wid } from "./tenant";

export type LedgerRow = { id: string; delta: number; reason: string; note: string; created_at: Date };

export async function balance(): Promise<number> {
  return (await q1<{ credits: number }>("SELECT credits FROM workspaces WHERE id = $1", [wid()]))?.credits ?? 0;
}

/** Takes credits for a post that is about to be made. False when there are not enough. One statement, so two runs cannot both spend the last credits. */
export async function reserve(amount: number, ref: string, note: string): Promise<boolean> {
  const r = await q1(
    `WITH w AS (UPDATE workspaces SET credits = credits - $2::int WHERE id = $1 AND credits >= $2::int RETURNING id)
     INSERT INTO credit_ledger (workspace_id, delta, reason, ref, note, settled) SELECT id, -$2::int, 'post', $3, $4, false FROM w RETURNING id`,
    [wid(), amount, ref, note],
  );
  return !!r;
}
/** The post exists: the credits stay spent. */
export const settle = (ref: string) => q("UPDATE credit_ledger SET settled = true WHERE workspace_id = $1 AND reason = 'post' AND ref = $2", [wid(), ref]);

/** Adds credits once per reason and ref, however often it is called. Returns false for a repeat. */
export async function addCredits(workspaceId: string, amount: number, reason: "welcome" | "recharge" | "refund" | "gift", ref: string, note: string): Promise<boolean> {
  const r = await q1(
    `WITH l AS (INSERT INTO credit_ledger (workspace_id, delta, reason, ref, note) VALUES ($1, $2, $3, $4, $5)
                ON CONFLICT (workspace_id, reason, ref) DO NOTHING RETURNING workspace_id, delta)
     UPDATE workspaces w SET credits = w.credits + l.delta FROM l WHERE w.id = l.workspace_id RETURNING w.id`,
    [workspaceId, amount, reason, ref, note],
  );
  return !!r;
}

/** Gives back the credits of a post that was not made. */
export async function giveBack(ref: string, note: string): Promise<void> {
  const r = await q1<{ delta: number }>("UPDATE credit_ledger SET settled = true WHERE workspace_id = $1 AND reason = 'post' AND ref = $2 AND NOT settled RETURNING delta", [wid(), ref]);
  if (r) await addCredits(wid(), -r.delta, "refund", ref, note);
}

/** Credits still held for work that stopped without finishing (a restart in the middle) go back to the customer. */
export async function refundLost(): Promise<void> {
  const rows = await q<{ workspace_id: string; ref: string; delta: number }>(
    "UPDATE credit_ledger SET settled = true WHERE NOT settled AND created_at < now() - interval '40 minutes' RETURNING workspace_id, ref, delta",
  );
  for (const r of rows) await addCredits(r.workspace_id, -r.delta, "refund", r.ref, "The post was interrupted");
}

export const ledger = (n = 50) => q<LedgerRow>("SELECT id, delta, reason, note, created_at FROM credit_ledger WHERE workspace_id = $1 ORDER BY id DESC LIMIT $2", [wid(), n]);
