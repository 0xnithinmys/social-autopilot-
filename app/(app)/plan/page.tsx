import { savePlanForm } from "@/app/actions";
import { PageHead } from "@/components/PageHead";
import PlanForm from "@/components/PlanForm";
import { withUser } from "@/lib/auth";
import { getSettings } from "@/lib/brand";
import { q } from "@/lib/db";
import { localParts } from "@/lib/schedule";
import { wid } from "@/lib/tenant";

export const metadata = { title: "Plan" };

export default async function PlanPage() {
  return withUser(async (u) => {
    const { plan, brand } = await getSettings();
    const n = await q("SELECT 1 FROM accounts WHERE workspace_id = $1", [wid()]);
    return (
      <>
        <PageHead title="Posting plan" about="Kite writes each post on the morning it goes out, so you can still change it." />
        <PlanForm plan={plan} timeZone={brand.timeZone} platforms={Math.max(1, n.length)} credits={u.credits} today={localParts(new Date(), brand.timeZone).day} action={savePlanForm} submit="Save plan" busy="Saving..." />
      </>
    );
  });
}
