import "server-only";
import type { ReactNode } from "react";
import type { Theme } from "../engine/theme";
import { contrast, ICONS } from "../image/color";
import { F, Fit, type Face } from "./type";

// What every layout is built from.

export const W = 1080, H = 1350;
export type Card = {
  kicker: string; headline: string; highlight: string; sub: string; question: string;
  points: { icon: string; label: string; note: string }[];
  stat: { value: string; label: string };
  before: { title: string; points: string[] };
  after: { title: string; points: string[] };
};
export type Ctx = { c: Card; name: string; site: string; tagline: string; logoDark: string | null; logoLight: string | null; dark: Theme; light: Theme; bold: Theme; pic: string; seed: number };

export const abs = (x: number, y: number, w: number, h: number) => ({ position: "absolute" as const, display: "flex" as const, left: x, top: y, width: w, height: h });
export const col = { display: "flex" as const, flexDirection: "column" as const };
export const on = (bg: string, a: string, b: string) => (contrast(a, bg) >= contrast(b, bg) ? a : b);
export const Icon = ({ name, size, color, w = 1.8 }: { name: string; size: number; color: string; w?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24"><path d={ICONS[name] ?? ICONS.check} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" /></svg>
);
export const Cross = ({ size, color }: { size: number; color: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" /></svg>
);
export const Pic = ({ src, w, h, r = 0 }: { src: string; w: number; h: number; r?: number }) => <img src={src} width={w} height={h} alt="" style={{ width: w, height: h, objectFit: "cover", borderRadius: r }} />;
/** The logo for the ground it sits on, or the company name set in type. On a block of brand colour (`chip`) a logo made
 * for light grounds gets a white plate, so a red logo never disappears on red. */
export function Brand({ x, dark, color, h = 58, w = 420, align = "left", chip = false }: { x: Ctx; dark: boolean; color: string; h?: number; w?: number; align?: "left" | "center" | "right"; chip?: boolean }) {
  const plate = chip && !!x.logoLight;
  const src = plate ? x.logoLight : dark ? x.logoDark : x.logoLight;
  return (
    <div style={{ display: "flex", width: w, height: h, alignItems: "center", justifyContent: align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start" }}>
      {src && plate ? (
        <div style={{ display: "flex", height: h + 14, padding: "10px 18px", borderRadius: 16, backgroundColor: "#ffffff" }}><img src={src} height={h - 6} alt="" style={{ height: h - 6, objectFit: "contain" }} /></div>
      ) : src ? (
        <img src={src} height={h} alt="" style={{ height: h, objectFit: "contain" }} />
      ) : (
        <Fit text={x.name} face={F.round} w={w} h={h} max={38} min={16} color={color} align={align} />
      )}
    </div>
  );
}
export const Small = ({ t, color, w, size = 28, face = F.textBold, align }: { t: string; color: string; w: number; size?: number; face?: Face; align?: "left" | "center" | "right" }) => <Fit text={t} face={face} w={w} h={size * 1.4} max={size} min={13} lh={1.3} color={color} align={align} />;


export type Draw = (x: Ctx) => ReactNode | Promise<ReactNode>;
