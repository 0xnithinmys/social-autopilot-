import "server-only";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import type { Brand } from "../brand";
import { type Theme, theme } from "../engine/theme";
import { ICONS, mix } from "../image/color";
import { fonts, logoDataUri } from "../image/render";
import { orb, tiles } from "./art";
import type { LayoutId } from "./catalog";
import { siteOf } from ".";
import { abs as box, H, Icon, on, W } from "./parts";
import { F, type Face, Fit, loadType } from "./type";

/** The pages after the cover, for documents and multi-image posts. Drawn in code, so extra pages cost nothing. */
export type Slide = { title: string; text: string; /** What the drawing on the page shows. Posts made before December 2026 have none */ icon?: string; /** One of the customer's own photos (its id) */ photo?: string };
/** How large a photo is on a page. */
export const PHOTO = { withWords: [936, 640], alone: [936, 1080] } as const;

type Mood = "dark" | "light" | "bold";
/** Inside pages take their mood and typeface from the cover, so a set reads as one piece. */
const FAMILY: Record<LayoutId, { mood: Mood; title: Face }> = {
  orb: { mood: "dark", title: F.sans }, glass: { mood: "dark", title: F.tech }, phone: { mood: "dark", title: F.sans }, poster: { mood: "dark", title: F.tall }, steps: { mood: "dark", title: F.bold },
  bento: { mood: "light", title: F.bold }, chat: { mood: "light", title: F.round }, magazine: { mood: "light", title: F.serif }, arch: { mood: "light", title: F.serif }, versus: { mood: "light", title: F.grotesk }, mosaic: { mood: "light", title: F.bold }, notes: { mood: "light", title: F.round }, spotlight: { mood: "light", title: F.grotesk },
  split: { mood: "bold", title: F.grotesk }, bill: { mood: "bold", title: F.tech }, giant: { mood: "bold", title: F.tall }, statement: { mood: "bold", title: F.grotesk }, postcard: { mood: "bold", title: F.bold },
};
/** The grounds take turns, so every swipe shows something new while the set keeps to two colours. */
const TURNS: Record<Mood, [Mood, Mood]> = { light: ["light", "bold"], bold: ["light", "bold"], dark: ["dark", "bold"] };

/** Which of the five page compositions a page takes. The order changes from post to post, and no page repeats another until all were used. */
export const composition = (seed: number, i: number, fromFirst = false) => ((fromFirst ? 0 : seed % 5) + i * (1 + (Math.floor(seed / 5) % 4))) % 5;

export async function drawSlides(cover: LayoutId, brand: Brand, slides: Slide[], closing: Slide, photos: string[] = []): Promise<Buffer[]> {
  await loadType();
  const { mood, title: face } = FAMILY[cover];
  const themes = TURNS[mood].map((m) => theme(brand, m));
  const [onDark, onLight] = await Promise.all([brand.logoOnDark, brand.logoOnLight].map((l) => (l ? logoDataUri(l) : null)));
  const total = slides.length + 2;
  const upper = face === F.tall;
  const site = siteOf(brand);
  const seed = [...slides.map((s) => s.title).join("")].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 9973, 7);

  const logo = (t: Theme, onBlock = false) => {
    const plate = (onBlock || t.bg === t.main.bg) && !!onLight;
    const src = plate ? onLight : t.dark ? onDark : onLight;
    if (!src) return <Fit text={brand.companyName} face={F.round} w={620} h={58} max={36} min={14} color={t.text} />;
    return <div style={{ display: "flex", padding: plate ? "9px 16px" : 0, borderRadius: 14, backgroundColor: plate ? "#ffffff" : "transparent" }}><img src={src} height={plate ? 46 : 58} alt="" style={{ height: plate ? 46 : 58, objectFit: "contain" }} /></div>;
  };
  const frame = (n: number, t: Theme, body: React.ReactNode) => (
    <div style={{ ...box(0, 0, W, H), backgroundColor: t.bg, overflow: "hidden" }}>
      {body}
      <div style={{ ...box(72, 1256, 740, 8), backgroundColor: mix(t.text, t.bg, 0.2), borderRadius: 8 }}>
        <div style={{ display: "flex", width: (740 * n) / total, height: 8, borderRadius: 8, backgroundColor: t.text }} />
      </div>
      <div style={{ ...box(828, 1236, 180, 48), justifyContent: "flex-end", alignItems: "center" }}>
        <Fit text={`${n}/${total}`} face={F.round} w={110} h={44} max={32} min={22} color={t.text} align="right" />
        {n < total ? <div style={{ display: "flex", marginLeft: 16 }}><Icon name="arrow" size={42} color={t.text} w={2.4} /></div> : null}
      </div>
    </div>
  );
  const head = (t: Theme, onBlock = false) => <div key="logo" style={{ ...box(72, 60, 640, 62), alignItems: "center" }}>{logo(t, onBlock)}</div>;

  const page = async (s: Slide, i: number) => {
    const t = themes[i % 2];
    const [p, p2] = t.pops;
    const known = s.icon && s.icon in ICONS ? s.icon : null;
    if (photos[i]) {
      const [w, h] = s.title ? PHOTO.withWords : PHOTO.alone;
      return frame(i + 2, t, [
        head(t),
        <div key="i" style={{ ...box(72, 152, w, h), borderRadius: 36, overflow: "hidden" }}><img src={photos[i]} width={w} height={h} alt="" style={{ objectFit: "cover" }} /></div>,
        ...(s.title
          ? [
              <div key="n" style={{ ...box(860, 716, 116, 116), borderRadius: 116, backgroundColor: p.bg, alignItems: "center", justifyContent: "center" }}><Fit text={String(i + 1)} face={F.bold} w={116} h={84} max={64} min={36} color={p.text} align="center" /></div>,
              <div key="t" style={box(72, 834, 936, 180)}><Fit text={s.title} face={face} upper={upper} w={936} h={180} max={86} min={40} lh={1.08} color={t.text} /></div>,
              <div key="p" style={box(72, 1030, 936, 190)}><Fit text={s.text} face={F.text} w={936} h={190} max={42} min={26} lh={1.34} color={t.text} /></div>,
            ]
          : []),
      ]);
    }
    /** The drawing of the page: its icon, or its number when the post has no icons. */
    const mark = (size: number, color: string) => (known ? <Icon name={known} size={size} color={color} w={1.5} /> : <Fit text={String(i + 1)} face={F.tall} w={size} h={size * 1.2} max={size} min={size * 0.5} lh={1.1} color={color} align="center" />);
    const words = (y: number, titleH: number, w = 936, max = 116) => [
      <div key="t" style={{ ...box(72, y, w, titleH), alignItems: "flex-end" }}><Fit text={s.title} face={face} upper={upper} w={w} h={titleH} max={max} min={46} lh={1.06} color={t.text} /></div>,
      <div key="p" style={box(72, y + titleH + 28, w, 236)}><Fit text={s.text} face={F.text} w={w} h={236} max={47} min={29} lh={1.34} color={t.text} /></div>,
    ];
    const kind = composition(seed, i, cover === "orb");
    if (kind === 0 && cover === "orb")
      // The dotted ball of the cover comes back behind the drawing.
      return frame(i + 2, t, [
        <img key="w" src={await orb(900, t.accent2, t.accent, seed + i)} width={900} height={900} alt="" style={{ position: "absolute", left: 90, top: -190 }} />,
        <div key="d" style={{ ...box(390, 110, 300, 300), borderRadius: 300, backgroundColor: p.bg, alignItems: "center", justifyContent: "center" }}>{mark(170, p.text)}</div>,
        <div key="g" style={{ ...box(0, 440, W, 280), backgroundImage: `linear-gradient(180deg, ${t.bg}00, ${t.bg})` }} />,
        ...words(690, 250),
      ]);
    if (kind === 0) {
      // A wall of shapes above, with the drawing in its centre.
      const wall = tiles(5, 3, 216, [...new Set([p.bg, p2.bg, t.dark ? "#ffffff" : t.ink, mix(t.text, t.bg, 0.12)])], seed + i, [1, 2, 3, 6, 7, 8, 11, 12, 13]);
      return frame(i + 2, t, [
        <img key="w" src={await wall.src} width={W} height={648} alt="" style={{ position: "absolute", left: 0, top: 0 }} />,
        <div key="d" style={{ ...box(216, 0, 648, 648), backgroundColor: p.bg, alignItems: "center", justifyContent: "center" }}>{mark(330, p.text)}</div>,
        ...words(690, 250),
      ]);
    }
    if (kind === 1)
      // A disc that runs off the page, with the number beside it.
      return frame(i + 2, t, [
        <div key="c" style={{ ...box(470, -170, 820, 820), borderRadius: 820, backgroundColor: p.bg }} />,
        <div key="c2" style={{ ...box(392, 430, 170, 170), borderRadius: 170, backgroundColor: p2.bg }} />,
        head(t),
        <div key="d" style={{ ...box(596, 130, 420, 420), alignItems: "center", justifyContent: "center" }}>{mark(290, p.text)}</div>,
        known ? <div key="n" style={box(66, 200, 380, 430)}><Fit text={String(i + 1)} face={F.tall} w={380} h={430} max={370} min={200} lh={1.14} color={t.text} /></div> : null,
        ...words(680, 260),
      ]);
    if (kind === 3)
      // A tall panel at the side, with the words beside it.
      return frame(i + 2, t, [
        <div key="c" style={{ ...box(0, 0, 372, 1200), backgroundColor: p.bg }} />,
        <div key="c2" style={{ ...box(0, 828, 372, 372), backgroundColor: p2.bg }} />,
        <div key="d" style={{ ...box(56, 250, 260, 300), alignItems: "center", justifyContent: "center" }}>{mark(240, p.text)}</div>,
        known ? <div key="n" style={{ ...box(0, 858, 372, 320), justifyContent: "center" }}><Fit text={String(i + 1)} face={F.tall} w={372} h={320} max={270} min={150} lh={1.14} color={p2.text} align="center" /></div> : null,
        <div key="t" style={{ ...box(432, 150, 576, 500), alignItems: "flex-end" }}><Fit text={s.title} face={face} upper={upper} w={576} h={500} max={112} min={44} lh={1.06} color={t.text} /></div>,
        <div key="p" style={box(432, 690, 576, 480)}><Fit text={s.text} face={F.text} w={576} h={480} max={50} min={28} lh={1.38} color={t.text} /></div>,
      ]);
    if (kind === 4) {
      // A block of colour with a very large number, and the drawing on its edge.
      const top = { ...t, bg: p.bg, text: p.text, dark: p.text === "#ffffff" };
      return frame(i + 2, t, [
        <div key="c" style={{ ...box(0, 0, W, 610), backgroundColor: p.bg }} />,
        head(top, true),
        <div key="n" style={box(62, 150, 560, 450)}><Fit text={String(i + 1)} face={F.tall} w={560} h={450} max={390} min={200} lh={1.14} color={p.text} /></div>,
        known ? <div key="d" style={{ ...box(708, 380, 300, 300), borderRadius: 300, backgroundColor: p2.bg, alignItems: "center", justifyContent: "center" }}>{mark(160, p2.text)}</div> : null,
        ...words(716, 234),
      ]);
    }
    // One large card, tilted paper behind it.
    const card = t.dark ? { bg: "#ffffff", text: t.ink } : { bg: t.ink, text: "#ffffff" };
    const plate = on(card.bg, p.bg, p2.bg) === p.bg ? p : p2;
    return frame(i + 2, t, [
      head(t),
      <div key="b" style={{ ...box(84, 196, 912, 980), borderRadius: 56, backgroundColor: p.bg, transform: "rotate(-3.5deg)" }} />,
      <div key="c" style={{ ...box(72, 186, 936, 1000), borderRadius: 56, backgroundColor: card.bg }} />,
      <div key="d" style={{ ...box(132, 246, 250, 250), borderRadius: 64, backgroundColor: plate.bg, alignItems: "center", justifyContent: "center" }}>{mark(150, plate.text)}</div>,
      known ? <div key="n" style={{ ...box(700, 246, 248, 250), justifyContent: "flex-end" }}><Fit text={String(i + 1)} face={F.tall} w={248} h={270} max={220} min={120} lh={1.14} color={mix(card.text, card.bg, 0.28)} align="right" /></div> : null,
      <div key="t" style={{ ...box(132, 540, 816, 290), alignItems: "flex-end" }}><Fit text={s.title} face={face} upper={upper} w={816} h={290} max={112} min={44} lh={1.06} color={card.text} /></div>,
      <div key="p" style={box(132, 862, 816, 270)}><Fit text={s.text} face={F.text} w={816} h={270} max={46} min={28} lh={1.36} color={card.text} /></div>,
    ]);
  };

  const last = async () => {
    const ball = cover === "orb";
    const t = theme(brand, ball ? "dark" : "bold");
    const wall = ball ? null : tiles(5, 2, 216, [...new Set([t.pops[0].bg, t.pops[1].bg, t.ink, mix(t.text, t.bg, 0.14)])], seed + 50);
    const button = t.pops[0];
    return frame(total, t, [
      wall ? <img key="w" src={await wall.src} width={W} height={432} alt="" style={{ position: "absolute", left: 0, top: 0 }} /> : <img key="w" src={await orb(900, t.accent2, t.accent, seed + 50)} width={900} height={900} alt="" style={{ position: "absolute", left: 400, top: -330 }} />,
      wall ? null : <div key="g" style={{ ...box(0, 260, W, 320), backgroundImage: `linear-gradient(180deg, ${t.bg}00, ${t.bg})` }} />,
      <div key="t" style={{ ...box(72, 480, 936, 330), alignItems: "flex-end" }}><Fit text={closing.title} face={face} upper={upper} w={936} h={330} max={136} min={52} lh={1.06} color={t.text} /></div>,
      <div key="p" style={box(72, 838, 900, 150)}><Fit text={closing.text} face={F.text} w={900} h={150} max={44} min={27} lh={1.36} color={t.text} /></div>,
      <div key="b" style={{ ...box(72, 1032, 936, 116), alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", height: 112, borderRadius: 112, padding: "0 48px", backgroundColor: button.bg, alignItems: "center" }}><Fit text={site} face={F.round} w={Math.min(500, 40 + site.length * 24)} h={56} max={40} min={13} color={button.text} align="center" /></div>
        <div style={{ display: "flex", width: 300, height: 70, justifyContent: "flex-end", alignItems: "center", overflow: "hidden" }}>{onLight || onDark ? logo(t) : <Fit text={brand.companyName} face={F.round} w={300} h={66} max={34} min={12} color={t.text} align="right" />}</div>
      </div>,
    ]);
  };

  const f = (await fonts()) as never;
  const out: Buffer[] = [];
  // One at a time: drawing is heavy and several customers may be served at once.
  for (let i = 0; i <= slides.length; i++) {
    const node = i < slides.length ? await page(slides[i], i) : await last();
    const res = new ImageResponse(<div style={{ display: "flex", position: "relative", width: W, height: H }}>{node}</div>, { width: W, height: H, fonts: f });
    out.push(await sharp(Buffer.from(await res.arrayBuffer())).flatten({ background: "#ffffff" }).jpeg({ quality: 90, mozjpeg: true }).toBuffer());
  }
  return out;
}
