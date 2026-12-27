import "server-only";
import { lookup } from "node:dns/promises";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

export type PageInfo = {
  ok: boolean;
  url: string;
  status?: number;
  title: string | null;
  published: string | null;
  description: string | null;
  text: string;
  error?: string;
};

const MAX_BYTES = 600_000;

const blocked = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const) blocked.addSubnet(net, bits, "ipv4");
// Only ordinary public IPv6 (2000::/3) is allowed, without the ranges that wrap an IPv4 address.
for (const [net, bits] of [["2001::", 32], ["2001:db8::", 32], ["2002::", 16]] as const) blocked.addSubnet(net, bits, "ipv6");
export function privateAddress(ip: string): boolean {
  if (isIP(ip) === 4) return blocked.check(ip, "ipv4");
  if (isIP(ip) === 6) return !/^[23]/.test(ip) || blocked.check(ip, "ipv6");
  return true;
}
// Test-only escape hatch for local mock servers. It does nothing in production.
const allowPrivate = () => process.env.NODE_ENV !== "production" && process.env.AGENT_ALLOW_PRIVATE_FETCH === "1";

/** Resolves a name and refuses private addresses at the moment of connecting, so a name cannot change after a check. */
const guardedLookup: LookupFunction = (host, opts, cb) => {
  lookup(host, { ...opts, all: true }).then(
    (addrs) => {
      const ok = allowPrivate() ? addrs : addrs.filter((a) => !privateAddress(a.address));
      if (!ok.length) return cb(new Error("That address is not a public website."), "", 4);
      if (opts.all) (cb as unknown as (e: null, a: typeof ok) => void)(null, ok);
      else cb(null, ok[0].address, ok[0].family);
    },
    () => cb(new Error("That website could not be found."), "", 4),
  );
};

function checkUrl(u: URL) {
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("Only http and https pages can be opened.");
  if (allowPrivate()) return;
  if (u.port && u.port !== "80" && u.port !== "443") throw new Error("That address is not a public website.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && privateAddress(host)) throw new Error("That address is not a public website.");
}

export type Fetched = { url: string; status: number; type: string; body: Buffer };
function once(url: URL, accept: string, max: number): Promise<{ status: number; location: string | null; type: string; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const req = (url.protocol === "https:" ? httpsRequest : httpRequest)(
      url,
      { lookup: guardedLookup, timeout: 10_000, headers: { "User-Agent": "Mozilla/5.0 (compatible; KiteReader/1.0)", Accept: accept, "Accept-Encoding": "gzip, deflate, br", "Accept-Language": "en" } },
      (res) => {
        const status = res.statusCode ?? 0;
        const location = status >= 300 && status < 400 ? (res.headers.location ?? null) : null;
        const chunks: Buffer[] = [];
        let size = 0;
        const done = () => resolve({ status, location, type: String(res.headers["content-type"] ?? ""), body: Buffer.concat(chunks).subarray(0, max) });
        if (location) {
          res.destroy();
          return done();
        }
        const enc = String(res.headers["content-encoding"] ?? "");
        const out = enc === "gzip" ? res.pipe(createGunzip()) : enc === "br" ? res.pipe(createBrotliDecompress()) : enc === "deflate" ? res.pipe(createInflate()) : res;
        out.on("data", (c: Buffer) => {
          chunks.push(c);
          size += c.length;
          if (size >= max) {
            done();
            req.destroy();
          }
        });
        out.on("end", done);
        out.on("error", reject);
        res.on("error", reject);
      },
    );
    // The whole answer has 15 seconds, however slowly it drips.
    const timer = setTimeout(() => req.destroy(new Error("The website took too long to answer.")), 15_000);
    req.on("timeout", () => req.destroy(new Error("The website took too long to answer.")));
    req.on("error", reject);
    req.on("close", () => clearTimeout(timer));
    req.end();
  });
}

/** Opens an address a customer typed (or a page linked to). It can never reach the server's own network. */
export async function fetchPublic(raw: string, o: { accept?: string; max?: number } = {}): Promise<Fetched> {
  let url = new URL(raw);
  for (let hop = 0; hop < 5; hop++) {
    checkUrl(url);
    const r = await once(url, o.accept ?? "*/*", o.max ?? MAX_BYTES);
    if (!r.location) return { url: url.toString(), status: r.status, type: r.type, body: r.body };
    url = new URL(r.location, url);
  }
  throw new Error("The website redirects too many times.");
}

/** For addresses that come from a trusted service (photo search results). */
export async function assertPublic(u: URL) {
  checkUrl(u);
  if (allowPrivate()) return;
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addrs.length || addrs.some((x) => privateAddress(x.address))) throw new Error("That address is not a public website.");
}

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCharCode(Number(n)));

function meta(html: string, names: string[]): string | null {
  for (const n of names) {
    const re = new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${n}["'][^>]*>`, "i");
    const tag = html.match(re)?.[0];
    const content = tag?.match(/content=["']([^"']+)["']/i)?.[1];
    if (content) return decode(content.trim());
  }
  return null;
}

function publishedDate(html: string): string | null {
  const fromMeta = meta(html, ["article:published_time", "og:published_time", "datePublished", "date", "pubdate", "publish-date", "parsely-pub-date", "dc.date"]);
  const fromLd = html.match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1];
  const fromTime = html.match(/<time[^>]+datetime=["']([^"']+)["']/i)?.[1];
  for (const c of [fromMeta, fromLd, fromTime]) {
    if (!c) continue;
    const d = new Date(c);
    if (!Number.isNaN(d.getTime()) && d.getFullYear() > 2000) return d.toISOString().slice(0, 10);
  }
  return null;
}

/** The readable text of a page, without menus, scripts and styles. */
export const pageText = (html: string, max: number) =>
  decode(
    html
      .replace(/<(script|style|noscript|svg|nav|footer|header)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " "),
  )
    .trim()
    .slice(0, max);
export const pageMeta = meta;
export const pageTitle = (html: string) => decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "") || meta(html, ["og:title"]);

/** Opens a public web page and returns its title, publish date and the start of its text. */
export async function openPage(raw: string): Promise<PageInfo> {
  const none = { title: null, published: null, description: null, text: "" };
  try {
    const r = await fetchPublic(raw, { accept: "text/html,application/xhtml+xml" });
    if (r.status >= 400) return { ok: false, url: r.url, status: r.status, ...none, error: `The site answered ${r.status}.` };
    const html = r.body.toString("utf8");
    return { ok: true, url: r.url, status: r.status, title: pageTitle(html) || null, published: publishedDate(html), description: meta(html, ["og:description", "description"]), text: pageText(html, 2500) };
  } catch (e) {
    return { ok: false, url: raw, ...none, error: e instanceof Error ? e.message : String(e) };
  }
}
