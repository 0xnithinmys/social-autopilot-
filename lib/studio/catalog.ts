/** The names of the layouts that show a photo, for messages */
export const photoNames = () => LAYOUT_IDS.filter((l) => CATALOG[l].picture).map((l) => CATALOG[l].name).join(", ").replace(/, ([^,]+)$/, " or $1");
/** The layouts a customer can choose from. No server code here: the settings page uses this list too. */
export const CATALOG = {
  orb: { name: "Orb", ground: "dark", best: "technology, AI and big-picture ideas", picture: null },
  bento: { name: "Bento", ground: "light", best: "several facts or features at once", picture: [704, 720] },
  chat: { name: "Chat", ground: "light", best: "answering a question customers often ask", picture: null },
  poster: { name: "Poster", ground: "dark", best: "an emotional story, people or places", picture: [832, 1040] },
  split: { name: "Split", ground: "bold", best: "a how-to with a strong human or product picture", picture: [448, 1248] },
  bill: { name: "Bill", ground: "bold", best: "money, prices, tax, shops and savings", picture: null },
  giant: { name: "Giant", ground: "bold", best: "one striking number or one word", picture: null },
  magazine: { name: "Magazine", ground: "light", best: "premium brands, lifestyle and thoughtful advice", picture: [704, 800] },
  versus: { name: "Versus", ground: "dark", best: "old way against better way, myth against fact", picture: null },
  phone: { name: "Phone", ground: "dark", best: "alerts, reminders, apps and bookings", picture: null },
  arch: { name: "Arch", ground: "light", best: "beauty, food, health, homes and care", picture: [720, 736] },
  glass: { name: "Glass", ground: "dark", best: "steps, status and technical checklists", picture: null },
  mosaic: { name: "Mosaic", ground: "light", best: "colourful, upbeat brands and general advice", picture: null },
  notes: { name: "Notes", ground: "light", best: "reminders, checklists and friendly tips", picture: null },
  steps: { name: "Steps", ground: "dark", best: "a process, a plan or growth in three steps", picture: null },
  statement: { name: "Statement", ground: "bold", best: "one bold opinion or a short warning", picture: null },
  spotlight: { name: "Spotlight", ground: "light", best: "people at work, a product or a place, in a friendly way", picture: [832, 832] },
  postcard: { name: "Postcard", ground: "bold", best: "a real scene with a practical message", picture: [960, 704] },
} as const satisfies Record<string, { name: string; /** What the eye sees first: a dark card, a light one, or a full brand colour */ ground: "dark" | "light" | "bold"; best: string; picture: readonly [number, number] | null }>;
export type LayoutId = keyof typeof CATALOG;
export const LAYOUT_IDS = Object.keys(CATALOG) as LayoutId[];
export const isLayout = (x: unknown): x is LayoutId => typeof x === "string" && x in CATALOG;
