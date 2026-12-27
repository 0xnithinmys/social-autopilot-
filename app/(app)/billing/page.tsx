import BuyCredits from "@/components/BuyCredits";
import { PageHead } from "@/components/PageHead";
import { listConnections } from "@/lib/accounts";
import { withUser } from "@/lib/auth";
import { getBilling, payments, paymentsReady } from "@/lib/billing";
import { getSettings } from "@/lib/brand";
import { ledger } from "@/lib/credits";
import { gstPercent } from "@/lib/env";
import { fmtTime } from "@/lib/format";
import { runway } from "@/lib/plan";
import { isPack, PACKS, packTotal, rupees } from "@/lib/pricing";
import AutoRecharge from "./AutoRecharge";

export const metadata = { title: "Credits and payments" };

export default async function BillingPage() {
  return withUser(async (u) => {
    const [{ brand, plan }, b, pays, book, conns] = await Promise.all([getSettings(), getBilling(), payments(), ledger(40), listConnections()]);
    const platforms = Math.max(1, conns.length);
    const pack = isPack(b.auto_pack) ? b.auto_pack : "growth";
    const { days } = runway(u.credits, plan, platforms);
    return (
      <>
        <PageHead title={`${u.credits.toLocaleString("en-IN")} credits`} about={`${days ? `They cover about ${days} ${days === 1 ? "day" : "days"} of posts. ` : ""}You pay only for posts that are made: if one fails, its credits come back.`} />
        <div className="bill">
          <section className="bill-buy">
            <BuyCredits open={paymentsReady()} gstPercent={gstPercent()} contact={b.contact ?? ""} hasAuto={!!b.token_id} credits={u.credits} plan={plan} platforms={platforms} />
          </section>
          <div className="bill-side">
            {b.token_id && (
              <section>
                <h2>Automatic recharge</h2>
                <AutoRecharge on={b.auto_on} limit={b.monthly_limit} text={`${PACKS[pack].credits} credits for ${rupees(packTotal(pack, gstPercent()).total)} by ${b.method === "upi" ? "UPI Autopay" : "card"}, about 4 days before your credits run out.`} problem={b.last_error} />
              </section>
            )}
            {pays.length > 0 && (
              <section>
                <h2>Payments</h2>
                <ul className="book">
                  {pays.map((p) => (
                    <li key={p.id}>
                      <span>
                        {p.credits} credits{p.kind === "auto" ? ", automatic" : ""}
                        <small>
                          {fmtTime(p.paid_at ?? p.created_at, brand.timeZone)}
                          {p.payment_id ? `, ${p.payment_id}` : ""}
                          {p.gst_paise ? `, includes ${rupees(p.gst_paise)} GST` : ""}
                        </small>
                      </span>
                      <b>
                        {rupees(p.amount_paise)}
                        {p.status !== "paid" && <small className={p.status === "failed" ? "red" : ""}>{p.status === "created" ? "On its way" : "Failed"}</small>}
                      </b>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section>
              <h2>Credits in and out</h2>
              <ul className="book">
                {book.map((r) => (
                  <li key={r.id}>
                    <span>
                      {r.note || r.reason}
                      <small>{fmtTime(r.created_at, brand.timeZone)}</small>
                    </span>
                    <b className={r.delta > 0 ? "in" : ""}>{r.delta > 0 ? `+${r.delta}` : `\u2212${-r.delta}`}</b>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </>
    );
  });
}
