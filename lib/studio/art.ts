import "server-only";
import sharp from "sharp";
import { mix } from "../image/color";

/** Artwork drawn by code in the brand's colours: free, sharp, and different for every post (the seed changes it). */
const png = async (svg: string) => `data:image/png;base64,${(await sharp(Buffer.from(svg)).png().toBuffer()).toString("base64")}`;
const n = (v: number) => v.toFixed(1);

/** A lit sphere made of dots. */
export function orb(size: number, a: string, b: string, seed: number): Promise<string> {
  const step = size / 74, r = size / 2;
  const light = [[-0.45, -0.5], [0.45, -0.45], [-0.2, 0.55], [0.5, 0.35]][seed % 4];
  let dots = "";
  for (let y = 0; y < 74; y++)
    for (let x = 0; x < 74; x++) {
      const u = ((x + 0.5 + (y % 2) / 2) * step - r) / r, v = ((y + 0.5) * step - r) / r;
      const d = u * u + v * v;
      if (d > 0.97) continue;
      const z = Math.sqrt(1 - d);
      const lit = Math.max(0, (u * light[0] + v * light[1] + z * 0.72) / 0.98);
      const wave = 0.5 + 0.5 * Math.sin(u * 5 + v * 4 + seed);
      const size1 = step * (0.1 + 0.44 * Math.pow(lit, 0.9));
      dots += `<circle cx="${n(r + u * r)}" cy="${n(r + v * r)}" r="${n(size1)}" fill="${mix(a, b, Math.min(1, Math.max(0, lit * 0.6 + wave * 0.4)))}" opacity="${n(0.25 + 0.75 * lit)}"/>`;
    }
  return png(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${dots}</svg>`);
}

/** Tall soft bars of light, like an equaliser. */
export function bars(w: number, h: number, a: string, b: string, seed: number): Promise<string> {
  const count = 9, bw = w / count;
  let defs = "", body = "";
  for (let i = 0; i < count; i++) {
    const top = 0.12 + 0.62 * Math.abs(Math.sin(i * 0.55 + seed * 0.9));
    const c = mix(a, b, i / (count - 1));
    defs += `<linearGradient id="g${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity="0"/><stop offset="0.45" stop-color="${c}" stop-opacity="0.45"/><stop offset="1" stop-color="${c}" stop-opacity="0.95"/></linearGradient>`;
    body += `<rect x="${n(i * bw)}" y="${n(h * (1 - top) * 0.75)}" width="${n(bw + 0.5)}" height="${h}" fill="url(#g${i})"/>`;
  }
  return png(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs>${defs}</defs>${body}</svg>`);
}

/** Big blurred colour fields. */
export function aurora(w: number, h: number, base: string, colors: string[], seed: number): Promise<string> {
  const spots = [[0.1, 0.05, 0.75], [0.95, 0.35, 0.7], [0.25, 0.95, 0.8]];
  const turn = seed % 2 ? (x: number) => 1 - x : (x: number) => x;
  const defs = colors.map((c, i) => `<radialGradient id="r${i}" gradientUnits="userSpaceOnUse" cx="${n(turn(spots[i % 3][0]) * w)}" cy="${n(spots[i % 3][1] * h)}" r="${n(spots[i % 3][2] * w)}"><stop offset="0" stop-color="${c}" stop-opacity="0.95"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join("");
  return png(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs>${defs}</defs><rect width="100%" height="100%" fill="${base}"/>${colors.map((_, i) => `<rect width="100%" height="100%" fill="url(#r${i})"/>`).join("")}</svg>`);
}

/** The torn edge of a paper bill. */
export const zigzag = (w: number, color: string, up = false) => {
  const t = 24, k = Math.round(w / t);
  let d = up ? `M0 20` : `M0 0`;
  for (let i = 0; i < k; i++) d += up ? ` L${n((i + 0.5) * (w / k))} 0 L${n((i + 1) * (w / k))} 20` : ` L${n((i + 0.5) * (w / k))} 20 L${n((i + 1) * (w / k))} 0`;
  return `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="20"><path d="${d}Z" fill="${color}"/></svg>`).toString("base64")}`;
};
export const barcode = (w: number, h: number, color: string, seed: number) => {
  let x = 0, b = "", s = seed + 7;
  while (x < w) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const a = 2 + (s >> 8) % 7;
    b += `<rect x="${x}" width="${Math.min(a, w - x)}" height="${h}" fill="${color}"/>`;
    x += a + 3 + ((s >> 14) % 6);
  }
  return `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${b}</svg>`).toString("base64")}`;
};
