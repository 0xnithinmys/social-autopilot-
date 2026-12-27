// Prices in one place. No server code here: the sign-up, plan and billing pages use this too.

export const KINDS = {
  document: { name: "Document", about: "A swipeable PDF. The best engagement on LinkedIn.", credits: 20 },
  carousel: { name: "Multiple images", about: "Several images that tell one story.", credits: 20 },
  single: { name: "Single image", about: "One designed image with a post.", credits: 10 },
  poll: { name: "Poll", about: "A question people vote on. The widest reach.", credits: 5 },
  text: { name: "Text only", about: "A strong written post without an image.", credits: 5 },
} as const;
export type Kind = keyof typeof KINDS;
export const KIND_IDS = Object.keys(KINDS) as Kind[];
/** How many of their own photos one post can show: as they are, or placed in a design with words. */
export const maxPhotos = (kind: Kind, plain: boolean) => (kind === "poll" || kind === "text" ? 0 : kind === "single" ? 1 : plain ? 10 : 7);
export const isKind = (x: unknown): x is Kind => typeof x === "string" && x in KINDS;
export const hasSlides = (k: Kind) => k === "carousel" || k === "document";

/** Each platform after the first adds half: the research and writing are shared. */
export const creditsFor = (kind: Kind, platforms = 1) => Math.ceil(KINDS[kind].credits * (1 + 0.5 * (Math.max(1, platforms) - 1)));

/** Prices in rupees, before GST. Credits do not expire. */
export const PACKS = {
  starter: { name: "Starter", inr: 499, credits: 300, about: "About 30 single-image posts" },
  growth: { name: "Growth", inr: 999, credits: 700, about: "A daily mix of every post type for 6 weeks or more" },
  pro: { name: "Pro", inr: 2499, credits: 2000, about: "For two or three posts a day" },
} as const;
export type PackId = keyof typeof PACKS;
export const PACK_IDS = Object.keys(PACKS) as PackId[];
export const isPack = (x: unknown): x is PackId => typeof x === "string" && x in PACKS;

/** Given once, after the email address is confirmed. */
export const WELCOME_CREDITS = 40;

/** What is charged for a pack, in paise. */
export function packTotal(id: PackId, gstPercent: number) {
  const base = PACKS[id].inr * 100;
  const gst = Math.round((base * gstPercent) / 100);
  return { base, gst, total: base + gst };
}
export const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
