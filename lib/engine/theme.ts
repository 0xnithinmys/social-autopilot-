import type { Brand } from "../brand";
import { contrast, mix } from "../image/color";

// No server code here: the colour settings show the same colours the images use.

export type ThemeName = "dark" | "light" | "bold";
export type Colors = Brand["colors"];
/** A block of colour with words that read on it. */
export type Ground = { bg: string; text: string };

const isHex = (x: unknown): x is string => typeof x === "string" && /^#[0-9a-f]{6}$/i.test(x);
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const vividness = (h: string) => Math.max(...rgb(h)) - Math.min(...rgb(h));
/** Two colours that would be hard to tell apart next to each other. */
export const near = (a: string, b: string) => rgb(a).reduce((s, v, i) => s + Math.abs(v - rgb(b)[i]), 0) < 90;
/** Darkens a colour until white words on it are very easy to read. */
export function darken(color: string, need = 13.5): string {
  let c = color;
  while (contrast(c, "#ffffff") < need) c = mix(c, "#000000", 0.88);
  return c;
}
/** Moves a colour towards black or white until it reads on the ground colour, keeping its hue. */
function readable(color: string, ground: string, need: number): string {
  const toward = contrast(ground, "#ffffff") > contrast(ground, "#000000") ? "#ffffff" : "#000000";
  for (let a = 1; a > 0; a -= 0.05) {
    const c = mix(color, toward, a);
    if (contrast(c, ground) >= need) return c;
  }
  return toward;
}

/** The five colours a customer sets. A brand saved before there were five gets the missing ones from the others. */
export function fullColors(c: Colors) {
  const main = isHex(c.accent) ? c.accent : "#e4572e";
  const second = isHex(c.accent2) ? c.accent2 : mix(main, "#ffffff", 0.45);
  // A soft tint always belongs; mixing two brand colours often turns to mud.
  const third = isHex(c.accent3) ? c.accent3 : near(main, second) ? mix(main, "#000000", 0.62) : mix(main, "#ffffff", 0.32);
  return { accent: main, accent2: second, accent3: third, background: isHex(c.background) ? c.background : darken(main), light: isHex(c.light) ? c.light : mix(main, "#ffffff", 0.06) };
}

export function theme(brand: Pick<Brand, "colors">, name: ThemeName, turn = 0) {
  const c = fullColors(brand.colors);
  const ink = darken([c.background, brand.colors.text].filter(isHex).sort((a, b) => contrast(b, "#ffffff") - contrast(a, "#ffffff"))[0]);
  // A grey main colour gives way to the brand's liveliest one.
  const main = vividness(c.accent) >= 40 ? c.accent : [c.accent, c.accent2, c.accent3, c.background].sort((a, b) => vividness(b) - vividness(a))[0];
  const block = (color: string): Ground => {
    const text = contrast(ink, color) >= contrast("#ffffff", color) ? ink : "#ffffff";
    // A mid-tone brand colour is nudged until the words on it are easy to read.
    return { bg: readable(color, text, 4.6), text };
  };
  /** The brand's other colours, as blocks that stand out from this ground and from each other. */
  const popsOn = (bg: string): [Ground, Ground] => {
    const out: Ground[] = [];
    for (const x of [c.accent2, c.accent3, ink, "#ffffff", main, mix(main, "#ffffff", 0.4)].map(block)) if (out.length < 2 && !near(x.bg, bg) && !out.some((o) => near(o.bg, x.bg))) out.push(x);
    return [out[0] ?? block("#ffffff"), out[1] ?? out[0] ?? block(ink)];
  };
  const base = { ink, main: block(main) };
  if (name === "light") {
    const paper = contrast(ink, c.light) >= 9 ? c.light : mix(c.light, "#ffffff", 0.12);
    const accent = readable(main, paper, 4.6);
    return { ...base, dark: false, bg: paper, text: ink, muted: mix(ink, paper, 0.74), accent, accent2: readable(c.accent2, paper, 4.6), panel: "#ffffff", pops: popsOn(paper) };
  }
  if (name === "bold") {
    const g = block(turn && vividness(c.accent2) >= 40 && !near(c.accent2, main) ? c.accent2 : main);
    // The key words take another brand colour when it reads by itself.
    const accent = [c.accent2, c.accent3, c.accent, c.light].find((x) => !near(x, g.text) && contrast(x, g.bg) >= 4.6) ?? g.text;
    return { ...base, dark: g.text === "#ffffff", ...g, muted: readable(mix(g.text, g.bg, 0.86), g.bg, 4.5), accent, accent2: g.text, panel: mix(g.text === ink ? "#ffffff" : "#000000", g.bg, 0.35), pops: popsOn(g.bg) };
  }
  const own = [main, c.accent2, c.accent3].filter((x) => vividness(x) >= 40 && contrast(x, ink) >= 5)[0];
  const accent = own ?? readable(main, ink, 5);
  return { ...base, dark: true, bg: ink, text: "#ffffff", muted: mix("#ffffff", ink, 0.76), accent, accent2: readable(near(c.accent2, accent) ? c.accent3 : c.accent2, ink, 5), panel: "#ffffff", pops: popsOn(ink) };
}
export type Theme = ReturnType<typeof theme>;
