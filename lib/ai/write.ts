import "server-only";
import { type Brand, feedbackRules } from "../brand";
import type { Kind } from "../pricing";
import type { Platform } from "../types";
import { hasLink, THREADS_MAX, threadsLength, X_MAX, xLength } from "../xtext";
import { humanProblems, instagramProblems, plainTypography } from "./humanize";
import { lintPost, SLOP_PHRASES, tidy } from "./slop";

/** Post formats the Editor chooses from. */
export const FORMATS: { name: string; brief: string }[] = [
  { name: "Practical how-to", brief: "Teach one concrete thing the reader can do this week, in 3-5 steps." },
  { name: "Myth vs fact", brief: "Correct one common misunderstanding. State the myth, then the fact and what it means for the business." },
  { name: "Mistake to avoid", brief: "Describe one costly mistake companies make, why it happens and how to avoid it." },
  { name: "Checklist", brief: "A short checklist the reader can save and use. 4-6 items, each specific." },
  { name: "Number that matters", brief: "Lead with one number from the sources and explain what it means for the reader." },
  { name: "Trend explained", brief: "Explain this week's development in plain words: what changed, who it affects, what to do now." },
  { name: "Question for the audience", brief: "Share a specific observation from the field, then ask one genuine question practitioners can answer from experience." },
];

export const LIMITS = {
  linkedin: { minChars: 500, maxChars: 1500, maxHashtags: 5, maxEmoji: 2 },
  // Instagram counts at most 5 hashtags per post since December 2025.
  instagram: { minChars: 250, maxChars: 1600, maxHashtags: 5, maxEmoji: 3 },
  // Threads makes the first hashtag the topic of the post and ignores the others.
  threads: { minChars: 120, maxChars: THREADS_MAX, maxHashtags: 1, maxEmoji: 1 },
  x: { minChars: 60, maxChars: X_MAX, maxHashtags: 1, maxEmoji: 1 },
};
/** The words for each platform. Empty for one that is not in use. */
export type Texts = Record<Platform, string>;
const TEXT_NAME: Record<Platform, string> = { linkedin: "LinkedIn post", instagram: "Instagram caption", threads: "Threads post", x: "X post" };

export const brandTag = (brand: Brand) => `#${brand.hashtags[0] || brand.companyName.replace(/[^\p{L}\p{N}]/gu, "") || "Business"}`;
/** Where a post may send the reader. A small business may have only a phone number, or nothing public at all. */
export const contactPoints = (brand: Brand) => [brand.website, brand.supportEmail, brand.phone].map((x) => x.trim()).filter(Boolean);

/** The house style every post follows. */
export function voiceRules(brand: Brand, linkedinPersonal: boolean, platforms: Platform[]): string {
  const contact = contactPoints(brand);
  const insta = platforms.includes("instagram");
  return `Voice: ${brand.voice}
Audience: ${brand.audience}
Markets: ${brand.regions}
${
  linkedinPersonal
    ? `The LinkedIn post goes out from the personal profile of someone who works at ${brand.companyName}: write it in the first person ("I", "we at ${brand.companyName}", "our team"). Never claim personal experiences, client stories or results that are not in the facts. The Instagram caption, the Threads post and the X post are for the company account and use "we".`
    : `All posts speak for the company and refer to it as "we".`
}

How to write:
- Write like an experienced practitioner who has done this work many times, not like marketing. Concrete beats clever.
- The first line is the hook: a specific, useful statement under 110 characters. No emoji in it. Never open with "Did you know", "Imagine", "Picture this" or a rhetorical question.
- Short paragraphs of 1-3 lines with blank lines between them. No markdown, no bold, no headings.
- Use only numbers that appear in the research or the brand facts. Never invent statistics, clients, case studies, quotes or results.
- Speak to one reader ("you").
- Never use em dashes or en dashes. Use commas, colons or full stops.
- Never use these words or phrases: ${[...SLOP_PHRASES, ...brand.bannedPhrases].join(", ")}.
- End with ${contact.length ? `one natural call to action pointing to ${contact.slice(0, 2).join(" or ")}` : "one genuine question to the reader"}, then the hashtags on their own line.

LinkedIn post: ${LIMITS.linkedin.minChars}-1300 characters, at most ${LIMITS.linkedin.maxEmoji} emoji, 3-${LIMITS.linkedin.maxHashtags} hashtags at the very end, always including ${brandTag(brand)}.
${insta ? `Instagram caption: ${LIMITS.instagram.minChars}-1000 characters. The image carries the main point, so the caption adds context and the call to action. Instagram shows only the first ~125 characters before "... more": the first line is the whole hook and must land on its own, with no hashtag or link in it. Captions are not clickable, so no URLs: point people to "link in bio" or the email. Exactly one call to action. At most ${LIMITS.instagram.maxEmoji} emoji, 3-${LIMITS.instagram.maxHashtags} specific topic hashtags at the end (never generic tags like #viral or #explore), including ${brandTag(brand)}.
` : ""}${platforms.includes("threads") ? `Threads post: ${LIMITS.threads.minChars}-420 characters in total, counting spaces and the hashtag. These rules replace the ones above: conversational, as if telling one useful thing to a colleague, in 2-5 short sentences, ending with a thought or a real question people want to answer. No link, web address, email, phone number or sales talk. At most one hashtag, which names the topic, and at most ${LIMITS.threads.maxEmoji} emoji.
` : ""}${platforms.includes("x") ? `X post: ${LIMITS.x.minChars}-260 characters in total, counting spaces and the hashtag. These rules replace the ones above: one sharp, complete thought in 1-3 sentences that is useful by itself. No link, web address, email, phone number or call to action. At most one hashtag, only if people really search for it, and at most ${LIMITS.x.maxEmoji} emoji.
` : ""}Sound like a person: vary sentence length (some very short, some long), use contractions, prefer concrete nouns and numbers from the research over abstractions, and avoid the shapes models default to ("It's not just X, it's Y", "Not only... but also", "Here's what we learned", "In summary").${feedbackRules(brand)}`;
}

/** Numbers in the text that do not appear in the allowed material. List markers, small counts and this year are fine. */
export function unsupportedNumbers(text: string, allowed: string): string[] {
  const norm = (s: string) => s.replace(/(\d),(\d)/g, "$1$2");
  const pool = new Set((norm(allowed).match(/\d+(?:\.\d+)?/g) ?? []).map((n) => n.replace(/\.0+$/, "")));
  const year = new Date().getUTCFullYear();
  const bad = new Set<string>();
  for (const line of text.split("\n")) {
    const body = line
      .replace(/^\s*\d+[.)]\s+/, "")
      .replace(/https?:\/\/\S+|\S+@\S+/g, "")
      // Product names are not statistics: Microsoft 365, Dynamics 365, Windows 11, Server 2022, 24/7.
      .replace(/\b(?:Microsoft|Dynamics|Office|Windows|Server|Exchange|SharePoint|Teams|D)\s?\d+\b/gi, "")
      .replace(/\b24\s?\/\s?7\b/g, "")
      .replace(/#[\p{L}\p{N}_]+/gu, "");
    for (const raw of norm(body).match(/\d+(?:\.\d+)?/g) ?? []) {
      const n = raw.replace(/\.0+$/, "");
      const v = Number(n);
      if (pool.has(n) || (Number.isInteger(v) && v <= 10) || v === year || v === year + 1) continue;
      bad.add(raw);
    }
  }
  return [...bad];
}

/** Everything wrong with the drafts. An empty list means it can go out. */
export function reviewDrafts(d: Texts, opts: { brand: Brand; allowedNumbersFrom: string; recentOpenings: string[]; platforms: Platform[]; kind: Kind }): string[] {
  const { brand } = opts;
  const problems: string[] = [];
  const tag = brandTag(brand).toLowerCase();
  const site = brand.website.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "").toLowerCase();
  for (const platform of opts.platforms) {
    const [name, text, lim, isX] = [TEXT_NAME[platform], d[platform], LIMITS[platform], platform === "x"];
    // Posts on X and Threads are too short for a brand tag and a call to action.
    const brief = isX || platform === "threads";
    // A poll carries its own question, so the words around it are short.
    const least = opts.kind === "poll" ? (brief ? 20 : 180) : lim.minChars;
    problems.push(...lintPost(text, { ...lim, maxChars: brief ? Infinity : lim.maxChars, banned: brand.bannedPhrases }).problems.filter((p) => !brief || !/^first line/.test(p)).map((p) => `${name} ${p}`));
    problems.push(...humanProblems(text).map((p) => `${name} ${p}`));
    if (platform === "instagram") problems.push(...instagramProblems(text).map((p) => `${name} ${p}`));
    if (isX && xLength(text) > X_MAX) problems.push(`${name} counts as ${xLength(text)} characters; the limit is ${X_MAX}. Make it shorter.`);
    if (platform === "threads" && threadsLength(text) > THREADS_MAX) problems.push(`${name} counts as ${threadsLength(text)} characters; the limit is ${THREADS_MAX}. Make it shorter.`);
    if (brief && hasLink(text)) problems.push(`${name} has a web address. Leave it out.`);
    if (text.length < least) problems.push(`${name} is ${text.length} characters; write at least ${least}.`);
    if (/[—–]/.test(text)) problems.push(`${name} uses a dash (— or –). Use commas, colons or full stops.`);
    if (/\*\*|^#{1,6}\s/m.test(text)) problems.push(`${name} uses markdown. Write plain text.`);
    const lower = text.toLowerCase();
    if (!brief && !lower.includes(tag)) problems.push(`${name} is missing ${brandTag(brand)}.`);
    const phone = brand.phone.replace(/\D/g, "").slice(-10);
    const points = contactPoints(brand);
    const found = (site && lower.includes(site)) || (brand.supportEmail && lower.includes(brand.supportEmail.toLowerCase())) || (phone.length > 6 && text.replace(/\D/g, "").includes(phone)) || lower.includes("link in bio");
    // A poll already asks the reader for something.
    if (!brief && points.length && !found && opts.kind !== "poll") problems.push(`${name} has no call to action pointing to ${points.slice(0, 2).join(" or ")}.`);
    const bad = unsupportedNumbers(text, opts.allowedNumbersFrom);
    if (bad.length)
      problems.push(`${name} uses ${bad.map((b) => `"${b}"`).join(", ")}, which ${bad.length === 1 ? "is" : "are"} not in the research or brand facts. Remove ${bad.length === 1 ? "it" : "them"} or use a sourced number.`);
    const first = text.split("\n")[0].trim().toLowerCase();
    if (first && opts.recentOpenings.some((o) => o.trim().toLowerCase() === first)) problems.push(`${name} opens with the same line as a recent post. Write a new hook.`);
  }
  return problems;
}

function trimHashtags(text: string, max: number): string {
  let count = 0;
  return text.replace(/(^|\s)#[\p{L}\p{N}_]+/gu, (m) => (++count <= max ? m : ""));
}

/** Mechanical last pass: dashes, hashtag count, brand tag, length caps. Never changes meaning. */
export function finaliseText(d: Texts, brand: Brand): Texts {
  const tag = brandTag(brand);
  const withTag = (text: string, max: number) => {
    const t = tidy(plainTypography(text));
    return new RegExp(`(^|\\s)${tag}(?![\\p{L}\\p{N}_])`, "iu").test(t) ? trimHashtags(t, max) : `${trimHashtags(t, max - 1).trimEnd()} ${tag}`;
  };
  return {
    linkedin: withTag(d.linkedin, LIMITS.linkedin.maxHashtags).slice(0, 2900),
    instagram: d.instagram ? withTag(d.instagram, LIMITS.instagram.maxHashtags).slice(0, 2150) : "",
    threads: d.threads ? trimHashtags(tidy(plainTypography(d.threads)), LIMITS.threads.maxHashtags).trim() : "",
    x: d.x ? trimHashtags(tidy(plainTypography(d.x)), LIMITS.x.maxHashtags).trim() : "",
  };
}
