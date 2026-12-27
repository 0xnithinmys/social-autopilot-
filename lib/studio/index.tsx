import "server-only";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import type { Brand } from "../brand";
import { theme } from "../engine/theme";
import { fonts, logoDataUri } from "../image/render";
import type { LayoutId } from "./catalog";
import { DRAW } from "./layouts";
import { type Card, H, W } from "./parts";
import { loadType } from "./type";

export type { Card } from "./parts";
/** The contact line on every image: the website, else the phone number, else the name. */
export const siteOf = (brand: Brand) => brand.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "") || brand.phone || brand.companyName;

/** Draws a card in a layout. Pure code: any card can be redrawn in any layout for free. Throws if words do not fit. */
export async function draw(layout: LayoutId, brand: Brand, card: Card, pic: string, seed: number): Promise<Buffer> {
  await loadType();
  const [logoDark, logoLight] = await Promise.all([brand.logoOnDark, brand.logoOnLight].map((l) => (l ? logoDataUri(l) : null)));
  const node = await DRAW[layout]({ c: card, name: brand.companyName, site: siteOf(brand), tagline: brand.tagline, logoDark, logoLight, dark: theme(brand, "dark"), light: theme(brand, "light"), bold: theme(brand, "bold", seed % 3 === 2 ? 1 : 0), pic, seed });
  const res = new ImageResponse(<div style={{ display: "flex", position: "relative", width: W, height: H }}>{node}</div>, { width: W, height: H, fonts: (await fonts()) as never });
  return sharp(Buffer.from(await res.arrayBuffer())).flatten({ background: "#ffffff" }).jpeg({ quality: 91, mozjpeg: true }).toBuffer();
}
