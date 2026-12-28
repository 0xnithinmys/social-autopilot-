import "server-only";
import { createHmac } from "node:crypto";
import { addCredits, balance } from "./credits";
import { q, q1 } from "./db";
import { env, envOr, gstPercent } from "./env";
import { errMsg, log } from "./log";
import { sendMail } from "./mail";
import { addDays, averageCredits, type Plan, postsIn } from "./plan";
import { creditsFor, isPack, type PackId, PACKS, packTotal, rupees } from "./pricing";
import { safeEqual } from "./session";
import { inWorkspace, wid } from "./tenant";

/**
 * Credits are bought through Razorpay. Money is only ever trusted from Razorpay itself: a payment is looked up there
 * before credits are added, and the ledger's unique key makes sure one order adds credits once, however many times
 * the browser, the webhook and the hourly check report it.
 *
 * Automatic recharge uses a saved UPI Autopay or card mandate. Indian rules require a notice 24 hours before every
 * automatic debit (Razorpay sends it and debits 25 to 36 hours later), so the charge starts while there are still
 * credits for the next few days.
 */
export type Method = "upi" | "card";
export type Payment = { id: string; workspace_id: string | null; email: string; kind: "manual" | "auto"; pack: string; credits: number; amount_paise: number; gst_paise: number; save_method: Method | null; order_id: string | null; payment_id: string | null; status: "created" | "paid" | "failed"; error: string | null; created_at: Date; paid_at: Date | null };
export type Billing = { customer_id: string | null; contact: string | null; token_id: string | null; method: Method | null; auto_on: boolean; auto_pack: string | null; monthly_limit: number; fails: number; last_error: string | null };
type RzpPayment = { id: string; order_id: string; amount: number; currency: string; status: string; method?: string; token_id?: string | null; customer_id?: string | null; error_description?: string | null };

/** Start an automatic recharge when credits cover fewer days than this. */
export const AUTO_LEAD_DAYS = 4;

export const paymentsReady = () => Boolean(process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim());

async function rzp<T>(path: string, body?: unknown, method = body ? "POST" : "GET"): Promise<T> {
  const res = await fetch(`${envOr("RAZORPAY_API_BASE", "https://api.razorpay.com/v1")}${path}`, {
    method,
    headers: { Authorization: `Basic ${Buffer.from(`${env("RAZORPAY_KEY_ID")}:${env("RAZORPAY_KEY_SECRET")}`).toString("base64")}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const text = await res.text();
  if (!res.ok) {
    let why = text.slice(0, 200);
    try {
      why = JSON.parse(text).error.description ?? why;
    } catch {}
    throw new Error(`Razorpay: ${why}`);
  }
  return (text ? JSON.parse(text) : {}) as T;
}

export async function getBilling(): Promise<Billing> {
  return (
    (await q1<Billing>("SELECT customer_id, contact, token_id, method, auto_on, auto_pack, monthly_limit, fails, last_error FROM billing WHERE workspace_id = $1", [wid()])) ?? {
      customer_id: null, contact: null, token_id: null, method: null, auto_on: false, auto_pack: null, monthly_limit: 2, fails: 0, last_error: null,
    }
  );
}
export const payments = (n = 24) => q<Payment>("SELECT * FROM payments WHERE workspace_id = $1 AND (status <> 'created' OR kind = 'auto') ORDER BY created_at DESC LIMIT $2", [wid(), n]);

// ---------- buying a pack ----------

export type Checkout = { key: string; orderId: string; amount: number; name: string; email: string; contact: string; description: string; customerId?: string; recurring: boolean };

/** Creates the order the payment window opens with. `save` also sets up automatic recharge with that method. */
export async function startCheckout(o: { pack: PackId; save: Method | null; contact: string; name: string; email: string }): Promise<Checkout> {
  const { gst, total } = packTotal(o.pack, gstPercent());
  const p = PACKS[o.pack];
  let customerId: string | undefined;
  if (o.save) {
    const known = (await getBilling()).customer_id;
    customerId = known ?? (await rzp<{ id: string }>("/customers", { name: o.name.slice(0, 50), email: o.email, contact: o.contact, fail_existing: "0" })).id;
    await q(
      `INSERT INTO billing (workspace_id, customer_id, contact) VALUES ($1, $2, $3)
       ON CONFLICT (workspace_id) DO UPDATE SET customer_id = EXCLUDED.customer_id, contact = EXCLUDED.contact, updated_at = now()`,
      [wid(), customerId, o.contact],
    );
  }
  const row = (await q1<{ id: string }>(
    "INSERT INTO payments (workspace_id, email, kind, pack, credits, amount_paise, gst_paise, save_method) VALUES ($1, $2, 'manual', $3, $4, $5, $6, $7) RETURNING id",
    [wid(), o.email, o.pack, p.credits, total, gst, o.save],
  ))!;
  const order = await rzp<{ id: string }>("/orders", {
    amount: total, currency: "INR", receipt: row.id, payment_capture: true,
    notes: { payment: row.id },
    ...(o.save
      ? // The customer approves automatic charges up to exactly this pack's price, for 5 years.
        { customer_id: customerId, method: o.save, token: { max_amount: total, expire_at: Math.floor(Date.now() / 1000) + 5 * 365 * 86_400, frequency: "as_presented" } }
      : {}),
  });
  await q("UPDATE payments SET order_id = $2 WHERE id = $1 AND workspace_id = $3", [row.id, order.id, wid()]);
  return { key: env("RAZORPAY_KEY_ID"), orderId: order.id, amount: total, name: o.name, email: o.email, contact: o.contact, description: `${p.name}: ${p.credits} credits`, customerId, recurring: !!o.save };
}

const hmac = (secret: string, body: string) => createHmac("sha256", secret).update(body).digest("hex");
export const signatureOk = (orderId: string, paymentId: string, signature: string) => safeEqual(signature, hmac(env("RAZORPAY_KEY_SECRET"), `${orderId}|${paymentId}`));
export const webhookOk = (raw: string, signature: string) => safeEqual(signature, hmac(env("RAZORPAY_WEBHOOK_SECRET"), raw));

/** The browser says a payment went through. Checks the signature, then asks Razorpay itself. */
export async function confirmCheckout(orderId: string, paymentId: string, signature: string): Promise<"paid" | "waiting"> {
  if (!/^pay_\w+$/.test(paymentId) || !signatureOk(orderId, paymentId, signature)) throw new Error("This payment could not be verified.");
  const mine = await q1("SELECT 1 FROM payments WHERE order_id = $1 AND workspace_id = $2", [orderId, wid()]);
  if (!mine) throw new Error("This payment belongs to another account.");
  return (await applyPayment(await rzp<RzpPayment>(`/payments/${paymentId}`))) ? "paid" : "waiting";
}

/** Adds the credits for a captured payment, once. Safe to call any number of times. */
export async function applyPayment(p: RzpPayment): Promise<boolean> {
  if (p.status !== "captured") return false;
  const row = await q1<Payment>("SELECT * FROM payments WHERE order_id = $1", [p.order_id]);
  if (!row) return false;
  if (p.amount !== row.amount_paise || p.currency !== "INR") {
    await log("error", "A payment does not match its order", { order: p.order_id, payment: p.id });
    return false;
  }
  await q("UPDATE payments SET status = 'paid', payment_id = $2, paid_at = COALESCE(paid_at, now()), error = NULL WHERE id = $1", [row.id, p.id]);
  const ws = row.workspace_id;
  if (!ws) return true;
  const added = await addCredits(ws, row.credits, "recharge", row.id, `${isPack(row.pack) ? PACKS[row.pack].name : row.pack} pack${row.kind === "auto" ? " (automatic)" : ""}`);
  if (row.save_method && p.token_id)
    await q(
      `UPDATE billing SET token_id = $2, method = $3, auto_on = true, auto_pack = $4, fails = 0, last_error = NULL, updated_at = now()
        WHERE workspace_id = $1 AND token_id IS DISTINCT FROM $2`,
      [ws, p.token_id, row.save_method, row.pack],
    );
  if (row.kind === "auto") await q("UPDATE billing SET fails = 0, last_error = NULL, updated_at = now() WHERE workspace_id = $1", [ws]);
  if (added)
    await inWorkspace(ws, async () => {
      await log("info", `${row.credits} credits added${row.kind === "auto" ? " by automatic recharge" : ""} (${rupees(row.amount_paise)})`);
      await mailQuietly({ to: row.email, subject: `Payment received: ${row.credits} credits added`, lines: [`We received ${rupees(row.amount_paise)}${row.kind === "auto" ? " through your automatic recharge" : ""} and added ${row.credits} credits to your Kite account.`, `Payment reference: ${p.id}`], button: { label: "See billing", path: "/billing" } });
    });
  return true;
}

/** Razorpay retries a failed automatic debit by itself for up to 3 days; only then does it count as failed here. */
const RETRY_DAYS = 4;

export async function failPayment(orderId: string, why: string): Promise<void> {
  // In the payment window a customer can simply try again on the same order, so only automatic charges matter here.
  const row = await q1<Payment & { first: boolean }>(
    `UPDATE payments p SET error = $2, status = CASE WHEN p.created_at < now() - make_interval(days => $3) THEN 'failed' ELSE 'created' END
       FROM (SELECT id, error IS NULL AS first FROM payments WHERE order_id = $1) o
      WHERE p.id = o.id AND p.kind = 'auto' AND p.status = 'created' RETURNING p.*, o.first`,
    [orderId, why.slice(0, 300), RETRY_DAYS],
  );
  if (!row?.workspace_id) return;
  await inWorkspace(row.workspace_id, async () => {
    if (row.status === "failed") return autoFailed(row.email, why);
    if (!row.first) return;
    await log("warn", "The bank declined the automatic recharge; it is tried again over the next days", { reason: why });
    await mailQuietly({ to: row.email, subject: "Your bank declined the Guava Kite recharge", lines: ["The automatic recharge did not go through yet. It is tried again over the next days.", "Please check that the account or card has enough money."], button: { label: "See billing", path: "/billing" } });
  });
}

async function autoFailed(email: string, why: string) {
  // Two failures in a row switch it off: a cancelled or empty account must not be tried forever.
  const b = await q1<{ fails: number; auto_on: boolean }>("UPDATE billing SET fails = fails + 1, auto_on = auto_on AND fails + 1 < 2, last_error = $2, updated_at = now() WHERE workspace_id = $1 RETURNING fails, auto_on", [wid(), why.slice(0, 300)]);
  await log("warn", b?.auto_on ? "Automatic recharge failed; Kite tries once more tomorrow" : "Automatic recharge failed twice and is now off", { reason: why });
  await mailQuietly({ to: email, subject: "Your Guava Kite recharge did not go through", lines: [b?.auto_on ? "The automatic recharge failed. We will try once more tomorrow." : "The automatic recharge failed twice, so we switched it off.", "To keep your posts going out, you can recharge yourself in a minute."], button: { label: "Recharge now", path: "/billing" } });
}

const mailQuietly = (m: Parameters<typeof sendMail>[0]) => sendMail(m).catch((e) => console.error("[mail]", errMsg(e)));

// ---------- automatic recharge ----------

/** The credits the plan needs for the next days: below this, it is time to recharge. */
export function lowMark(plan: Plan, today: string, platforms: number): number {
  const posts = Math.max(1, postsIn(plan, addDays(today, 1), AUTO_LEAD_DAYS));
  return Math.ceil(posts * Math.max(averageCredits(plan, platforms), 0));
}

/** Called on every run. Starts at most one automatic charge at a time, or reminds by email when nothing is set up. */
export async function keepToppedUp(plan: Plan, today: string, platforms: number, paused: boolean): Promise<void> {
  if (paused) return;
  const need = Math.max(lowMark(plan, today, platforms), Math.min(...plan.kinds.map((k) => creditsFor(k, platforms))));
  if ((await balance()) >= need) return;
  const b = await getBilling();
  const who = await q1<{ email: string; name: string; reminded: boolean }>(
    "SELECT u.email, u.name, COALESCE(w.low_mail_at > now() - interval '5 days', false) AS reminded FROM workspaces w JOIN users u ON u.id = w.owner_id WHERE w.id = $1", [wid()],
  );
  if (!who) return;
  if (b.auto_on && b.token_id && b.customer_id && isPack(b.auto_pack) && paymentsReady()) return chargeSaved(b, b.auto_pack, who.email);
  if (who.reminded) return;
  await q("UPDATE workspaces SET low_mail_at = now() WHERE id = $1", [wid()]);
  await log("warn", "Credits are running low. Recharge to keep posting.");
  await mailQuietly({ to: who.email, subject: "Your Guava Kite credits are running low", lines: [`Hi ${who.name}, you have ${await balance()} credits left. That is less than your next few posts need.`, "Recharge now, or turn on automatic recharge so your posts never stop."], button: { label: "Recharge", path: "/billing" } });
}

async function chargeSaved(b: Billing, pack: PackId, email: string): Promise<void> {
  const recent = await q1<{ month: number; today: number }>(
    `SELECT count(*) FILTER (WHERE status = 'paid' AND created_at > now() - interval '30 days')::int AS month,
            count(*) FILTER (WHERE created_at > now() - interval '20 hours')::int AS today FROM payments WHERE workspace_id = $1 AND kind = 'auto'`,
    [wid()],
  );
  if ((recent?.today ?? 0) > 0) return;
  if ((recent?.month ?? 0) >= b.monthly_limit) {
    const told = await q1("SELECT 1 FROM job_log WHERE workspace_id = $1 AND message LIKE 'Automatic recharge is at%' AND at > now() - interval '3 days'", [wid()]);
    if (!told) await log("warn", `Automatic recharge is at your limit of ${b.monthly_limit} in 30 days. Raise the limit or recharge yourself.`);
    return;
  }
  // The charge uses what the customer approved. If the price or tax has gone up since, they have to approve again.
  const { gst, total } = packTotal(pack, gstPercent());
  // The unique index on open automatic payments makes this the only one in flight.
  const row = await q1<{ id: string }>(
    `INSERT INTO payments (workspace_id, email, kind, pack, credits, amount_paise, gst_paise) VALUES ($1, $2, 'auto', $3, $4, $5, $6)
     ON CONFLICT (workspace_id) WHERE kind = 'auto' AND status = 'created' DO NOTHING RETURNING id`,
    [wid(), email, pack, PACKS[pack].credits, total, gst],
  );
  if (!row) return;
  let asked = false;
  try {
    const t = await rzp<{ recurring_details?: { status?: string }; max_amount?: number }>(`/customers/${b.customer_id}/tokens/${b.token_id}`);
    const status = t.recurring_details?.status;
    if (status !== "confirmed") throw new Error(status === "initiated" ? "The bank has not confirmed the automatic payment yet." : "The automatic payment was cancelled or paused at the bank.");
    if (t.max_amount && t.max_amount < total) throw new Error("The price is now above the amount you approved. Please set up automatic recharge again.");
    const order = await rzp<{ id: string }>("/orders", { amount: total, currency: "INR", receipt: row.id, payment_capture: true, notes: { payment: row.id } });
    await q("UPDATE payments SET order_id = $2 WHERE id = $1 AND workspace_id = $3", [row.id, order.id, wid()]);
    asked = true;
    await rzp("/payments/create/recurring", {
      email, contact: b.contact ?? "", amount: total, currency: "INR", order_id: order.id, customer_id: b.customer_id, token: b.token_id, recurring: true,
      description: `Guava Kite ${PACKS[pack].name}: ${PACKS[pack].credits} credits`, notes: { payment: row.id }, ...(b.method === "upi" ? { method: "upi" } : {}),
    });
    await log("info", `Automatic recharge started: ${rupees(total)} for ${PACKS[pack].credits} credits. Your bank sends a notice first and the money moves in 1 to 2 days.`);
  } catch (e) {
    const known = e instanceof Error && e.message.startsWith("Razorpay:");
    // No clear answer (a timeout) after asking for the money: it may still arrive, so the hourly check decides.
    if (asked && !known) return void (await log("warn", "Automatic recharge: waiting for an answer from the payment service"));
    await q("UPDATE payments SET status = 'failed', error = $2 WHERE id = $1", [row.id, errMsg(e).slice(0, 300)]);
    await autoFailed(email, errMsg(e));
  }
}

/** For payments whose message never arrived: asks Razorpay what became of the order. */
export async function checkOpenPayments(): Promise<void> {
  if (!paymentsReady()) return;
  const rows = await q<Payment>(
    `UPDATE payments SET checked_at = now() WHERE id IN (
       SELECT id FROM payments WHERE status = 'created' AND created_at < now() - interval '10 minutes' AND created_at > now() - interval '12 days'
          AND (kind = 'auto' OR created_at > now() - interval '2 days') AND (checked_at IS NULL OR checked_at < now() - interval '1 hour')
        ORDER BY checked_at NULLS FIRST LIMIT 20) RETURNING *`,
  );
  for (const r of rows) {
    try {
      if (!r.order_id) {
        if (r.kind === "auto") await q("UPDATE payments SET status = 'failed', error = 'Not started' WHERE id = $1", [r.id]);
        continue;
      }
      const { items } = await rzp<{ items: RzpPayment[] }>(`/orders/${r.order_id}/payments`);
      const paid = items.find((x) => x.status === "captured");
      if (paid) await applyPayment(paid);
      else if (r.kind === "auto" && Date.now() - +new Date(r.created_at) > RETRY_DAYS * 86_400_000) await failPayment(r.order_id, items.at(-1)?.error_description ?? "The bank did not complete the payment.");
    } catch (e) {
      console.error("[billing] check", r.id, errMsg(e));
    }
  }
}

type Hook = { event: string; payload: { payment?: { entity: RzpPayment }; token?: { entity: { id: string } } } };
export async function onWebhook(h: Hook): Promise<void> {
  const p = h.payload.payment?.entity;
  const t = h.payload.token?.entity;
  if (p?.order_id && (h.event === "payment.captured" || h.event === "order.paid")) await applyPayment(p);
  else if (p?.order_id && h.event === "payment.failed") await failPayment(p.order_id, p.error_description ?? "The bank declined the payment.");
  else if (t && /^token\.(cancelled|rejected|paused|cancellation_initiated)$/.test(h.event)) {
    const b = await q1<{ workspace_id: string }>("UPDATE billing SET auto_on = false, last_error = 'Automatic payment was stopped at the bank or in the UPI app.', updated_at = now() WHERE token_id = $1 AND auto_on RETURNING workspace_id", [t.id]);
    if (b) await inWorkspace(b.workspace_id, () => log("warn", "Automatic recharge is off: the approval was stopped at the bank or in the UPI app."));
  }
}

export async function setAuto(on: boolean, monthlyLimit: number): Promise<boolean> {
  const r = await q1("UPDATE billing SET auto_on = $2, monthly_limit = $3, fails = CASE WHEN $2 THEN 0 ELSE fails END, last_error = CASE WHEN $2 THEN NULL ELSE last_error END, updated_at = now() WHERE workspace_id = $1 AND token_id IS NOT NULL RETURNING workspace_id", [wid(), on, Math.min(10, Math.max(1, Math.round(monthlyLimit) || 2))]);
  return !!r;
}

/** Cancels the approval at the bank as well, so nothing can be charged any more. */
export async function forgetMethod(): Promise<void> {
  const b = await getBilling();
  await q("UPDATE billing SET auto_on = false, token_id = NULL, method = NULL, updated_at = now() WHERE workspace_id = $1", [wid()]);
  if (b.token_id && b.customer_id) {
    const path = `/customers/${b.customer_id}/tokens/${b.token_id}`;
    await (b.method === "upi" ? rzp(`${path}/cancel`, undefined, "PUT") : rzp(path, undefined, "DELETE")).catch((e) => console.error("[billing] cancel token", errMsg(e)));
  }
  await log("info", "Automatic recharge removed");
}
