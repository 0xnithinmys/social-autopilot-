import "server-only";
import type { Brand } from "../brand";
import { contrast, mix } from "../image/color";

export type ThemeName = "dark" | "light" | "bold";

const sat = (h: string) => {
  const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  return Math.max(...c) - Math.min(...c);
};
/** Moves a colour towards black or white until it reads on the ground colour, keeping its hue. */
function readable(color: string, ground: string, need: number): string {
  const toward = contrast(ground, "#ffffff") > contrast(ground, "#000000") ? "#ffffff" : "#000000";
  for (let a = 1; a > 0; a -= 0.05) {
    const c = mix(color, toward, a);
    if (contrast(c, ground) >= need) return c;
  }
  return toward;
}

export function theme(brand: Brand, name: ThemeName) {
  const c = brand.colors;
  const all = [c.background, c.surface, c.accent, c.accent2, c.text].filter((x) => /^#[0-9a-f]{6}$/i.test(x));
  const byDark = [...all].sort((a, b) => contrast(b, "#ffffff") - contrast(a, "#ffffff"));
  let ink = byDark[0] ?? "#111827";
  while (contrast(ink, "#ffffff") < 12) ink = mix(ink, "#000000", 0.85);
  const vivid = [c.accent, c.accent2, c.background, c.surface].sort((a, b) => sat(b) - sat(a))[0];
  if (name === "light") {
    const bg = mix(vivid, "#ffffff", 0.06);
    const accent = readable(vivid, bg, 4.6);
    return { dark: false, bg, text: ink, muted: mix(ink, bg, 0.68), accent, accent2: accent, panel: "#ffffff" };
  }
  if (name === "bold") {
    const text = contrast(ink, vivid) >= contrast("#ffffff", vivid) ? ink : "#ffffff";
    // A mid-tone brand colour is nudged until the words on it are easy to read.
    const bg = readable(vivid, text, 4.6);
    return { dark: text === "#ffffff", bg, text, muted: readable(mix(text, bg, 0.8), bg, 4.5), accent: text, accent2: text, panel: mix(text === ink ? "#ffffff" : "#000000", bg, 0.35) };
  }
  const accent = readable(c.accent, ink, 6);
  return { dark: true, bg: ink, text: "#ffffff", muted: mix("#ffffff", ink, 0.72), accent, accent2: readable(c.accent2, ink, 6), panel: "#ffffff" };
}
