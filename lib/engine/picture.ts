import "server-only";
import sharp from "sharp";
import { S } from "../ai/schema";
import { model } from "../ai/openai";
import { contactSheet, loadPicture, PictureBox, searchPictures, searchPixabay } from "../image/pictures";
import { ask } from "./ask";
import { BudgetError, type Meter } from "./meter";
import { CATALOG, type LayoutId } from "../studio/catalog";


export const LOOKS = {
  photo: "Editorial photograph for a premium magazine, shot on a full-frame camera with a 35mm lens, natural directional light, shallow depth of field, true-to-life skin and materials, subtle film grain, uncluttered background.",
  still: "Premium still-life photograph of real objects, sculpted studio light, one bold coloured backdrop, crisp shadows, tactile materials, art-directed like a design magazine cover.",
  cinematic: "Cinematic photograph, golden-hour or practical light, rich contrast, quiet mood, a single clear subject in a real place, natural colours.",
} as const;
export type Look = keyof typeof LOOKS;

/**
 * One picture for this post: a free photo when a good one exists, otherwise a generated one.
 * PICTURE_SOURCE=ai turns that round. `skip` holds photos this customer already used.
 */
export async function makePicture(brief: string, queries: string[], look: Look, layout: LayoutId, tint: string, meter: Meter, o: { skip?: string[]; only?: "ai"; about?: string } = {}): Promise<{ data: string; from: "ai" | "stock"; url: string }> {
  const ai = () => generate(brief, look, layout, tint, meter);
  const free = () => stock(o.about || brief, queries, meter, o.skip ?? []);
  if (o.only === "ai") return ai();
  const [first, second] = process.env.PICTURE_SOURCE?.trim() === "ai" ? [ai, free] : [free, ai];
  try {
    return await first();
  } catch (e) {
    if (e instanceof BudgetError) throw e;
    console.warn(`[picture] ${e instanceof Error ? e.message : e} Trying the other source.`);
    return second();
  }
}

async function generate(brief: string, look: Look, layout: LayoutId, tint: string, meter: Meter): Promise<{ data: string; from: "ai"; url: string }> {
  const size = CATALOG[layout].picture;
  if (!size) throw new Error(`The ${layout} layout has no picture.`);
  const [width, height] = size;
  const url = process.env.OPENAI_IMAGE_URL?.trim();
  if (!url) throw new Error("No image model is set up.");
  meter.guard("picture");
  const deployment = process.env.OPENAI_IMAGE_MODEL?.trim() || new URL(url).pathname.split("/").filter(Boolean).pop() || "";
  const place = layout === "poster" ? "Subject in the upper half of the frame; the lower half is simple and calm." : layout === "split" ? "Tall narrow composition, subject centred." : "Subject centred, nothing important at the edges.";
  const prompt = `${brief}\n${LOOKS[look]} ${place} Let the colour ${tint} appear naturally somewhere in the scene. No text, letters, numbers, logos or watermarks anywhere.`;
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(url, {
      method: "POST",
      headers: { "api-key": process.env.OPENAI_IMAGE_KEY?.trim() || process.env.OPENAI_API_KEY?.trim() || "", "Content-Type": "application/json" },
      body: JSON.stringify({ model: deployment, prompt, width, height, output_format: "png", n: 1 }),
      signal: AbortSignal.timeout(120_000),
    });
    if (r.status === 429 && attempt < 3) {
      await new Promise((res) => setTimeout(res, Math.min(60, Number(r.headers.get("retry-after")) || 15) * 1000));
      continue;
    }
    if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const b64 = ((await r.json()) as { data?: { b64_json?: string }[] }).data?.[0]?.b64_json;
    if (!b64) throw new Error("no image returned");
    meter.picture("picture", deployment, width, height);
    const jpeg = await sharp(Buffer.from(b64, "base64")).jpeg({ quality: 92 }).toBuffer();
    return { data: `data:image/jpeg;base64,${jpeg.toString("base64")}`, from: "ai", url: "" };
  }
}

/** Free photos: several searches, then one cheap look at a contact sheet to choose the one that fits, or none. */
export async function stock(about: string, queries: string[], meter: Meter, skip: string[]): Promise<{ data: string; from: "stock"; url: string }> {
  const box = new PictureBox();
  const sets = await Promise.all(
    queries.slice(0, 4).map(async (q) => {
      const find = async () => {
        const pix = await searchPixabay(q, "photo", box).catch(() => null);
        return pix?.pictures.length ? pix : searchPictures(q, "photo", box).catch(() => null);
      };
      // A slow photo site must not hold up the post.
      return Promise.race([find(), new Promise<null>((r) => setTimeout(() => r(null), 20_000))]);
    }),
  );
  const thumbs = new Map<string, string>();
  // Take turns between the searches so one of them cannot fill the sheet.
  const lists = sets.filter((x) => !!x).map((x) => [...x.thumbs]);
  for (let i = 0; i < 6; i++) for (const l of lists) if (l[i] && thumbs.size < 12 && !skip.includes(box.get(l[i][0])?.pageUrl ?? "")) thumbs.set(...l[i]);
  if (!thumbs.size) throw new Error("No free photo was found.");
  const refs = [...thumbs.keys()];
  const a = await ask<{ ranked: string[] }>({
    step: "choose photo", model: model(), meter,
    instructions: "You choose free stock photos for a small business's LinkedIn posts. Rank up to 3 photos that a reader would accept as fitting the post, best first. A photo fits when it shows the kind of people, place, object or work the post is about; it does not need to show the exact point. Prefer natural light, one clear subject and real situations. Leave out photos that are off-topic, dated, badly lit or cluttered, and any with readable brand names or logos, masks, or a flag or place that contradicts the post. Return an empty list only when nothing fits.",
    input: [{ type: "input_text", text: `The post: ${about}` }, { type: "input_image", image_url: await contactSheet(thumbs), detail: "high" }],
    schema: S.obj({ ranked: S.arr(S.enum(refs), "Up to 3 labels") }),
    maxTokens: 1500,
  });
  for (const ref of a.ranked) {
    try {
      const p = box.get(ref)!;
      return { data: await loadPicture(p), from: "stock", url: p.pageUrl };
    } catch {
      /* try the next one */
    }
  }
  throw new Error("No free photo was good enough.");
}
