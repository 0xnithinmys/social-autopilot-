// Credits, payments and automatic recharge.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { after, beforeEach, test } from "node:test";
import { calls, cleanPlan, close, credits, inWorkspace, ledgerSum, q, q1, type Shop, shop, world } from "./helpers/world.mjs";
const B = await import("../lib/billing");
const C = await import("../lib/credits");

after(close);
beforeEach(() => { calls.length = 0; world.recurring = "ok"; world.tokenStatus = "confirmed"; });
const today = new Date().toISOString().slice(0, 10);
const daily = cleanPlan({ kinds: ["single"] });
const top = (s: Shop) => inWorkspace(s.ws, () => B.keepToppedUp(daily, today, 1, false));
const sign = (o: string, p: string) => createHmac("sha256", "secret").update(`${o}|${p}`).digest("hex");
const charges = () => calls.filter((c) => c.path === "/payments/create/recurring").length;
const pay = (id: string, order: string, amount: number, x = {}) => { const p = { id, order_id: order, amount, currency: "INR", status: "captured", ...x }; world.payments.set(id, p); return p; };
const bill = (s: Shop) => q1<any>("SELECT * FROM billing WHERE workspace_id = $1", [s.ws]);
const openAuto = (s: Shop) => q1<any>("SELECT * FROM payments WHERE workspace_id = $1 AND kind = 'auto' ORDER BY created_at DESC LIMIT 1", [s.ws]);
/** A customer with a saved UPI approval and few credits left. */
async function saved(name: string, have = 5) {
  const s = await shop(name, { credits: have });
  await q("INSERT INTO billing (workspace_id, customer_id, contact, token_id, method, auto_on, auto_pack) VALUES ($1, $2, '+919800000000', $3, 'upi', true, 'growth')", [s.ws, `cust_${name}`, `token_${name}`]);
  return s;
}

test("parallel posts can never spend more credits than there are", async () => {
  const s = await shop("amy", { credits: 25 });
  const got = await inWorkspace(s.ws, () => Promise.all(Array.from({ length: 8 }, (_, i) => C.reserve(10, `r${i}`, "x"))));
  assert.equal(got.filter(Boolean).length, 2);
  assert.equal(await credits(s), 5);
  const ref = `r${got.indexOf(true)}`;
  await inWorkspace(s.ws, async () => { await Promise.all([C.giveBack(ref, "x"), C.giveBack(ref, "x")]); });
  assert.equal(await credits(s), 15);
  assert.equal(await ledgerSum(s), -10);
  await q("UPDATE credit_ledger SET created_at = now() - interval '1 hour' WHERE workspace_id = $1", [s.ws]);
  await C.refundLost();
  await C.refundLost();
  assert.equal(await credits(s), 25, "work lost in a restart is refunded once");
});

test("a payment adds its credits once, however often it is reported, and only to its own customer", async () => {
  const s = await shop("ben", { credits: 0 });
  const other = await shop("cat", { credits: 0 });
  const c = await inWorkspace(s.ws, () => B.startCheckout({ pack: "growth", save: "upi", contact: "+919800000000", name: "Ben", email: s.email }));
  assert.equal(c.amount, 99_900);
  const order = calls.find((x) => x.path === "/orders")!.body;
  assert.deepEqual([order.method, order.token.max_amount, order.token.frequency], ["upi", 99_900, "as_presented"]);
  const p = pay("pay_ben", c.orderId, 99_900, { token_id: "token_ben" });
  await assert.rejects(inWorkspace(s.ws, () => B.confirmCheckout(c.orderId, "pay_ben", "f".repeat(64))), /verified/);
  await assert.rejects(inWorkspace(other.ws, () => B.confirmCheckout(c.orderId, "pay_ben", sign(c.orderId, "pay_ben"))), /another account/);
  assert.equal(await credits(s), 0);
  const hook = () => B.onWebhook({ event: "payment.captured", payload: { payment: { entity: p } } } as any);
  await Promise.all([inWorkspace(s.ws, () => B.confirmCheckout(c.orderId, "pay_ben", sign(c.orderId, "pay_ben"))), hook(), hook()]);
  await hook();
  assert.equal(await credits(s), 700);
  assert.equal(await credits(other), 0);
  const b = await bill(s);
  assert.deepEqual([b.token_id, b.method, b.auto_on, b.auto_pack], ["token_ben", "upi", true, "growth"]);
});

test("a payment with another amount, or not completed, adds nothing", async () => {
  const s = await shop("dan", { credits: 0 });
  const c = await inWorkspace(s.ws, () => B.startCheckout({ pack: "pro", save: null, contact: "+919800000000", name: "Dan", email: s.email }));
  assert.equal(await B.applyPayment(pay("pay_dan1", c.orderId, 100) as any), false);
  assert.equal(await B.applyPayment(pay("pay_dan2", c.orderId, 249_900, { status: "authorized" }) as any), false);
  assert.equal(await credits(s), 0);
});

test("low credits start one automatic recharge, and the money message adds the credits", async () => {
  const s = await saved("eli");
  await Promise.all([top(s), top(s), top(s)]);
  await top(s);
  assert.equal(charges(), 1);
  const body = calls.find((c) => c.path === "/payments/create/recurring")!.body;
  assert.deepEqual([body.token, body.customer_id, body.amount, body.recurring], ["token_eli", "cust_eli", 99_900, true]);
  const row = await openAuto(s);
  assert.equal(await credits(s), 5, "no credits before the money arrives");
  await B.onWebhook({ event: "payment.captured", payload: { payment: { entity: pay("pay_eli", row.order_id, 99_900) } } } as any);
  assert.equal(await credits(s), 705);
  await top(s);
  assert.equal(charges(), 1, "enough credits, no new charge");
});

test("enough credits, switched off, or at the monthly limit: nothing is charged", async () => {
  const rich = await saved("flo", 500);
  const off = await saved("gus");
  await q("UPDATE billing SET auto_on = false WHERE workspace_id = $1", [off.ws]);
  const limit = await saved("hal");
  for (const i of [1, 2]) await q("INSERT INTO payments (workspace_id, email, kind, pack, credits, amount_paise, status, created_at) VALUES ($1, 'x', 'auto', 'growth', 700, 99900, 'paid', now() - make_interval(days => $2))", [limit.ws, i * 3]);
  for (const s of [rich, off, limit]) await top(s);
  assert.equal(charges(), 0);
});

test("a declined charge is left to Razorpay's own retries, then two failures switch it off", async () => {
  const s = await saved("ivy");
  await top(s);
  const row = await openAuto(s);
  const fail = () => B.onWebhook({ event: "payment.failed", payload: { payment: { entity: { order_id: row.order_id, error_description: "No money" } } } } as any);
  await fail();
  assert.equal((await openAuto(s)).status, "created");
  await q("UPDATE payments SET created_at = now() - interval '5 days' WHERE workspace_id = $1", [s.ws]);
  await fail();
  assert.equal((await openAuto(s)).status, "failed");
  assert.deepEqual([(await bill(s)).fails, (await bill(s)).auto_on], [1, true]);
  world.recurring = "refused";
  await top(s);
  assert.deepEqual([(await bill(s)).fails, (await bill(s)).auto_on], [2, false]);
  const n = charges();
  await q("UPDATE payments SET created_at = now() - interval '5 days' WHERE workspace_id = $1", [s.ws]);
  await top(s);
  assert.equal(charges(), n);
});

test("no answer after asking for money: no second charge, the hourly check settles it", async () => {
  const s = await saved("jon");
  world.recurring = "timeout";
  await top(s);
  const row = await openAuto(s);
  assert.equal(row.status, "created");
  world.recurring = "ok";
  await top(s);
  assert.equal(charges(), 1);
  pay("pay_jon", row.order_id, 99_900);
  await q("UPDATE payments SET created_at = now() - interval '1 hour' WHERE workspace_id = $1", [s.ws]);
  await B.checkOpenPayments();
  assert.equal(await credits(s), 705);
});

test("an approval stopped at the bank stops the charges; removing the method cancels it there", async () => {
  const s = await saved("kay");
  await B.onWebhook({ event: "token.cancelled", payload: { token: { entity: { id: "token_kay" } } } } as any);
  await top(s);
  assert.equal(charges(), 0);
  const t = await saved("leo");
  world.tokenStatus = "paused";
  await top(t);
  assert.equal(charges(), 0);
  await inWorkspace(t.ws, () => B.forgetMethod());
  assert.ok(calls.some((c) => c.method === "PUT" && c.path === "/customers/cust_leo/tokens/token_leo/cancel"));
  assert.equal((await bill(t)).token_id, null);
});

test("webhook signatures are checked", () => {
  const raw = '{"event":"x"}';
  assert.ok(B.webhookOk(raw, createHmac("sha256", "hook").update(raw).digest("hex")));
  assert.ok(!B.webhookOk(raw, "nope"));
});
