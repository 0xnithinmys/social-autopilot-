// Free checks (no AI, no database): npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { cluster, parseFeed, shortlist } from "../lib/engine/feeds";
import { theme, type ThemeName } from "../lib/engine/theme";
import { BudgetError, Meter } from "../lib/engine/meter";
import { contrast } from "../lib/image/color";
import { design, layoutsToday } from "../lib/engine";
import { CATALOG, LAYOUT_IDS, type LayoutId } from "../lib/studio/catalog";
import { composition } from "../lib/studio/slides";
import { brands, short } from "./shared.mjs";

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

test("themes: every block of colour has readable words and stands out, also with five colours or one", () => {
  const five = { ...brands[0].colors, background: "#041f45", accent: "#0b6bcb", accent2: "#17b3a6", accent3: "#ffc145", light: "#f1f7fd" };
  const same = { ...brands[0].colors, background: "#c8102e", accent: "#c8102e", accent2: "#c8102e" };
  for (const colors of [...brands.map((b) => b.colors), five, same]) for (const n of ["dark", "light", "bold"] as ThemeName[]) for (const turn of [0, 1]) {
    const t = theme({ colors }, n, turn);
    for (const g of [t.main, ...t.pops]) assert.ok(contrast(g.text, g.bg) >= 4.5, `${colors.accent} ${n} ${g.text} on ${g.bg}`);
    assert.ok(t.pops.every((g) => g.bg !== t.bg), `${colors.accent} ${n}: a block vanishes on the ground`);
    assert.notEqual(t.pops[0].bg, t.pops[1].bg);
  }
});

test("layouts: auto rests recent ones and never runs two picture layouts in a row", () => {
  const seen: string[] = [];
  let alike = 0;
  for (let day = 0; day < 200; day++) {
    const list = layoutsToday([], seen.map((layout) => ({ layout })));
    assert.ok(list.length > 0);
    const l = list[(day * 7) % list.length];
    assert.ok(!seen.slice(0, 8).includes(l), `${l} came back too soon`);
    if (seen[0] && CATALOG[seen[0] as keyof typeof CATALOG].picture) assert.equal(CATALOG[l].picture, null);
    if (seen[0] && CATALOG[l].ground === CATALOG[seen[0] as LayoutId].ground) alike++;
    seen.unshift(l);
  }
  assert.ok(alike <= 2, `${alike} of 200 posts looked like the one before`);
  assert.equal(new Set(seen).size, LAYOUT_IDS.length, "every layout is used");
});
test("design: without a photo, posts still take turns between layouts", async (t) => {
  // No photo and no AI can be reached.
  t.mock.method(globalThis, "fetch", async () => new Response("{}", { status: 400 }));
  const got: string[] = [];
  for (const others of [["notes", "bill"], ["steps"], ["mosaic", "chat"]] as LayoutId[][]) {
    const d = await design(brands[0], { card: short, picture: "A shop", photoSearches: ["shop"] }, "poster", "photo", 1, new Meter(5), undefined, [], { list: [] }, others);
    assert.equal(d.picture, "none");
    got.push(d.layout);
  }
  assert.deepEqual(got, ["notes", "steps", "mosaic"]);
});
test("pages: every order shows each composition before one repeats, and posts differ", () => {
  const all = Array.from({ length: 60 }, (_, seed) => [0, 1, 2, 3, 4].map((i) => composition(seed, i)));
  for (const o of all) assert.equal(new Set(o).size, 5);
  assert.ok(new Set(all.map(String)).size >= 15, "too few different orders");
  assert.equal(composition(7, 0, true), 0);
});
test("layouts: the customer's choice is respected, and a bad or empty choice means auto", () => {
  assert.deepEqual(layoutsToday(["bill"], [{ layout: "bill" }]), ["bill"]);
  assert.ok(layoutsToday(["poster", "arch"], [{ layout: "poster" }]).every((l) => l === "arch"));
  assert.equal(layoutsToday(["nope"], []).length, LAYOUT_IDS.length);
});
