import Header from "@/components/Header";
import { LiveProvider } from "@/components/Live";
import TopUp from "@/components/TopUp";
import { isAdmin, withUser } from "@/lib/auth";
import { getBilling, paymentsReady } from "@/lib/billing";
import { getSettings } from "@/lib/brand";
import { q1 } from "@/lib/db";
import { gstPercent } from "@/lib/env";
import { unseen } from "@/lib/notices";
import { getRunStatus } from "@/lib/status";
import { wid } from "@/lib/tenant";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  return withUser(async (u) => {
    const [{ plan }, run, fresh, bill, conns] = await Promise.all([getSettings(), getRunStatus(), unseen(), getBilling(), q1<{ n: number }>("SELECT count(*)::int AS n FROM accounts WHERE workspace_id = $1", [wid()])]);
    const platforms = Math.max(1, conns?.n ?? 0);
    return (
      <LiveProvider initial={{ run: run ? JSON.parse(JSON.stringify(run)) : null, credits: u.credits, fresh }}>
        <Header name={u.name} email={u.email} admin={isAdmin(u)} plan={plan} platforms={platforms} />
        <main className="page">{children}</main>
        <TopUp open={paymentsReady()} gstPercent={gstPercent()} contact={bill.contact ?? ""} hasAuto={!!bill.token_id} credits={u.credits} plan={plan} platforms={platforms} />
      </LiveProvider>
    );
  });
}
