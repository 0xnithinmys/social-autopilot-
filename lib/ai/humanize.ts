// Checks ported from the ig-human, ig-caption and ig-reel skills (detect.py, caption.py, hookscore.py):
// stock vocabulary with plain replacements, the sentence shapes models default to, even sentence rhythm, and the
// Instagram caption rules (the ~125 characters shown before "... more", the 5-hashtag cap, one ask, no dead links).
import lexicon from "./slop-lexicon.json";

type Entry = { find: string; replace: string };
type Structure = { id: string; regex: string; name: string; fix: string };

/** Python inline flags and \U escapes to a JavaScript RegExp. */
function pyRegex(src: string): RegExp | null {
  let flags = "u";
  const m = src.match(/^\(\?([a-z]+)\)/);
  let body = src;
  if (m) {
    body = src.slice(m[0].length);
    for (const f of m[1]) if ("im".includes(f) && !flags.includes(f)) flags += f;
  }
  body = body.replace(/\\U([0-9A-Fa-f]{8})/g, (_, h: string) => `\\u{${parseInt(h, 16).toString(16)}}`).replace(/\(\?i\)/g, "");
  try {
    return new RegExp(body, flags + "g");
  } catch {
    return null;
  }
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
const STOCK: { re: RegExp; find: string; replace: string }[] = [...(lexicon.words as Entry[]), ...(lexicon.phrases as Entry[])].map((e) => ({
  re: new RegExp(`\\b${escape(e.find)}\\b`, "iu"),
  find: e.find,
  replace: e.replace,
}));
// Shapes that fit every post here are left out: the hashtag block at the end is required, and a three-item list is normal.
const SKIP = new Set(["hashtag-wall", "triad", "caps-shout"]);
const SHAPES = (lexicon.structures as Structure[])
  .filter((s) => !SKIP.has(s.id))
  .map((s) => ({ ...s, re: pyRegex(s.regex) }))
  .filter((s): s is Structure & { re: RegExp } => !!s.re);

const sentences = (t: string) => (t.match(/[^.!?\n]+[.!?]*/g) ?? []).map((s) => s.trim()).filter((s) => s.split(/\s+/).length > 2);

/** Stock words and model-shaped sentences, each with the fix. */
export function humanProblems(text: string): string[] {
  const p: string[] = [];
  const body = text.replace(/(^|\s)#[\p{L}\p{N}_]+/gu, " ");
  const stock = STOCK.filter((s) => s.re.test(body));
  if (stock.length) p.push(`sounds machine-written: ${stock.slice(0, 6).map((s) => `"${s.find}" (say "${s.replace}")`).join(", ")}.`);
  for (const s of SHAPES) {
    s.re.lastIndex = 0;
    if (s.re.test(body)) p.push(`uses the pattern ${s.name}. ${s.fix}`);
  }
  // Humans vary sentence length hard; models write even. Coefficient of variation under 0.35 reads as generated.
  const lens = sentences(body).map((s) => s.split(/\s+/).length);
  if (lens.length >= 5) {
    const mean = lens.reduce((a, b) => a + b, 0) / lens.length;
    const sd = Math.sqrt(lens.reduce((a, b) => a + (b - mean) ** 2, 0) / lens.length);
    if (mean && sd / mean < 0.35) p.push(`has sentences of almost the same length (variation ${(sd / mean).toFixed(2)}). Mix a few very short sentences with longer ones.`);
  }
  return p;
}

const INSTAGRAM_CUT = 125;
const FILLER_TAGS = new Set(["#viral", "#fyp", "#explore", "#explorepage", "#foryou", "#foryoupage", "#trending", "#instagood", "#love", "#follow", "#like4like", "#reels", "#reelsinstagram", "#viralreels", "#instadaily"]);
const ASKS: [RegExp, string][] = [
  [/\bcomment (?:the word |")?[A-Z0-9]{2,}\b/i, "comment a keyword"],
  [/\b(?:dm|message) (?:me|us)\b/i, "DM"],
  [/\bsave (?:this|it)\b/i, "save this"],
  [/\bshare (?:this|it)\b/i, "share this"],
  [/\bfollow (?:me|us|for)\b/i, "follow"],
  [/\blink in (?:my |our )?bio\b/i, "link in bio"],
  [/\b(?:book|schedule) (?:a|your) (?:call|consultation|demo)\b/i, "book a call"],
  [/\b(?:email|write to) us\b/i, "email us"],
  [/\btell (?:me|us)\b|\bwhat would you\b|\bwhich one\b/i, "answer a question"],
];

/** Instagram-only rules from caption.py. */
export function instagramProblems(caption: string): string[] {
  const p: string[] = [];
  const text = caption.trim();
  const first = text.split("\n")[0].trim();
  const window = text.slice(0, INSTAGRAM_CUT);
  const tags = text.match(/(?:^|\s)(#[A-Za-z0-9_]+)/g)?.map((t) => t.trim()) ?? [];
  if (/^[#@]/.test(first)) p.push("opens on a hashtag or mention; the first line is the hook.");
  if (first.length > INSTAGRAM_CUT) p.push(`first line is ${first.length} characters, so the feed cuts it at about ${INSTAGRAM_CUT} before "... more". Make the hook land whole in the first line.`);
  if (tags.length > 5) p.push(`has ${tags.length} hashtags; Instagram counts at most 5 now. Keep the 5 most specific.`);
  const filler = tags.filter((t) => FILLER_TAGS.has(t.toLowerCase()));
  if (filler.length) p.push(`uses generic hashtags (${filler.join(", ")}) that describe nothing. Use topic tags.`);
  if (tags.some((t) => new RegExp(`(?:^|\\s)${t}\\b`).test(window))) p.push(`has a hashtag in the first ${INSTAGRAM_CUT} characters, which is the only part people see. Move tags to the end.`);
  if (/https?:\/\/\S+|\bwww\.\S+/i.test(text)) p.push('has a link, but Instagram captions are not clickable. Say "link in bio" instead.');
  const asks = ASKS.filter(([re]) => re.test(text)).map(([, n]) => n);
  if (asks.length > 1) p.push(`has ${asks.length} calls to action (${asks.join(", ")}). Two asks are the same as none: keep one.`);
  return p;
}

/** Typographic fingerprints a phone keyboard does not make: curly quotes, the ellipsis character, invisible characters. */
export function plainTypography(text: string): string {
  return text
    .replace(/[\u200B-\u200F\u2060\uFEFF\u00AD\u2028\u2029]/g, "")
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/[\u00A0\u202F\u2007]/g, " ");
}
