// Plans, prices, documents, addresses, and a check that no query forgets whose data it reads.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { PDFJS } from "./helpers/pdf.mjs";
import { privateAddress } from "../lib/web";
import { brandColors, cleanUrl } from "../lib/onboard";
import { addDays, cleanPlan, describePlan, isPostingDay, monthly, nextKind, postsIn } from "../lib/plan";
import { creditsFor, KIND_IDS, PACK_IDS, PACKS, packTotal } from "../lib/pricing";
import { writeAt } from "../lib/schedule";

test("plans: every option gives the right days", () => {
  const every4 = cleanPlan({ mode: "every", every: 4, anchor: "2026-12-26", perDay: 3 });
  assert.equal(every4.perDay, 1);
  assert.deepEqual(Array.from({ length: 10 }, (_, i) => addDays("2026-12-25", i)).filter((d) => isPostingDay(every4, d)), ["2026-12-26", "2026-12-30", "2027-01-03"]);
  const week = cleanPlan({ mode: "weekdays", weekdays: [1, 3, 5], perDay: 2 });
  assert.equal(postsIn(week, "2026-12-26", 7), 6);
  assert.equal(monthly(cleanPlan({ perDay: 2 })).posts, 60);
  assert.equal(describePlan(every4), "1 post every 4 days");
});
test("plans: nonsense becomes something safe", () => {
  const p = cleanPlan({ mode: "x", perDay: 99, every: -1, weekdays: [9, "a"], kinds: ["virus"], times: ["25:00", "9"], anchor: "'; DROP" } as never);
  assert.deepEqual([p.mode, p.perDay, p.every, p.kinds, p.times, p.anchor], ["daily", 3, 2, ["single"], [], "2026-01-01"]);
});
test("plans: written 3 hours before a fixed time, also across midnight", () => {
  const p = cleanPlan({ times: ["01:30"] });
  assert.equal(writeAt("2026-12-27", 0, p, "Asia/Kolkata").toISOString(), "2026-12-26T17:00:00.000Z");
});
test("post types rotate, respect the credits, and follow what works", () => {
  const all = ["document", "single", "poll"] as const;
  const past = [{ kind: "document", score: null }, { kind: "single", score: null }] as never;
  assert.equal(nextKind([...all], past, () => true, 0.1), "poll");
  assert.equal(nextKind([...all], past, (k) => creditsFor(k) <= 4, 0.1), null);
  const measured = Array.from({ length: 12 }, (_, i) => ({ kind: all[i % 3], score: all[i % 3] === "single" ? 0.09 : 0.01 })) as never;
  assert.equal(nextKind([...all], measured, () => true, 0.1), "single");
});
test("prices: bigger packs are cheaper per credit, and every post earns more than it can cost", () => {
  const per = PACK_IDS.map((p) => PACKS[p].inr / PACKS[p].credits);
  assert.ok(per[0] > per[1] && per[1] > per[2]);
  // The dearest measured AI cost of each type, in rupees.
  const cost = { document: 4.5, carousel: 4.5, single: 4, poll: 1.2, text: 1.5 };
  for (const k of KIND_IDS) assert.ok(creditsFor(k) * per[2] > cost[k] * 2, k);
  assert.deepEqual(packTotal("starter", 18), { base: 49900, gst: 8982, total: 58882 });
});
test("documents are valid PDFs with one page per image", async () => {
  await PDFJS();
});
test("website reading: only public addresses", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "192.168.0.1", "172.16.5.5", "169.254.169.254", "::1", "fd00::1", "::ffff:127.0.0.1", "0.0.0.0", "100.64.0.1"]) assert.ok(privateAddress(ip), ip);
  for (const ip of ["8.8.8.8", "2606:4700::1111"]) assert.ok(!privateAddress(ip), ip);
  assert.equal(cleanUrl("www.shop.in/"), "https://www.shop.in");
  assert.equal(cleanUrl("not a site"), null);
  assert.equal(cleanUrl("https://user:pw@shop.in"), null);
  assert.deepEqual(brandColors(":root{--primary:#e4572e} a{color:#333} b{color:#e5572e}", null), ["#e4572e"]);
});

test("every query on customer data says whose data", async () => {
  const TABLES = /\b(?:FROM|INTO|UPDATE|JOIN)\s+(topics|accounts|oauth_states|images|photos|documents|posts|credit_ledger|payments|billing|job_log|run_status)\b/;
  // Work for the whole app: the clock, clean-up, payment messages looked up by their own number, signed messages from Meta about one Threads user, public pictures, the owner's page.
  const WHOLE_APP = ["function tickAll", "function cleanUp", "postDueNow", "function applyPayment", "function failPayment", "function checkOpenPayments", "function onWebhook", "function refundLost", "function newOAuthState", "function startCheckout", "function chargeSaved", "function forgetUser"];
  const files: string[] = [];
  for (const dir of ["lib", "app"]) for (const f of await readdir(new URL(`../${dir}`, import.meta.url), { recursive: true })) if (/\.tsx?$/.test(f)) files.push(path.posix.join(dir, f.replace(/\\/g, "/")));
  const bad: string[] = [];
  let seen = 0;
  for (const f of files) {
    if (f === "app/media/[file]/route.ts" || f === "app/(app)/admin/page.tsx") continue;
    const src = await readFile(new URL(`../${f}`, import.meta.url), "utf8");
    for (const m of src.matchAll(/"((?:SELECT|INSERT|UPDATE|DELETE|WITH)\b[^"]*)"|`\s*((?:SELECT|INSERT|UPDATE|DELETE|WITH)\b[^`]*)`/g)) {
      const sql = m[1] ?? m[2];
      if (!TABLES.test(sql)) continue;
      seen++;
      if (/workspace_id/.test(sql)) continue;
      const fn = [...src.slice(0, m.index).matchAll(/function \w+|const \w+ = (?:async )?\(/g)].pop()?.[0] ?? "";
      if (!WHOLE_APP.some((w) => fn.includes(w) || fn.includes(w.replace("function ", "")))) bad.push(`${f}: ${sql.replace(/\s+/g, " ").slice(0, 110)}`);
    }
  }
  assert.ok(seen > 60, `only ${seen} queries found`);
  assert.deepEqual(bad, []);
});
