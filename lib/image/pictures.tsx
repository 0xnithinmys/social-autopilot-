import "server-only";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { assertPublic } from "../web";
import { fonts } from "./render";

/**
 * Pictures the Designer can put in an image: free photos and illustrations from Openverse (only CC0 and public
 * domain, so no credit line is needed and commercial use is allowed), and AI illustrations when an image model is
 * configured (OPENAI_IMAGE_MODEL).
 */

export type Picture = {
  ref: string;
  kind: "photo" | "illustration" | "ai" | "character";
  title: string;
  creator: string;
  license: string;
  pageUrl: string;
  url: string;
  thumb: string;
  width: number;
  height: number;
  /** Loaded image as a data URI, filled on first use */
  data?: string;
  transparent?: boolean;
};

/** The pictures one Designer run has found, by reference (p1, p2, ... and a1, a2, ... for AI ones). */
export class PictureBox {
  private items = new Map<string, Picture>();
  private n = { p: 0, a: 0, c: 0 };
  add(p: Omit<Picture, "ref">): Picture {
    const prefix = p.kind === "ai" ? "a" : p.kind === "character" ? "c" : "p";
    const pic = { ...p, ref: `${prefix}${++this.n[prefix]}` };
    this.items.set(pic.ref, pic);
    return pic;
  }
  get(ref: string) {
    return this.items.get(ref.trim().toLowerCase());
  }
  has(ref: string) {
    return this.items.has(ref.trim().toLowerCase());
  }
  refs() {
    return [...this.items.keys()];
  }
}

const UA = { "User-Agent": "Kite/1.0 (social image designer)" };
const MAX_BYTES = 12_000_000;

// Photo sites answer 429 when many thumbnails load at once: at most 4 downloads run together, and a 429 waits and retries.
let running = 0;
const waiting: (() => void)[] = [];
async function slot<T>(work: () => Promise<T>): Promise<T> {
  if (running >= 4) await new Promise<void>((r) => waiting.push(r));
  else running++;
  try {
    return await work();
  } finally {
    // Hand the place straight to the next in line, or free it.
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}

const fetchBytes = (raw: string, timeoutMs = 15_000) => slot(() => fetchNow(raw, timeoutMs));
async function fetchNow(raw: string, timeoutMs: number): Promise<{ buf: Buffer; type: string }> {
  const u = new URL(raw);
  await assertPublic(u);
  let res = await fetch(u, { headers: UA, redirect: "follow", signal: AbortSignal.timeout(timeoutMs) });
  for (let i = 1; res.status === 429 && i <= 2; i++) {
    await new Promise((r) => setTimeout(r, Math.min(3, Number(res.headers.get("retry-after")) || i) * 1000));
    res = await fetch(u, { headers: UA, redirect: "follow", signal: AbortSignal.timeout(timeoutMs) });
  }
  if (res.url && res.url !== u.toString()) await assertPublic(new URL(res.url));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const type = res.headers.get("content-type") ?? "";
  if (!type.startsWith("image/")) throw new Error("Not an image");
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > MAX_BYTES) throw new Error("Image too large");
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_BYTES) throw new Error("Image too large");
  return { buf, type };
}

type OpenverseResult = {
  id: string;
  title?: string;
  creator?: string;
  license: string;
  url: string;
  thumbnail: string;
  foreign_landing_url?: string;
  width?: number;
  height?: number;
};

const OPENVERSE = process.env.OPENVERSE_URL?.trim() || "https://api.openverse.org";

/** Searches free pictures and returns up to 6 that downloaded, each with a small thumbnail for the contact sheet. */
export async function searchPictures(query: string, kind: "photo" | "illustration", box: PictureBox): Promise<{ pictures: Picture[]; thumbs: Map<string, string> }> {
  const q = new URL("/v1/images/", OPENVERSE);
  q.searchParams.set("q", query.slice(0, 100));
  q.searchParams.set("license", "cc0,pdm");
  q.searchParams.set("category", kind === "photo" ? "photograph" : "illustration,digitized_artwork");
  q.searchParams.set("mature", "false");
  q.searchParams.set("page_size", "20");
  const res = await fetch(q, { headers: UA, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Picture search failed (HTTP ${res.status})`);
  const json = (await res.json()) as { results?: OpenverseResult[] };
  const minW = kind === "photo" ? 800 : 400;
  const candidates = (json.results ?? []).filter((r) => (r.width ?? 0) >= minW && (r.height ?? 0) >= minW * 0.5).slice(0, 10);
  const loaded = await Promise.all(
    candidates.map(async (r) => {
      try {
        const { buf } = await fetchBytes(r.thumbnail, 10_000);
        const small = await sharp(buf).rotate().resize(360, 300, { fit: "cover" }).jpeg({ quality: 75 }).toBuffer();
        return { r, thumb: `data:image/jpeg;base64,${small.toString("base64")}` };
      } catch {
        return null;
      }
    }),
  );
  const pictures: Picture[] = [];
  const thumbs = new Map<string, string>();
  for (const x of loaded) {
    if (!x || pictures.length >= 6) continue;
    const p = box.add({
      kind,
      title: (x.r.title ?? "").slice(0, 80),
      creator: (x.r.creator ?? "").slice(0, 60),
      license: x.r.license.toUpperCase(),
      pageUrl: x.r.foreign_landing_url ?? "",
      url: x.r.url,
      thumb: x.r.thumbnail,
      width: x.r.width ?? 0,
      height: x.r.height ?? 0,
    });
    pictures.push(p);
    thumbs.set(p.ref, x.thumb);
  }
  return { pictures, thumbs };
}

/** A numbered grid of thumbnails, so the agent can see the candidates and pick by reference. */
export async function contactSheet(thumbs: Map<string, string>): Promise<string> {
  const entries = [...thumbs.entries()];
  const W = 1140;
  const rows = Math.ceil(entries.length / 3);
  const H = rows * 340 + 20;
  const res = new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", flexWrap: "wrap", backgroundColor: "#222222", padding: 10, fontFamily: "Manrope" }}>
        {entries.map(([ref, src]) => (
          <div key={ref} style={{ display: "flex", flexDirection: "column", width: 360, height: 320, margin: 10, position: "relative" }}>
            <img src={src} width={360} height={300} style={{ objectFit: "cover" }} alt="" />
            <div style={{ position: "absolute", left: 8, top: 8, display: "flex", padding: "4px 14px", borderRadius: 10, backgroundColor: "#ffdd00", color: "#000000", fontSize: 30, fontWeight: 800 }}>
              {ref}
            </div>
          </div>
        ))}
      </div>
    ),
    { width: W, height: H, fonts: await fonts() },
  );
  const jpeg = await sharp(Buffer.from(await res.arrayBuffer())).jpeg({ quality: 78 }).toBuffer();
  return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
}

/** Downloads the full picture once and keeps it as a data URI sized for the canvas. */
export async function loadPicture(p: Picture): Promise<string> {
  if (p.data) return p.data;
  const { buf } = await fetchBytes(p.url);
  const img = sharp(buf).rotate().resize(1400, 1400, { fit: "inside", withoutEnlargement: true });
  const meta = await sharp(buf).metadata();
  const keepAlpha = p.kind !== "photo" && !!meta.hasAlpha;
  const out = keepAlpha ? await img.png().toBuffer() : await img.jpeg({ quality: 88 }).toBuffer();
  p.transparent = keepAlpha;
  p.data = `data:image/${keepAlpha ? "png" : "jpeg"};base64,${out.toString("base64")}`;
  return p.data;
}

// ---------- Pixabay (optional) ----------
// With a free PIXABAY_API_KEY, searches use Pixabay first: good photos (people included) and lots of cartoon and
// vector illustrations. The Pixabay licence allows commercial use without attribution, and its API terms ask that
// images are downloaded rather than hotlinked, which is what Kite does. Kite still records the creator in the credits.
type PixabayHit = { id: number; pageURL: string; tags: string; previewURL: string; webformatURL: string; largeImageURL: string; imageWidth: number; imageHeight: number; user: string };

export async function searchPixabay(query: string, kind: "photo" | "illustration", box: PictureBox): Promise<{ pictures: Picture[]; thumbs: Map<string, string> }> {
  const key = process.env.PIXABAY_API_KEY?.trim();
  if (!key) return { pictures: [], thumbs: new Map() };
  const q = new URL("https://pixabay.com/api/");
  q.searchParams.set("key", key);
  q.searchParams.set("q", query.slice(0, 100));
  q.searchParams.set("image_type", kind === "photo" ? "photo" : "illustration");
  q.searchParams.set("safesearch", "true");
  q.searchParams.set("per_page", "20");
  const res = await fetch(q, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Pixabay search failed (HTTP ${res.status})`);
  const json = (await res.json()) as { hits?: PixabayHit[] };
  const loaded = await Promise.all(
    (json.hits ?? []).slice(0, 8).map(async (r) => {
      try {
        // The preview comes from Pixabay's CDN; the larger sizes are rate-limited, so only the chosen photo uses one.
        const { buf } = await fetchBytes(r.previewURL, 10_000);
        const small = await sharp(buf).resize(360, 300, { fit: kind === "photo" ? "cover" : "contain", background: "#eef1f6" }).flatten({ background: "#eef1f6" }).jpeg({ quality: 75 }).toBuffer();
        return { r, thumb: `data:image/jpeg;base64,${small.toString("base64")}` };
      } catch {
        return null;
      }
    }),
  );
  const pictures: Picture[] = [];
  const thumbs = new Map<string, string>();
  for (const x of loaded) {
    if (!x || pictures.length >= 6) continue;
    const p = box.add({ kind, title: x.r.tags.slice(0, 80), creator: x.r.user.slice(0, 60), license: "Pixabay", pageUrl: x.r.pageURL, url: x.r.largeImageURL, thumb: x.r.webformatURL, width: x.r.imageWidth, height: x.r.imageHeight });
    pictures.push(p);
    thumbs.set(p.ref, x.thumb);
  }
  return { pictures, thumbs };
}
