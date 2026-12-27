// A whole Kite in one process: a real Postgres in memory, and stand-ins for the AI, LinkedIn and Razorpay.
// Nothing leaves the computer: any other address answers 404.
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const answers = JSON.parse(await readFile(new URL("./answers.json", import.meta.url), "utf8"));
const pg = await PGlite.create();
await pg.exec(await readFile(new URL("../../db/schema.sql", import.meta.url), "utf8"));
const server = new PGLiteSocketServer({ db: pg, port: 0, host: "127.0.0.1", maxConnections: 20 });
await new Promise<void>((ok) => { server.addEventListener("listening", (e) => { process.env.DATABASE_URL = `postgres://postgres:postgres@127.0.0.1:${(e as CustomEvent).detail.port}/postgres`; ok(); }); void server.start(); });

Object.assign(process.env, {
  DATABASE_SSL: "false", APP_URL: "https://kite.test", ENCRYPTION_KEY: randomBytes(32).toString("base64"), SESSION_SECRET: "s".repeat(40),
  OPENAI_API_KEY: "test", OPENAI_BASE_URL: "https://ai.test/v1/", OPENAI_MODEL: "gpt-5.4-mini", OPENAI_DESIGN_MODEL: "gpt-6.2-sol", LINKEDIN_API_BASE: "https://li.test/rest", LINKEDIN_CLIENT_ID: "x", LINKEDIN_CLIENT_SECRET: "x",
  RAZORPAY_KEY_ID: "rzp_test", RAZORPAY_KEY_SECRET: "secret", RAZORPAY_WEBHOOK_SECRET: "hook", RAZORPAY_API_BASE: "https://pay.test",
});
delete process.env.OPENAI_IMAGE_URL;
delete process.env.PIXABAY_API_KEY;

export type Call = { host: string; method: string; path: string; auth: string; body: any; size: number };
export const calls: Call[] = [];
export const world = { aiDown: false, linkedinDown: false, tokenStatus: "confirmed", recurring: "ok" as "ok" | "refused" | "timeout", payments: new Map<string, any>() };
let n = 0;
const json = (x: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(x), { status, headers: { "Content-Type": "application/json", ...headers } });

globalThis.fetch = (async (input: any, init?: any) => {
  const req = new Request(input, init?.body instanceof Uint8Array ? { ...init, duplex: "half" } : init);
  const url = new URL(req.url);
  const raw = Buffer.from(await req.arrayBuffer());
  let body: any = null;
  try { body = JSON.parse(raw.toString("utf8")); } catch {}
  const c: Call = { host: url.host, method: req.method, path: decodeURIComponent(url.pathname) + url.search, auth: req.headers.get("authorization") ?? "", body, size: raw.length };
  calls.push(c);
  if (url.host === "ai.test") {
    if (world.aiDown) return json({ error: { message: "bad request" } }, 400);
    const props = body.text.format.schema.properties;
    const step = body.text.format.name;
    const d = step === "pick_story" ? { story: -1, topic: 0, service: props.service.enum[0], format: props.format.enum[0], layout: props.layout.enum[0], angle: "Keep every equipment invoice where you can find it", why: "Useful now" }
      : step === "describe_photo" ? { about: `A baker ices cake number ${++n} in the shop` }
      : step === "read_document" ? { title: "Cake price list 2027", about: "A price list for wedding and birthday cakes, for families in Coimbatore.", facts: ["Wedding cakes start at Rs 4,500"] }
      : step === "choose_own_photo" ? { photo: props.photo.enum[0] }
      : step === "choose_design" ? { best: props.best.enum[0], why: "Clear" }
      : step === "check_image" ? { ok: true, fault: "" }
      : step === "make_topics" ? { topics: Array.from({ length: 15 }, (_, i) => ({ title: `Made topic ${++n} ${i}`, service: props.topics.items.properties.service.enum[0] })) }
      : answers[props.poll ? "poll" : props.slides ? "document" : props.card ? "document" : "text"];
    const text = JSON.stringify(Object.fromEntries(Object.keys(props).filter((k) => k in d).map((k) => [k, d[k]])));
    return json({ id: "r", object: "response", status: "completed", output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text, annotations: [] }] }], usage: { input_tokens: 1000, output_tokens: 500 } });
  }
  if (url.host === "li.test") {
    if (world.linkedinDown) return json({ message: "down" }, 500);
    if (url.search.includes("initializeUpload")) {
      const kind = url.pathname.includes("documents") ? "document" : "image";
      return json({ value: { uploadUrl: `https://li.test/up/${++n}`, [kind]: `urn:li:${kind}:${n}` } });
    }
    if (url.pathname.startsWith("/up/")) return new Response(null, { status: 201 });
    if (url.pathname.includes("/documents/")) return json({ status: "AVAILABLE" });
    if (url.pathname.endsWith("/posts") && req.method === "POST") return new Response(null, { status: 201, headers: { "x-restli-id": `urn:li:share:${++n}` } });
    if (req.method === "DELETE") return new Response(null, { status: 204 });
  }
  if (url.host === "pay.test") {
    if (url.pathname === "/customers") return json({ id: `cust_${++n}` });
    if (url.pathname === "/orders") return json({ id: `order_${++n}` });
    if (/\/tokens\/[^/]+$/.test(url.pathname) && req.method === "GET") return json({ recurring_details: { status: world.tokenStatus }, max_amount: 99_900 });
    if (url.pathname.includes("/tokens/")) return json({});
    if (url.pathname === "/payments/create/recurring") {
      if (world.recurring === "timeout") throw new Error("timeout");
      return world.recurring === "ok" ? json({ razorpay_payment_id: `pay_${++n}` }) : json({ error: { description: "Account closed" } }, 400);
    }
    const order = url.pathname.match(/^\/orders\/(\w+)\/payments$/)?.[1];
    if (order) return json({ items: [...world.payments.values()].filter((p) => p.order_id === order) });
    const pay = world.payments.get(url.pathname.split("/").pop()!);
    if (pay) return json(pay);
  }
  return json({ error: { description: "not found" } }, 404);
}) as typeof fetch;

export const { q, q1, pool, eachLimit } = await import("../../lib/db");
export const { inWorkspace } = await import("../../lib/tenant");
const { DEFAULT_BRAND } = await import("../../lib/brand");
const { saveAccount } = await import("../../lib/accounts");
export const { cleanPlan } = await import("../../lib/plan");

export type Shop = { ws: string; urn: string; token: string; email: string };
/** A customer who finished onboarding. */
export async function shop(name: string, o: { credits?: number; plan?: object; connected?: boolean } = {}): Promise<Shop> {
  const email = `${name}@example.test`;
  const u = (await q1<{ id: string }>("INSERT INTO users (email, name, password_hash, verified_at) VALUES ($1, $2, 'x', now()) RETURNING id", [email, name]))!;
  const brand = { ...DEFAULT_BRAND, companyName: "Sample & Co", website: "https://sampleandco.example", supportEmail: "hello@sampleandco.example", tagline: "Accountants", audience: "Small shops", services: ["GST registration and returns", "Bookkeeping and accounts"], hashtags: ["SampleAndCo"], layouts: ["bill"] };
  const w = (await q1<{ id: string }>("INSERT INTO workspaces (owner_id, brand, plan, credits, onboarded_at) VALUES ($1, $2, $3, $4, now()) RETURNING id", [u.id, JSON.stringify(brand), JSON.stringify(cleanPlan(o.plan ?? {})), o.credits ?? 100]))!;
  for (let i = 0; i < 8; i++) await q("INSERT INTO topics (workspace_id, title, source) VALUES ($1, $2, 'user')", [w.id, `${name} topic ${i}`]);
  const s = { ws: w.id, urn: `urn:li:organization:${name}`, token: `token-${name}`, email };
  if (o.connected !== false)
    await inWorkspace(w.id, () => saveAccount({ platform: "linkedin", accountId: s.urn, accountName: name, accessToken: s.token, refreshToken: null, expiresAt: new Date(Date.now() + 50 * 86_400_000), refreshExpiresAt: null, meta: {} }));
  return s;
}
export const credits = async (s: Shop) => (await q1<{ credits: number }>("SELECT credits FROM workspaces WHERE id = $1", [s.ws]))!.credits;
/** Credits and ledger must always agree. Shops start with credits that are not in the ledger. */
export const ledgerSum = async (s: Shop) => (await q1<{ n: number }>("SELECT COALESCE(sum(delta), 0)::int AS n FROM credit_ledger WHERE workspace_id = $1", [s.ws]))!.n;
export const posts = (s: Shop) => q<any>("SELECT * FROM posts WHERE workspace_id = $1 ORDER BY created_at", [s.ws]);
/** HH:MM in India, some minutes from now. */
export const soon = (minutes: number) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(Date.now() + minutes * 60_000));
export async function close() {
  await pool().end();
  await server.stop();
  await pg.close();
}
