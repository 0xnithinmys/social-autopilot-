// The rules X and Threads have for the words of a post. No server code here: the text box uses this too.
import type { Platform } from "./types";

export const X_MAX = 280;
export const THREADS_MAX = 500;
/** The most characters each platform takes. X and Threads count in their own way, see xLength and threadsLength. */
export const BODY_MAX: Record<Platform, number> = { linkedin: 3000, instagram: 2200, threads: THREADS_MAX, x: X_MAX };

const TLD = "com|in|co|org|net|io|ai|app|dev|shop|store|biz|info|me|online|site|tech|gov|edu|uk|us|ae|xyz";
// X turns "shop.in" into a link as well, but not the end of an email address.
const LINK = new RegExp(`https?://\\S+|\\bwww\\.\\S+|(?<![@\\w.-])(?:[a-z0-9-]+\\.)+(?:${TLD})(?![\\w-])(?:/\\S*)?`, "giu");

/** X asks about 13 times as much for a post with a link, so Kite writes none. */
export const hasLink = (text: string) => (text.match(LINK) ?? []).length > 0;

const light = (c: number) => c <= 4351 || (c >= 8192 && c <= 8205) || (c >= 8208 && c <= 8223) || (c >= 8242 && c <= 8247);
/** Length as X counts it: a link is 23; an emoji and signs outside the common alphabets (also ₹) are 2 each. */
export function xLength(text: string): number {
  const links = text.normalize("NFC").match(LINK)?.length ?? 0;
  const rest = text.normalize("NFC").replace(LINK, "");
  let n = links * 23;
  for (const { segment } of new Intl.Segmenter("en", { granularity: "grapheme" }).segment(rest)) {
    if (/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(segment)) n += 2;
    else for (const ch of segment) n += light(ch.codePointAt(0)!) ? 1 : 2;
  }
  return n;
}
/** Length as Threads counts it: an emoji is as long as its UTF-8 bytes. */
export function threadsLength(text: string): number {
  let n = 0;
  for (const { segment } of new Intl.Segmenter("en", { granularity: "grapheme" }).segment(text))
    n += /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(segment) ? new TextEncoder().encode(segment).length : [...segment].length;
  return n;
}
export const bodyLength = (platform: Platform, text: string) => (platform === "x" ? xLength(text) : platform === "threads" ? threadsLength(text) : text.length);

/** X's own share page with the words filled in. It is free and needs no keys. It takes no pictures or polls. */
export const shareOnX = (text: string) => `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
/** A poll for the share page: the answers go under the question when there is room. */
export function pollAsText(text: string, options: string[]): string {
  const t = `${text}\n\n${options.map((o, i) => `${i + 1}. ${o}`).join("\n")}`;
  return xLength(t) <= X_MAX ? t : text;
}

// Sentences keep the space or line break after them.
const split = (s: string) => s.match(/[\s\S]+?(?:[.!?]+(?=\s)\s+|\n+|$)/g) ?? [];
/** Drops hashtags, then the last sentences, until the text fits. */
function shorten(text: string, length: (s: string) => number, max: number): string {
  let t = text.trim();
  if (length(t) <= max) return t;
  t = t.replace(/(^|\s)#[\p{L}\p{N}_]+/gu, "").trim();
  const parts = split(t);
  while (parts.length > 1 && length(parts.join("").trim()) > max) parts.pop();
  t = parts.join("").trim();
  while (length(t) > max) t = t.includes(" ") ? t.slice(0, t.lastIndexOf(" ")).replace(/[,;:\s]+$/, "") : [...t].slice(0, -1).join("");
  return t;
}
export const fitThreads = (text: string) => shorten(text, threadsLength, THREADS_MAX);

/** Last resort when the writer did not keep to the rules: drops sentences with a link, then shortens. */
export function fitX(text: string): string {
  let t = text.trim();
  if (hasLink(t)) t = split(t).filter((s) => !hasLink(s)).join("").trim() || t.replace(LINK, "").replace(/ {2,}/g, " ").trim();
  return shorten(t, xLength, X_MAX);
}
