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

const rng = (seed: number) => {
  let s = (seed * 2654435761 + 1013904223) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return ((s ^ (s >>> 15)) >>> 0) / 4294967296;
  };
};
/** A wall of tiles with simple shapes in the brand's colours. The cells in `free` stay plain, for an icon on top. */
export function tiles(cols: number, rows: number, size: number, colors: string[], seed: number, free: number[] = []): { src: Promise<string>; cells: { x: number; y: number; bg: string }[] } {
  const r = rng(seed + 3);
  const cells: { x: number; y: number; bg: string }[] = [];
  let body = "";
  for (let i = 0; i < cols * rows; i++) {
    const cx = i % cols, cy = Math.floor(i / cols), x = cx * size, y = cy * size;
    // Neighbours never share a ground colour.
    const beside = [cx ? cells[i - 1].bg : "", cy ? cells[i - cols].bg : ""];
    const open = colors.filter((c) => !beside.includes(c));
    const bg = (open.length ? open : colors)[Math.floor(r() * (open.length || colors.length))];
    const rest = colors.filter((c) => c !== bg);
    const fg = rest[Math.floor(r() * rest.length)] ?? bg, alt = rest.filter((c) => c !== fg)[0] ?? fg;
    cells.push({ x, y, bg });
    // Half a pixel wider, so no hairline shows between two tiles.
    body += `<rect x="${x}" y="${y}" width="${size + 0.5}" height="${size + 0.5}" fill="${bg}"/>`;
    const shape = Math.floor(r() * 8), turn = Math.floor(r() * 4) * 90;
    if (free.includes(i)) continue;
    const h = size / 2;
    const art = [
      `<path d="M0 0H${size}A${size} ${size} 0 0 1 0 ${size}Z" fill="${fg}"/>`,
      `<path d="M0 0H${size}A${size} ${size} 0 0 1 0 ${size}Z" fill="${fg}"/><path d="M0 0H${h}A${h} ${h} 0 0 1 0 ${h}Z" fill="${alt}"/>`,
      `<path d="M0 ${h}A${h} ${h} 0 0 1 ${size} ${h}Z" fill="${fg}"/><path d="M0 ${size}A${h} ${h} 0 0 1 ${size} ${size}Z" fill="${alt}"/>`,
      `<circle cx="${h}" cy="${h}" r="${n(size * 0.36)}" fill="${fg}"/><circle cx="${h}" cy="${h}" r="${n(size * 0.15)}" fill="${bg}"/>`,
      `<path d="M0 0L${size} ${size}H0Z" fill="${fg}"/>`,
      Array.from({ length: 16 }, (_, k) => `<circle cx="${n(size * (0.14 + 0.24 * (k % 4)))}" cy="${n(size * (0.14 + 0.24 * Math.floor(k / 4)))}" r="${n(size * 0.055)}" fill="${fg}"/>`).join(""),
      Array.from({ length: 4 }, (_, k) => `<rect x="0" y="${n(size * (0.125 + 0.25 * k) - size * 0.0625)}" width="${size}" height="${n(size * 0.125)}" fill="${fg}"/>`).join(""),
      `<path d="M0 0A${h} ${h} 0 0 0 ${size} 0Z" fill="${fg}"/><path d="M0 ${size}A${h} ${h} 0 0 1 ${size} ${size}Z" fill="${fg}"/>`,
    ][shape];
    body += `<g transform="translate(${x} ${y}) rotate(${turn} ${h} ${h})">${art}</g>`;
  }
  return { src: png(`<svg xmlns="http://www.w3.org/2000/svg" width="${cols * size}" height="${rows * size}">${body}</svg>`), cells };
}

/** Fine dots, like the paper of a notebook. */
export const dotted = (w: number, h: number, color: string, gap = 45) =>
  png(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><pattern id="p" width="${gap}" height="${gap}" patternUnits="userSpaceOnUse"><circle cx="${gap / 2}" cy="${gap / 2}" r="2.6" fill="${color}"/></pattern></defs><rect width="100%" height="100%" fill="url(#p)"/></svg>`);
