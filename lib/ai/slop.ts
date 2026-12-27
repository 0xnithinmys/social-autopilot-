// Phrases that make a post read as machine-written. The writer is told to avoid them, then every draft is checked.

export const SLOP_PHRASES = [
  "delve", "in today's fast-paced", "in today's digital", "in today's world", "ever-evolving", "ever-changing",
  "game-changer", "game changer", "unlock", "unleash", "elevate", "harness the power", "leverage", "seamless",
  "cutting-edge", "revolutionize", "revolutionise", "landscape", "navigate the", "navigating the", "embark", "journey",
  "tapestry", "realm", "robust", "synergy", "paradigm", "holistic", "empower", "supercharge", "next-level",
  "it's not just", "not just about", "here's the thing", "let's dive", "dive into", "deep dive", "buckle up",
  "look no further", "in conclusion", "at the end of the day", "the future is here", "stay ahead of the curve",
  "thought leader", "transformative", "testament to", "pivotal", "crucial role", "plays a vital role", "a must-have",
  "in the world of", "when it comes to", "whether you're", "imagine a world", "picture this", "did you know",
  "excited to announce", "thrilled to", "we're proud to", "rest assured", "unparalleled", "state-of-the-art",
  "best-in-class", "world-class", "one-stop", "the power of", "take it to the next level", "skyrocket",
];

const EMOJI = /\p{Extended_Pictographic}/gu;

export type Lint = { problems: string[] };

export function lintPost(text: string, opts: { maxChars: number; maxHashtags: number; maxEmoji: number; banned: string[] }): Lint {
  const problems: string[] = [];
  const lower = text.toLowerCase();
  for (const p of [...SLOP_PHRASES, ...opts.banned.map((b) => b.toLowerCase())]) {
    if (p && new RegExp(`(^|[^a-z])${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(lower)) problems.push(`uses "${p}"`);
  }
  if (text.length > opts.maxChars) problems.push(`is ${text.length} characters; the limit is ${opts.maxChars}`);
  const tags = text.match(/(^|\s)#[\p{L}\p{N}_]+/gu) ?? [];
  if (tags.length > opts.maxHashtags) problems.push(`has ${tags.length} hashtags; the limit is ${opts.maxHashtags}`);
  const emoji = text.match(EMOJI) ?? [];
  if (emoji.length > opts.maxEmoji) problems.push(`has ${emoji.length} emoji; the limit is ${opts.maxEmoji}`);
  const first = text.split("\n")[0] ?? "";
  if (/\p{Extended_Pictographic}/u.test(first)) problems.push("starts with an emoji");
  if (first.length > 120) problems.push("first line is over 120 characters");
  if (/\?\s*$/.test(first) && /^(did you|have you|are you|what if)/i.test(first.trim())) problems.push("opens with a clickbait question");
  return { problems };
}

/** Mechanical clean-up that never changes meaning: dashes, spacing, stray markdown. */
export function tidy(text: string): string {
  return text
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/,\s*,/g, ",")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
