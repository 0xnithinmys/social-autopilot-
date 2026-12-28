"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { beginCheckout, finishCheckout } from "@/app/(app)/billing/actions";
import { averageCredits, packFor, type Plan, runway } from "@/lib/plan";
import { PACK_IDS, type PackId, PACKS, packTotal, rupees } from "@/lib/pricing";
import { KiteMark, Spool } from "./Kite";

type RazorpayResult = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayWindow = { open(): void; on(event: string, fn: (r: { error?: { description?: string } }) => void): void };
declare global {
  interface Window {
    Razorpay?: new (o: Record<string, unknown>) => RazorpayWindow;
  }
}

const loadRazorpay = () =>
  new Promise<void>((ok, no) => {
    if (window.Razorpay) return ok();
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => ok();
    s.onerror = () => {
      s.remove();
      no(new Error("The payment window could not be loaded. Check your internet connection."));
    };
    document.body.append(s);
  });

const until = (days: number) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", ...(days > 300 ? { year: "numeric" } : {}) }).format(new Date(Date.now() + days * 86_400_000));

export type BuyProps = { open: boolean; gstPercent: number; contact: string; hasAuto: boolean; credits: number; plan: Plan; platforms: number };

/** Choose a pack, say whether it should repeat by itself, pay. Every pack is shown as days of posting on this customer's own plan. */
export default function BuyCredits({ open, gstPercent, contact: known, hasAuto, credits, plan, platforms, heading, onHide, onShow, onDone }: BuyProps & { heading?: boolean; onHide?: () => void; onShow?: () => void; onDone?: () => void }) {
  const router = useRouter();
  const id = useId();
  const best = packFor(plan, platforms);
  const [pack, setPack] = useState<PackId>(best);
  // Off until the customer switches it on: agreeing to automatic charges has to be their own click.
  const [auto, setAuto] = useState(false);
  const [how, setHow] = useState<"upi" | "card">("upi");
  const [contact, setContact] = useState(known);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [paid, setPaid] = useState<{ added: number; days: number; waiting: boolean } | null>(null);
  const { gst, total } = packTotal(pack, gstPercent);
  const covers = (id: PackId) => runway(PACKS[id].credits, plan, platforms);
  const after = runway(credits + PACKS[pack].credits, plan, platforms);

  const pay = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    let ended = false;
    try {
      const r = await beginCheckout({ pack, save: auto ? how : "", contact });
      if ("error" in r) throw new Error(r.error);
      await loadRazorpay();
      const c = r.checkout;
      const w = new window.Razorpay!({
        key: c.key, order_id: c.orderId, amount: c.amount, currency: "INR", name: "Guava Kite", description: c.description, theme: { color: "#111b2e" },
        prefill: { name: c.name, email: c.email, contact: c.contact },
        ...(c.recurring ? { customer_id: c.customerId, recurring: "1" } : {}),
        modal: {
          ondismiss: () => {
            if (ended) return;
            setBusy(false);
            onShow?.();
          },
        },
        handler: async (x: RazorpayResult) => {
          ended = true;
          const f = await finishCheckout(x.razorpay_order_id, x.razorpay_payment_id, x.razorpay_signature).catch(() => ({ error: "We could not confirm the payment yet. If money left your account, your credits arrive within the hour." }));
          setBusy(false);
          if ("error" in f) setError(f.error);
          else setPaid({ added: PACKS[pack].credits, days: after.days, waiting: f.status !== "paid" });
          onShow?.();
          router.refresh();
        },
      });
      w.on("payment.failed", (x) => setError(x.error?.description ?? "The payment did not go through. You can try again."));
      onHide?.();
      w.open();
    } catch (x) {
      setBusy(false);
      setError(x instanceof Error ? x.message : "Something went wrong. Try again.");
    }
  };

  if (paid)
    return (
      <div className="thanks" role="status">
        <div className="thanks-sky" aria-hidden="true">
          {!paid.waiting && Array.from({ length: 18 }, (_, i) => <i key={i} style={{ "--i": i, left: `${(i * 37) % 100}%` } as React.CSSProperties} />)}
          <span>
            <KiteMark size={120} />
          </span>
        </div>
        <h2>{paid.waiting ? "Your bank is confirming" : `${paid.added.toLocaleString("en-IN")} credits added`}</h2>
        <p>{paid.waiting ? "The credits arrive in a few minutes. You can close this." : `Your posts are covered until about ${until(paid.days)}.`}</p>
        <button type="button" className="btn ink" onClick={() => (onDone ? onDone() : setPaid(null))}>
          Done
        </button>
      </div>
    );

  return (
    <form onSubmit={pay} className="buy">
      {heading && (
        <header>
          <h2>Add credits</h2>
          <p>
            {credits ? `You have ${credits.toLocaleString("en-IN")} left.` : "You have none left."} Credits do not expire.
          </p>
        </header>
      )}
      <div className="packs" role="radiogroup" aria-label="Credit packs">
        {PACK_IDS.map((id) => {
          const c = covers(id);
          return (
            <label key={id} className={id === pack ? "on" : ""}>
              <input type="radio" name="pack" checked={id === pack} onChange={() => setPack(id)} />
              <Spool fill={[0.18, 0.55, 1][PACK_IDS.indexOf(id)]} />
              <span className="pack-what">
                <b>
                  {c.days} days <small>of posts</small>
                </b>
                <span>
                  {PACKS[id].credits.toLocaleString("en-IN")} credits, about {c.posts} posts
                </span>
              </span>
              <span className="pack-price">
                <b>{rupees(PACKS[id].inr * 100)}</b>
                <span>{rupees(Math.round((PACKS[id].inr / PACKS[id].credits) * averageCredits(plan, platforms)) * 100)} a post</span>
              </span>
              {id === best && c.days >= 30 && <em>Covers a full month of your plan</em>}
            </label>
          );
        })}
      </div>

      {!hasAuto && (
        <div className={`auto-box${auto ? " on" : ""}`}>
          <label className="switch-row">
            <span>
              <b>Never run out</b>
              <small>Buy this pack again by itself when credits run low</small>
            </span>
            <input type="checkbox" role="switch" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
          </label>
          {auto && (
            <div className="auto-how">
              <div className="tabs" role="radiogroup" aria-label="Pay automatically with">
                {([["upi", "UPI Autopay"], ["card", "Card"]] as const).map(([id, n]) => (
                  <label key={id}>
                    <input type="radio" name="how" checked={how === id} onChange={() => setHow(id)} />
                    <span>{n}</span>
                  </label>
                ))}
              </div>
              <p>
                You allow Guava Kite to charge {rupees(total)} for {PACKS[pack].credits} credits each time they are about to run out, at most twice in 30 days. Your bank tells you 24 hours before. Stop it any time here or in your {how === "upi" ? "UPI" : "bank"} app.
              </p>
            </div>
          )}
        </div>
      )}

      <div className="buy-end">
        <div className="field">
          <label htmlFor={id}>Mobile number</label>
          <input id={id} type="tel" value={contact} onChange={(e) => setContact(e.target.value)} placeholder="98765 43210" autoComplete="tel" required />
        </div>
        <button className="btn credit big" disabled={busy || !open}>
          {busy ? "Opening payment..." : `Pay ${rupees(total)}`}
        </button>
        <p className="after">
          Covered until about <b suppressHydrationWarning>{until(after.days)}</b> on your plan{gst ? `. Includes ${rupees(gst)} GST` : ""}. Paid through Razorpay by UPI, card or net banking.
        </p>
        {!open && <p className="msg">Payments open soon. Your free credits work already.</p>}
        {error && (
          <p className="msg bad" role="alert">
            {error}
          </p>
        )}
      </div>
    </form>
  );
}
