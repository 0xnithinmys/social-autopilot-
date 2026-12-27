import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { fetchPublic } from "../web";
import { q1 } from "../db";
import { wid } from "../tenant";

// 4:5 portrait: the largest feed size on Instagram, and it displays well on LinkedIn too.

type FontWeight = 400 | 500 | 700 | 800;
let fontCache: { name: string; data: ArrayBuffer; weight: FontWeight; style: "normal" | "italic" }[] | null = null;

/**
 * The type library (all OFL, see assets/fonts): Manrope (the brand face, body text), display faces for headlines and
 * big numbers (Space Grotesk, Inter Tight, Bricolage Grotesque), italic serifs for accent words (Instrument Serif,
 * Fraunces, Playfair Display, DM Serif Display) and JetBrains Mono for dashboard values.
 */
export async function fonts() {
  if (fontCache) return fontCache;
  const dir = path.join(process.cwd(), "assets", "fonts");
  const load = async (file: string, name: string, weight: FontWeight, style: "normal" | "italic" = "normal") => {
    const buf = await readFile(path.join(dir, file));
    return { name, data: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, weight, style };
  };
  fontCache = await Promise.all([
    load("Manrope-Medium.ttf", "Manrope", 500),
    load("Manrope-Bold.ttf", "Manrope", 700),
    load("Manrope-ExtraBold.ttf", "Manrope", 800),
    load("InstrumentSerif-Regular.ttf", "Instrument Serif", 400),
    load("InstrumentSerif-Italic.ttf", "Instrument Serif", 400, "italic"),
    load("SpaceGrotesk-Bold.ttf", "Space Grotesk", 700),
    load("InterTight-ExtraBold.ttf", "Inter Tight", 800),
    load("InterTight-Medium.ttf", "Inter Tight", 500),
    load("Anton-Regular.ttf", "Anton", 400),
    load("Caveat-Bold.ttf", "Caveat", 700),
    load("BricolageGrotesque-ExtraBold.ttf", "Bricolage Grotesque", 800),
    load("Fraunces-SemiBoldItalic.ttf", "Fraunces", 500, "italic"),
    load("PlayfairDisplay-BoldItalic.ttf", "Playfair Display", 700, "italic"),
    load("DMSerifDisplay-Italic.ttf", "DM Serif Display", 400, "italic"),
    load("JetBrainsMono-Medium.ttf", "JetBrains Mono", 500),
    load("JetBrainsMono-Bold.ttf", "JetBrains Mono", 700),
  ]);
  return fontCache;
}

// Logos are fetched once and kept (a design renders a dozen drafts; a slow website must not drop the logo from one).
const logoCache = new Map<string, { uri: string; at: number }>();
const LOGO_TTL = 6 * 3600_000;

/**
 * Loads a logo as a data URI Satori can draw: one of the customer's uploads (/media/<id>.png), one that ships with
 * the app (/brand/<file>), or a public https address.
 */
export async function logoDataUri(src: string): Promise<string | null> {
  const hit = logoCache.get(src);
  if (hit && Date.now() - hit.at < LOGO_TTL) return hit.uri;
  try {
    let buf: Buffer | undefined;
    const own = src.match(/^\/media\/([0-9a-f-]{36})\.png$/i)?.[1];
    if (own) buf = (await q1<{ data: Buffer }>("SELECT data FROM images WHERE id = $1 AND workspace_id = $2", [own, wid()]))?.data;
    else if (/^\/brand\/[\w-]+\.(png|jpe?g|webp)$/i.test(src)) buf = await readFile(path.join(process.cwd(), "public", "brand", path.basename(src)));
    else if (/^https:\/\//.test(src)) {
      const r = await fetchPublic(src, { accept: "image/*", max: 4_000_000 });
      if (r.status === 200) buf = r.body;
    }
    if (!buf) return hit?.uri ?? null;
    const uri = `data:image/png;base64,${(await sharp(buf).resize(900, 300, { fit: "inside", withoutEnlargement: true }).png().toBuffer()).toString("base64")}`;
    if (logoCache.size > 300) logoCache.clear();
    logoCache.set(src, { uri, at: Date.now() });
    return uri;
  } catch {
    // An older copy beats no logo; without one the company name is set in type.
    return hit?.uri ?? null;
  }
}

export async function saveImage(data: Buffer, mime = "image/jpeg", keep = false): Promise<string> {
  const row = await q1<{ id: string }>("INSERT INTO images (workspace_id, mime, data, keep) VALUES ($1, $2, $3, $4) RETURNING id", [wid(), mime, data, keep]);
  if (!row) throw new Error("Could not save image.");
  return row.id;
}
