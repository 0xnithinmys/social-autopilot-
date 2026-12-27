import { currentUser } from "@/lib/auth";
import { q1 } from "@/lib/db";
import { unseen } from "@/lib/notices";
import { getRunStatus } from "@/lib/status";
import { inWorkspace, wid } from "@/lib/tenant";

// What the header shows live: the post being written, the credits and the number of new notifications.
export async function GET() {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Not signed in" }, { status: 401 });
  const body = await inWorkspace(u.workspaceId, async () => {
    const [run, fresh] = await Promise.all([getRunStatus(), unseen()]);
    const made = run && !run.running && run.outcome === "ok" && run.started_at ? await q1<{ id: string }>("SELECT id FROM posts WHERE workspace_id = $1 AND created_at >= $2 ORDER BY created_at DESC LIMIT 1", [wid(), run.started_at]) : null;
    return { run, postId: made?.id ?? null, credits: u.credits, fresh };
  });
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}
