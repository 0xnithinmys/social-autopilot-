// Shared by the layout tests, which are split into files because node runs test files in parallel. No AI, no cost.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_BRAND } from "../lib/brand";
import { type Card, draw } from "../lib/studio";
import { LAYOUT_IDS } from "../lib/studio/catalog";

const COLORS = [
  ["#0b1f44", "#123056", "#ffffff", "#b5ffd7", "#bdeaff"], ["#0f4c5c", "#17677c", "#ffffff", "#ffb703", "#8ecae6"], ["#3b0d0c", "#5c1a1b", "#ffffff", "#e4572e", "#f3c677"],
  ["#ffffff", "#f5f5f5", "#111111", "#ffeb3b", "#ffffff"], ["#000000", "#111111", "#ffffff", "#808080", "#999999"], ["#d62828", "#f77f00", "#ffffff", "#fcbf49", "#eae2b7"], ["#fce4ec", "#f8bbd0", "#880e4f", "#ec407a", "#f48fb1"],
];
export const brands = COLORS.map(([background, surface, text, accent, accent2]) => ({ ...DEFAULT_BRAND, companyName: "Shree Venkateshwara Enterprises Pvt Ltd", website: "https://www.shreevenkateshwaraenterprises.example", tagline: "Wholesale traders and distributors, Coimbatore", logoOnDark: "", logoOnLight: "", colors: { background, surface, text, accent, accent2 } }));
/** Every field at (or past) the longest the writer is allowed. */
const long: Card = {
  kicker: "Infrastructure management", headline: "Reconcile international transactions before the audit", highlight: "international transactions before", sub: "A missing supplier invoice this month means you will pay tax you could have claimed back.", question: "Why did my input tax credit come out so much lower than last month?",
  points: [{ icon: "doc", label: "Purchase reconciliation", note: "Every Monday" }, { icon: "cart", label: "Supplier confirmations", note: "₹10,000" }, { icon: "money", label: "Outstanding payments due", note: "Month end" }],
  stat: { value: "₹12.5 cr", label: "in unclaimed credit across small businesses" }, before: { title: "Last-minute panic filing", points: ["Invoices still missing", "Penalties keep growing"] }, after: { title: "Weekly reconciliation", points: ["Every invoice confirmed", "Everything filed on time"] },
};
export const short: Card = { ...long, kicker: "GST", headline: "File early", highlight: "early", sub: "It costs less.", question: "When?", points: long.points.map((p) => ({ ...p, label: "Check", note: "" })), stat: { value: "", label: "" }, before: { title: "Late", points: ["Fees", "Stress"] }, after: { title: "Early", points: ["Calm", "Done"] } };
const pic = "data:image/svg+xml;base64," + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900"><rect width="900" height="900" fill="#88aabb"/></svg>').toString("base64");
export const testLayouts = (from: number) => {
  for (const id of LAYOUT_IDS.slice(from, from + 3))
    test(`${id}: the longest and shortest words fit`, async () => {
      const i = LAYOUT_IDS.indexOf(id);
      for (const [k, card] of [long, short].entries()) {
        const jpeg = await draw(id, brands[(i + k * 3) % brands.length], card, pic, i + k);
        assert.ok(jpeg.length > 20_000);
      }
    });
};
