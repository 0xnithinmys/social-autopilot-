/** The layouts a customer can choose from. No server code here: the settings page uses this list too. */
export const CATALOG = {
  orb: { name: "Orb", best: "technology, AI and big-picture ideas", picture: null },
  bento: { name: "Bento", best: "several facts or features at once", picture: [704, 720] },
  chat: { name: "Chat", best: "answering a question customers often ask", picture: null },
  poster: { name: "Poster", best: "an emotional story, people or places", picture: [832, 1040] },
  split: { name: "Split", best: "a how-to with a strong human or product picture", picture: [448, 1248] },
  bill: { name: "Bill", best: "money, prices, tax, shops and savings", picture: null },
  giant: { name: "Giant", best: "one striking number or one word", picture: null },
  magazine: { name: "Magazine", best: "premium brands, lifestyle and thoughtful advice", picture: [704, 800] },
  versus: { name: "Versus", best: "old way against better way, myth against fact", picture: null },
  phone: { name: "Phone", best: "alerts, reminders, apps and bookings", picture: null },
  arch: { name: "Arch", best: "beauty, food, health, homes and care", picture: [720, 736] },
  glass: { name: "Glass", best: "steps, status and technical checklists", picture: null },
} as const satisfies Record<string, { name: string; best: string; picture: readonly [number, number] | null }>;
export type LayoutId = keyof typeof CATALOG;
export const LAYOUT_IDS = Object.keys(CATALOG) as LayoutId[];
export const isLayout = (x: unknown): x is LayoutId => typeof x === "string" && x in CATALOG;
