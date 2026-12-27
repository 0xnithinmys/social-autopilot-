// Free checks (no AI, no database): npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { cluster, parseFeed, shortlist } from "../lib/engine/feeds";
import { theme, type ThemeName } from "../lib/engine/theme";
import { BudgetError, Meter } from "../lib/engine/meter";
import { contrast } from "../lib/image/color";
import { layoutsToday } from "../lib/engine";
import { CATALOG, LAYOUT_IDS } from "../lib/studio/catalog";
import { brands } from "./shared.mjs";

const now = Date.now();
const item = (t: string, d: number | null, u = "https://x.example/a-1") => `<item><title><![CDATA[${t}]]></title><link>${u}</link>${d === null ? "" : `<pubDate>${new Date(d).toUTCString()}</pubDate>`}<description>&lt;b&gt;Hi&lt;/b&gt; there</description></item>`;

test("feeds: old, future and undated stories are dropped; markup is removed", () => {
  const xml = `<rss>${item("Fresh", now - 1000)}${item("Old", now - 9 * 86_400_000)}${item("No date", null)}${item("Future", now + 9 * 86_400_000)}</rss>`;
  const s = parseFeed(xml, "X", now);
  assert.deepEqual(s.map((x) => x.title), ["Fresh"]);
  assert.equal(s[0].summary, "Hi there");
});
test("feeds: one story from two outlets is counted once, and used stories are left out", () => {
  const a = parseFeed(item("GST council cuts rates for small traders", now - 1000), "A", now);
  const b = parseFeed(item("Small traders welcome GST council rates decision", now - 2000, "https://y.example/b-2"), "B", now);
  const c = cluster([...a, ...b]);
  assert.equal(c.length, 1);
  assert.equal(c[0].outlets, 2);
  assert.equal(shortlist(c, "gst", ["https://x.example/a-1"]).length, 0);
});
test("meter: adds up and stops at the limit", () => {
  const m = new Meter(1);
  m.text("a", "gpt-5.4-mini", { input_tokens: 1000, output_tokens: 1000 });
  assert.ok(Math.abs(m.total - 0.4368) < 1e-9);
  m.guard("b");
  m.text("b", "gpt-6.2-sol", { input_tokens: 0, output_tokens: 1000 });
  assert.throws(() => m.guard("c"), BudgetError);
});

test("themes: text is readable in any brand's colours", () => {
  for (const b of brands) for (const n of ["dark", "light", "bold"] as ThemeName[]) {
    const t = theme(b, n);
    assert.ok(contrast(t.text, t.bg) >= 4.5, `${b.colors.accent} ${n} text ${contrast(t.text, t.bg)}`);
    assert.ok(contrast(t.accent, t.bg) >= 4.5, `${b.colors.accent} ${n} accent ${contrast(t.accent, t.bg)}`);
  }
});

test("layouts: auto rests recent ones and never runs two picture layouts in a row", () => {
  const seen: string[] = [];
  for (let day = 0; day < 40; day++) {
    const list = layoutsToday([], seen.map((layout) => ({ layout })));
    assert.ok(list.length > 0);
    const l = list[(day * 7) % list.length];
    assert.ok(!seen.slice(0, 5).includes(l), `${l} came back too soon`);
    if (seen[0] && CATALOG[seen[0] as keyof typeof CATALOG].picture) assert.equal(CATALOG[l].picture, null);
    seen.unshift(l);
  }
});
test("layouts: the customer's choice is respected, and a bad or empty choice means auto", () => {
  assert.deepEqual(layoutsToday(["bill"], [{ layout: "bill" }]), ["bill"]);
  assert.ok(layoutsToday(["poster", "arch"], [{ layout: "poster" }]).every((l) => l === "arch"));
  assert.equal(layoutsToday(["nope"], []).length, LAYOUT_IDS.length);
});
