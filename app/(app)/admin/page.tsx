import { notFound } from "next/navigation";
import { isAdmin, withUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { fmtTime } from "@/lib/format";
import { rupees } from "@/lib/pricing";
import { PageHead } from "@/components/PageHead";
import GiftForm from "./GiftForm";

export const metadata = { title: "Admin" };

type Row = { id: string; email: string; name: string; company: string | null; joined: Date; credits: number; onboarded: boolean; linkedin: boolean; auto_on: boolean; posts: number; cost: number; paid: number };

// For the owner of Kite only (ADMIN_EMAILS). The one page that reads across customers.
export default async function AdminPage() {
  return withUser(async (u) => {
    if (!isAdmin(u)) notFound();
    const [rows, problems] = await Promise.all([
      q<Row>(
        `SELECT w.id, u.email, u.name, w.brand->>'companyName' AS company, u.created_at AS joined, w.credits, w.onboarded_at IS NOT NULL AS onboarded,
                EXISTS (SELECT 1 FROM accounts a WHERE a.workspace_id = w.id) AS linkedin, COALESCE(b.auto_on, false) AS auto_on,
                COALESCE(p.n, 0)::int AS posts, COALESCE(p.cost, 0)::float AS cost, COALESCE(m.paid, 0)::int AS paid
           FROM workspaces w JOIN users u ON u.id = w.owner_id LEFT JOIN billing b ON b.workspace_id = w.id
           LEFT JOIN (SELECT workspace_id, count(*) AS n, sum((agent_trace->'cost'->>'totalInr')::numeric) AS cost FROM posts WHERE created_at > now() - interval '30 days' GROUP BY 1) p ON p.workspace_id = w.id
           LEFT JOIN (SELECT workspace_id, sum(amount_paise - gst_paise) AS paid FROM payments WHERE status = 'paid' AND paid_at > now() - interval '30 days' GROUP BY 1) m ON m.workspace_id = w.id
          ORDER BY u.created_at DESC LIMIT 300`,
      ),
      q<{ id: string; at: Date; level: string; message: string; detail: { error?: string } | null }>("SELECT id, at, level, message, detail FROM job_log WHERE level = 'error' AND at > now() - interval '7 days' ORDER BY at DESC LIMIT 20"),
    ]);
    const sum = (k: "posts" | "cost" | "paid") => rows.reduce((s, r) => s + r[k], 0);
    return (
      <>
        <PageHead title="Customers" about={`Last 30 days: ${rupees(sum("paid"))} income, ${rupees(Math.round(sum("cost") * 100))} AI cost, ${sum("posts")} posts from ${rows.length} customers.`} />
        <div className="table">
          <table>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Joined</th>
                <th>Setup</th>
                <th className="num">Credits</th>
                <th className="num">Posts</th>
                <th className="num">AI cost</th>
                <th className="num">Paid</th>
                <th>Gift credits</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <b>{r.company || r.name}</b>
                    <small>{r.email}</small>
                  </td>
                  <td>{fmtTime(r.joined, "Asia/Kolkata")}</td>
                  <td>{!r.onboarded ? "Not finished" : r.linkedin ? `Connected${r.auto_on ? ", auto-recharge" : ""}` : "Not connected"}</td>
                  <td className="num">{r.credits}</td>
                  <td className="num">{r.posts}</td>
                  <td className="num">{rupees(Math.round(r.cost * 100))}</td>
                  <td className="num">{rupees(r.paid)}</td>
                  <td>
                    <GiftForm workspace={r.id} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {problems.length > 0 && (
          <section className="block">
            <h2>Problems this week</h2>
            <ul className="book">
              {problems.map((p) => (
                <li key={p.id}>
                  <span>
                    {p.message}
                    <small>{(p.detail?.error ?? "").slice(0, 240)}</small>
                  </span>
                  <small>{fmtTime(p.at, "Asia/Kolkata")}</small>
                </li>
              ))}
            </ul>
          </section>
        )}
      </>
    );
  });
}
