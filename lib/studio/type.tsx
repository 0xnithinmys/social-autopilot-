import "server-only";
import opentype, { type Font } from "opentype.js";
import { fonts } from "../image/render";

/**
 * Text that always fits. Words are measured with the real font files and broken into lines here, so a layout can
 * never overflow its box: it takes the biggest size that fits, or reports that nothing does.
 */
export type Face = { family: string; weight: 400 | 500 | 700 | 800; italic?: boolean; track?: number; scale?: number };
export const F = {
  sans: { family: "Inter Tight", weight: 500, track: -0.035 },
  bold: { family: "Inter Tight", weight: 800, track: -0.035 },
  round: { family: "Manrope", weight: 800, track: -0.03 },
  text: { family: "Manrope", weight: 500, track: -0.005 },
  textBold: { family: "Manrope", weight: 700, track: -0.005 },
  tall: { family: "Anton", weight: 400, track: 0 },
  serif: { family: "Instrument Serif", weight: 400, track: -0.02 },
  serifItalic: { family: "Instrument Serif", weight: 400, italic: true, track: -0.02, scale: 1.06 },
  grotesk: { family: "Bricolage Grotesque", weight: 800, track: -0.03 },
  tech: { family: "Space Grotesk", weight: 700, track: -0.03 },
  mono: { family: "JetBrains Mono", weight: 500, track: -0.02 },
  monoBold: { family: "JetBrains Mono", weight: 700, track: -0.02 },
  hand: { family: "Caveat", weight: 700, track: 0 },
} satisfies Record<string, Face>;

const parsed = new Map<string, Font>();
export async function loadType() {
  if (parsed.size) return;
  for (const f of await fonts()) parsed.set(`${f.name}|${f.weight}|${f.style}`, opentype.parse(f.data));
}
const fontOf = (f: Face) => {
  const x = parsed.get(`${f.family}|${f.weight}|${f.italic ? "italic" : "normal"}`);
  if (!x) throw new Error(`Font not loaded: ${f.family} ${f.weight}`);
  return x;
};
/** Emoji and hidden characters have no glyph; a missing rupee sign becomes Rs. */
export function clean(text: string, f: Face): string {
  const t = text.replace(/\p{Extended_Pictographic}|[\uFE0F\u200B-\u200D\u2060\uFEFF\u00AD]/gu, "").replace(/\s+/g, " ").trim();
  return t.includes("₹") && !fontOf(f).charToGlyphIndex("₹") ? t.replace(/₹\s?/g, "Rs ") : t;
}
export const width = (t: string, f: Face, size: number) => fontOf(f).getAdvanceWidth(t, size * (f.scale ?? 1)) + t.length * (f.track ?? 0) * size;

type Word = { t: string; on: boolean };
export type Set = { size: number; lines: Word[][]; height: number };
const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

function wordsOf(text: string, highlight: string): Word[] {
  const ws = text.split(" ").filter(Boolean);
  const h = highlight.split(" ").map(norm).filter(Boolean);
  let at = -1;
  for (let i = 0; h.length && i + h.length <= ws.length && at < 0; i++) if (h.every((x, k) => norm(ws[i + k]) === x)) at = i;
  return ws.map((t, i) => ({ t, on: at >= 0 && i >= at && i < at + h.length }));
}
function breakLines(ws: Word[], a: Face, b: Face, size: number, max: number): Word[][] | null {
  const lines: Word[][] = [[]];
  let x = 0;
  const gap = size * 0.24;
  for (const w of ws) {
    const n = width(w.t, w.on ? b : a, size);
    if (n > max) return null;
    if (x && x + gap + n > max) {
      lines.push([w]);
      x = n;
    } else {
      lines[lines.length - 1].push(w);
      x += (x ? gap : 0) + n;
    }
  }
  return lines;
}

export type FitOptions = { text: string; highlight?: string; face: Face; accentFace?: Face; w: number; h: number; max: number; min: number; lh?: number; upper?: boolean };
export function fitText(o: FitOptions): Set {
  const accent = o.accentFace ?? o.face;
  const up = (s: string) => (o.upper ? s.toUpperCase() : s);
  const ws = wordsOf(up(clean(o.text, o.face)), up(clean(o.highlight ?? "", o.face)));
  const lh = o.lh ?? 1.04;
  for (let size = o.max; size >= o.min; size -= size > 60 ? 4 : 1) {
    // Rendering and measuring can differ by a hair, so 1.5% of the width is kept back.
    const lines = breakLines(ws, o.face, accent, size, o.w * 0.985);
    if (lines && lines.length * size * lh <= o.h) return { size, lines, height: lines.length * size * lh };
  }
  throw new Error(`"${o.text.slice(0, 40)}" does not fit ${Math.round(o.w)}x${Math.round(o.h)} at ${o.min}px`);
}

/** Fits the text to the box and draws it. */
export function Fit({ color, accent, align = "left", mark, ...o }: FitOptions & { color: string; accent?: string; align?: "left" | "center" | "right"; mark?: string }) {
  const s = fitText(o);
  const lh = o.lh ?? 1.04;
  const style = (f: Face) => ({ fontFamily: f.family, fontWeight: f.weight, fontStyle: f.italic ? ("italic" as const) : ("normal" as const), fontSize: s.size * (f.scale ?? 1), letterSpacing: (f.track ?? 0) * s.size });
  return (
    <div style={{ display: "flex", flexDirection: "column", width: o.w, alignItems: align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start" }}>
      {s.lines.map((l, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", height: s.size * lh, whiteSpace: "nowrap" }}>
          {l.map((w, k) => (
            <span key={k} style={{ ...style(w.on ? o.accentFace ?? o.face : o.face), lineHeight: 1, color: w.on ? accent ?? color : color, marginRight: k < l.length - 1 ? s.size * 0.24 - (w.on && mark ? s.size * 0.08 : 0) : 0, ...(w.on && mark ? { backgroundColor: mark, padding: `${s.size * 0.02}px ${s.size * 0.08}px`, borderRadius: s.size * 0.1 } : {}) }}>
              {w.t}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}
