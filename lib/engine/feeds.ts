import "server-only";
import { log } from "../log";

/**
 * The news pool: publishers' own RSS feeds, read once an hour and shared by every customer, so research costs nothing
 * per post. Only the headline, the publisher's one-line summary and the link are kept.
 */
export type Story = { title: string; summary: string; url: string; outlet: string; at: number; outlets: number };

const et = (x: string) => `https://${x}.economictimes.indiatimes.com/rss/topstories`;
export const FEEDS: Record<string, string> = {
  "ET Tech": "https://economictimes.indiatimes.com/tech/rssfeeds/13357270.cms",
  "ET Small Biz": "https://economictimes.indiatimes.com/small-biz/rssfeeds/5575607.cms",
  "ET CIO": et("cio"),
  "ET Health": et("health"),
  "ET Retail": et("retail"),
  "ET Realty": et("realty"),
  "ET Auto": et("auto"),
  "ET HR": et("hr"),
  "ET BFSI": et("bfsi"),
  "ET Hospitality": et("hospitality"),
  "ET Education": et("education"),
  "Mint": "https://www.livemint.com/rss/technology",
  "BusinessLine": "https://www.thehindubusinessline.com/info-tech/feeder/default.rss",
  "Business Standard": "https://www.business-standard.com/rss/technology-108.rss",
  "Inc42": "https://inc42.com/feed/",
  "YourStory": "https://yourstory.com/feed",
  "Medianama": "https://www.medianama.com/feed/",
  "TechCrunch": "https://techcrunch.com/feed/",
  "The Register": "https://www.theregister.com/headlines.atom",
  "BleepingComputer": "https://www.bleepingcomputer.com/feed/",
  "The Hacker News": "https://feeds.feedburner.com/TheHackersNews",
};

const HOUR = 3_600_000;
const MAX_AGE = 7 * 24 * HOUR;

const clean = (s: string) =>
  s
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;|&rsquo;|&#8217;/g, "'").replace(/&nbsp;|&#160;/g, " ")
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function parseFeed(xml: string, outlet: string, now = Date.now()): Story[] {
  const out: Story[] = [];
  for (const raw of xml.split(/<(?:item|entry)[\s>]/i).slice(1)) {
    const tag = (n: string) => raw.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, "i"))?.[1] ?? "";
    const url = clean(tag("link")) || raw.match(/<link[^>]+href=["']([^"']+)/i)?.[1] || "";
    const at = Date.parse(clean(tag("pubDate") || tag("published") || tag("updated") || tag("dc:date")));
    const title = clean(tag("title"));
    // No date, no post: an old story must never go out as news.
    if (!title || !/^https?:\/\//.test(url) || !Number.isFinite(at) || now - at > MAX_AGE || at - now > HOUR) continue;
    out.push({ title: title.slice(0, 180), summary: clean(tag("description") || tag("summary")).slice(0, 260), url, outlet, at, outlets: 1 });
  }
  return out;
}

const STOP = new Set("about after again amid among before being could every first from have here into india indian latest launch launches more most over report says should than that their there these they this what when where which will with your".split(" "));
const keys = (t: string) => new Set((t.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []).filter((w) => !STOP.has(w)));

/** Merges the same story from several outlets; the number of outlets is how we know it is trending. */
export function cluster(stories: Story[]): Story[] {
  const groups: { lead: Story; k: Set<string>; from: Set<string> }[] = [];
  for (const s of [...stories].sort((a, b) => b.at - a.at)) {
    const k = keys(s.title);
    const g = groups.find((x) => {
      let n = 0;
      for (const w of k) if (x.k.has(w)) n++;
      return n >= 3 && n / Math.max(1, Math.min(k.size, x.k.size)) >= 0.5;
    });
    if (g) g.from.add(s.outlet);
    else groups.push({ lead: s, k, from: new Set([s.outlet]) });
  }
  return groups.map((g) => ({ ...g.lead, outlets: g.from.size }));
}

type Cache = { at: number; pool: Promise<Story[]> };
const g = globalThis as unknown as { __saNews?: Cache };

async function load(): Promise<Story[]> {
  const got = await Promise.all(
    Object.entries(FEEDS).map(async ([outlet, url]) => {
      try {
        const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; KiteReader/1.0)" }, signal: AbortSignal.timeout(10_000) });
        return r.ok ? parseFeed((await r.text()).slice(0, 2_000_000), outlet).slice(0, 25) : [];
      } catch {
        return [];
      }
    }),
  );
  const dead = Object.keys(FEEDS).filter((_, i) => !got[i].length);
  if (dead.length) console.warn(`[news] no stories from: ${dead.join(", ")}`);
  if (dead.length > Object.keys(FEEDS).length / 2) await log("warn", "Most news feeds did not answer", { dead });
  return cluster(got.flat());
}

export function newsPool(): Promise<Story[]> {
  if (!g.__saNews || Date.now() - g.__saNews.at > HOUR) {
    const pool = load();
    g.__saNews = { at: Date.now(), pool };
    pool.then((p) => !p.length && delete g.__saNews, () => delete g.__saNews);
  }
  return g.__saNews.pool;
}

/** The stories worth showing the Editor: ones that touch this business first, then the most covered, then the newest. */
export function shortlist(pool: Story[], about: string, usedUrls: string[], n = 45): Story[] {
  const used = new Set(usedUrls);
  const k = keys(about);
  const score = (s: Story) => {
    let hit = 0;
    for (const w of keys(`${s.title} ${s.summary}`)) if (k.has(w)) hit++;
    return Math.min(hit, 5) * 2 + (s.outlets - 1) * 3 - (Date.now() - s.at) / (48 * HOUR);
  };
  return pool.filter((s) => !used.has(s.url)).map((s) => ({ s, v: score(s) })).sort((a, b) => b.v - a.v).slice(0, n).map((x) => x.s);
}
