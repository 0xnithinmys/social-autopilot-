import "server-only";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import type { Brand } from "../brand";
import { theme } from "../engine/theme";
import { fonts, logoDataUri } from "../image/render";
import type { LayoutId } from "./catalog";
import { siteOf } from ".";
import { H, W } from "./layouts";
import { F, type Face, Fit, loadType } from "./type";

/** The pages after the cover, for documents and multi-image posts. Drawn in code, so extra pages cost nothing. */
export type Slide = { title: string; text: string; /** One of the customer's own photos (its id) */ photo?: string };
/** How large a photo is on a page. */
export const PHOTO = { withWords: [936, 640], alone: [936, 1080] } as const;

/** Inside pages take their mood and typeface from the cover, so a set reads as one piece. */
const FAMILY: Record<LayoutId, { mood: "dark" | "light" | "bold"; title: Face; style: 0 | 1 | 2 }> = {
  orb: { mood: "dark", title: F.sans, style: 1 }, glass: { mood: "dark", title: F.tech, style: 1 }, phone: { mood: "dark", title: F.sans, style: 0 }, poster: { mood: "dark", title: F.tall, style: 2 },
  bento: { mood: "light", title: F.bold, style: 0 }, chat: { mood: "light", title: F.round, style: 0 }, magazine: { mood: "light", title: F.serif, style: 1 }, arch: { mood: "light", title: F.serif, style: 1 }, versus: { mood: "light", title: F.grotesk, style: 0 },
  split: { mood: "bold", title: F.grotesk, style: 2 }, bill: { mood: "bold", title: F.tech, style: 0 }, giant: { mood: "bold", title: F.tall, style: 2 },
};
const box = (x: number, y: number, w: number, h: number) => ({ position: "absolute" as const, display: "flex" as const, left: x, top: y, width: w, height: h });

export async function drawSlides(cover: LayoutId, brand: Brand, slides: Slide[], closing: Slide, photos: string[] = []): Promise<Buffer[]> {
  await loadType();
  const fam = FAMILY[cover];
  const t = theme(brand, fam.mood);
  const logo = await logoDataUri(t.dark ? brand.logoOnDark : brand.logoOnLight);
  const total = slides.length + 2;
  const upper = fam.title === F.tall;
  const site = siteOf(brand);

  const frame = (n: number, body: React.ReactNode, bg = t.bg, ink = t.text) => (
    <div style={{ ...box(0, 0, W, H), backgroundColor: bg }}>
      <div style={{ ...box(72, 64, 620, 58), alignItems: "center" }}>
        {logo ? <img src={logo} height={58} alt="" style={{ height: 58, objectFit: "contain" }} /> : <Fit text={brand.companyName} face={F.round} w={620} h={58} max={34} min={14} color={ink} />}
      </div>
      <div style={{ ...box(808, 72, 200, 44), justifyContent: "flex-end" }}><Fit text={`${n} / ${total}`} face={F.monoBold} w={200} h={44} max={28} min={20} color={ink} align="right" /></div>
      {body}
      <div style={{ ...box(72, 1258, 936, 6), backgroundColor: t.dark ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.12)", borderRadius: 6 }}>
        <div style={{ display: "flex", width: (936 * n) / total, height: 6, borderRadius: 6, backgroundColor: t.accent }} />
      </div>
    </div>
  );

  const page = (s: Slide, i: number) => {
    if (photos[i]) {
      const [w, h] = s.title ? PHOTO.withWords : PHOTO.alone;
      return frame(i + 2, [
        <div key="i" style={{ ...box(72, 152, w, h), borderRadius: fam.style === 2 ? 0 : 28, overflow: "hidden" }}><img src={photos[i]} width={w} height={h} alt="" style={{ objectFit: "cover" }} /></div>,
        ...(s.title
          ? [
              <div key="t" style={box(72, 830, 936, 180)}><Fit text={s.title} face={fam.title} upper={upper} w={936} h={180} max={84} min={40} lh={1.08} color={t.text} /></div>,
              <div key="p" style={box(72, 1030, 936, 196)}><Fit text={s.text} face={F.text} w={936} h={196} max={40} min={26} lh={1.36} color={t.text} /></div>,
            ]
          : []),
      ]);
    }
    const num = String(i + 1).padStart(2, "0");
    if (fam.style === 0)
      // A number, the point, and the detail on its own panel.
      return frame(i + 2, [
        <div key="n" style={{ ...box(72, 208, 132, 132), borderRadius: 40, backgroundColor: t.accent, alignItems: "center", justifyContent: "center" }}><Fit text={String(i + 1)} face={F.bold} w={132} h={100} max={78} min={40} color={t.bg} align="center" /></div>,
        <div key="t" style={box(72, 396, 936, 400)}><Fit text={s.title} face={fam.title} upper={upper} w={936} h={400} max={118} min={54} lh={1.08} color={t.text} /></div>,
        <div key="p" style={{ ...box(72, 836, 936, 350), borderRadius: 40, padding: "48px 52px", backgroundColor: t.dark ? "rgba(255,255,255,0.09)" : t.panel, alignItems: "center" }}><Fit text={s.text} face={F.text} w={832} h={254} max={46} min={30} lh={1.36} color={t.text} /></div>,
      ]);
    if (fam.style === 1)
      // Quiet and airy: a thin rule between the point and the detail.
      return frame(i + 2, [
        <div key="n" style={box(72, 230, 400, 60)}><Fit text={num} face={F.mono} w={400} h={60} max={40} min={30} color={t.accent} /></div>,
        <div key="t" style={box(72, 316, 936, 460)}><Fit text={s.title} face={fam.title} w={936} h={460} max={136} min={58} lh={1.05} color={t.text} /></div>,
        <div key="l" style={{ ...box(72, 836, 120, 6), backgroundColor: t.accent }} />,
        <div key="p" style={box(72, 884, 820, 310)}><Fit text={s.text} face={F.text} w={820} h={310} max={46} min={30} lh={1.4} color={t.dark ? "#ffffff" : t.text} /></div>,
      ]);
    // Loud: a giant number behind a short, big statement.
    return frame(i + 2, [
      <div key="n" style={{ ...box(560, 150, 448, 480), justifyContent: "flex-end", opacity: 0.16 }}><Fit text={String(i + 1)} face={F.tall} w={448} h={480} max={460} min={200} color={t.text} align="right" lh={1.02} /></div>,
      <div key="t" style={{ ...box(72, 330, 936, 520), alignItems: "flex-end" }}><Fit text={s.title} face={fam.title} upper={upper} w={936} h={520} max={166} min={62} lh={1.12} color={t.text} /></div>,
      <div key="p" style={box(72, 900, 880, 300)}><Fit text={s.text} face={F.textBold} w={880} h={300} max={46} min={30} lh={1.36} color={t.text} /></div>,
    ]);
  };

  const end = frame(total, [
    <div key="t" style={{ ...box(72, 330, 936, 420), alignItems: "flex-end" }}><Fit text={closing.title} face={fam.title} upper={upper} w={936} h={420} max={132} min={56} lh={1.1} color={t.text} /></div>,
    <div key="p" style={box(72, 800, 880, 190)}><Fit text={closing.text} face={F.text} w={880} h={190} max={44} min={28} lh={1.38} color={t.text} /></div>,
    <div key="b" style={{ ...box(72, 1060, 760, 104), alignItems: "center" }}>
      <div style={{ display: "flex", height: 104, borderRadius: 104, padding: "0 48px", backgroundColor: t.accent, alignItems: "center" }}><Fit text={site} face={F.round} w={Math.min(620, 40 + site.length * 24)} h={56} max={38} min={13} color={t.bg} align="center" /></div>
    </div>,
  ]);

  const f = (await fonts()) as never;
  const out: Buffer[] = [];
  // One at a time: drawing is heavy and several customers may be served at once.
  for (const node of [...slides.map(page), end]) {
    const res = new ImageResponse(<div style={{ display: "flex", position: "relative", width: W, height: H }}>{node}</div>, { width: W, height: H, fonts: f });
    out.push(await sharp(Buffer.from(await res.arrayBuffer())).flatten({ background: "#ffffff" }).jpeg({ quality: 90, mozjpeg: true }).toBuffer());
  }
  return out;
}
