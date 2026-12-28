import "server-only";
import { listConnections } from "./accounts";
import { getBilling } from "./billing";
import { getSettings } from "./brand";
import { balance } from "./credits";
import { q, q1 } from "./db";
import { activePlatforms } from "./env";
import { daysUntil, PLATFORM_LABEL } from "./format";
import { runway } from "./plan";
import { wid } from "./tenant";

/** Something the customer should do. `href` is a page, or "topup" for the recharge sheet. */
export type Todo = { id: string; tone: "bad" | "credit" | "plain"; title: string; text: string; label: string; href: string };
/** Something that happened. */
export type News = { id: string; kind: "published" | "ready" | "paid" | "refund" | "problem" | "note"; title: string; text: string; href: string | null; at: string; fresh: boolean };

/** What needs the customer, the most important first. Empty when everything runs by itself. */
export async function todos(): Promise<Todo[]> {
  const [{ plan }, conns, bill, credits, posts] = await Promise.all([
    getSettings(), listConnections(), getBilling(), balance(),
    q1<{ failed: number; failed_id: string | null; drafts: number; draft_id: string | null }>(
      `SELECT count(*) FILTER (WHERE status = 'failed')::int AS failed, (array_agg(id ORDER BY scheduled_at DESC) FILTER (WHERE status = 'failed'))[1] AS failed_id,
              count(*) FILTER (WHERE status = 'draft')::int AS drafts, (array_agg(id ORDER BY created_at DESC) FILTER (WHERE status = 'draft'))[1] AS draft_id
         FROM posts WHERE workspace_id = $1 AND status IN ('failed', 'draft')`, [wid()],
    ),
  ]);
  const out: Todo[] = [];
  const left = runway(credits, plan, Math.max(1, conns.length));
  if (!left.posts) out.push({ id: "empty", tone: "credit", title: "You are out of credits", text: "Kite has stopped writing. Recharge and it carries on with your plan.", label: "Recharge", href: "topup" });
  for (const p of activePlatforms()) {
    const c = conns.find((x) => x.platform === p);
    const days = daysUntil(c?.expires_at);
    // One connected platform is enough. The others are offered in Settings.
    if (!c) (conns.length || p !== activePlatforms()[0]) || out.push({ id: `connect-${p}`, tone: "plain", title: `Connect ${PLATFORM_LABEL[p]}`, text: "Until then your posts wait as drafts.", label: "Connect", href: "/settings" });
    else if (days !== null && days < 0) out.push({ id: `expired-${p}`, tone: "bad", title: `${PLATFORM_LABEL[p]} needs a new sign-in`, text: "Your posts cannot go out until you connect again.", label: "Reconnect", href: "/settings" });
    else if (days !== null && days < 10 && !c.has_refresh && p === "linkedin") out.push({ id: `soon-${p}`, tone: "plain", title: `${PLATFORM_LABEL[p]} access ends in ${days} ${days === 1 ? "day" : "days"}`, text: "Sign in once more to keep posting.", label: "Reconnect", href: "/settings" });
  }
  if (posts?.failed) out.push({ id: "failed", tone: "bad", title: posts.failed === 1 ? "A post did not go out" : `${posts.failed} posts did not go out`, text: "Open it to see why and try again.", label: "Open", href: posts.failed === 1 ? `/posts/${posts.failed_id}` : "/posts?show=failed" });
  if (bill.last_error) out.push({ id: "auto", tone: "credit", title: "Automatic recharge needs a look", text: bill.last_error, label: "Open billing", href: "/billing" });
  if (left.posts && left.days <= 5 && !(bill.auto_on && bill.token_id)) out.push({ id: "low", tone: "credit", title: `Posts covered for ${left.days || 1} more ${left.days > 1 ? "days" : "day"}`, text: `${credits} credits are left.`, label: "Recharge", href: "topup" });
  if (posts?.drafts) out.push({ id: "drafts", tone: "plain", title: posts.drafts === 1 ? "A draft is waiting for you" : `${posts.drafts} drafts are waiting for you`, text: "Read it, then publish or schedule it.", label: "Review", href: posts.drafts === 1 ? `/posts/${posts.draft_id}` : "/posts?show=draft" });
  return out;
}

const NEWS = `
  SELECT 'p' || id AS id, 'published' AS kind, CASE platform WHEN 'instagram' THEN 'Published on Instagram' WHEN 'threads' THEN 'Published on Threads' WHEN 'x' THEN 'Published on X' ELSE 'Published on LinkedIn' END AS title, topic->>'title' AS text, '/posts/' || id AS href, published_at AS at FROM posts WHERE workspace_id = $1 AND status = 'published'
  UNION ALL SELECT 'w' || id, 'ready', CASE status WHEN 'draft' THEN 'Draft ready' ELSE 'Post written and scheduled' END, topic->>'title', '/posts/' || id, created_at FROM posts WHERE workspace_id = $1 AND status IN ('draft', 'scheduled')
  UNION ALL SELECT 'm' || id, 'paid', credits || ' credits added', CASE kind WHEN 'auto' THEN 'Automatic recharge' ELSE 'Thank you for your recharge' END, '/billing', paid_at FROM payments WHERE workspace_id = $1 AND status = 'paid'
  UNION ALL SELECT 'c' || id, 'refund', delta || CASE reason WHEN 'refund' THEN ' credits returned' ELSE ' credits added' END, note, '/billing', created_at FROM credit_ledger WHERE workspace_id = $1 AND reason IN ('refund', 'gift', 'welcome')
  UNION ALL SELECT 'l' || id, CASE level WHEN 'info' THEN 'note' ELSE 'problem' END, message, '', NULL, at FROM job_log WHERE workspace_id = $1 AND (level <> 'info' OR message LIKE 'Automatic recharge%' OR message LIKE '%new topics%')`;

/** What happened lately, the newest first. */
export async function news(n = 25): Promise<News[]> {
  const rows = await q<Omit<News, "at"> & { at: Date }>(
    `SELECT n.*, n.at > w.seen_at AS fresh FROM (${NEWS}) n, workspaces w WHERE w.id = $1 AND n.at > now() - interval '60 days' ORDER BY n.at DESC LIMIT $2`, [wid(), n],
  );
  return rows.map((r) => ({ ...r, at: new Date(r.at).toISOString() }));
}
export const unseen = async () => (await q1<{ n: number }>(`SELECT count(*)::int AS n FROM (${NEWS}) n, workspaces w WHERE w.id = $1 AND n.at > w.seen_at`, [wid()]))?.n ?? 0;
export const markSeen = () => q("UPDATE workspaces SET seen_at = now() WHERE id = $1", [wid()]);
