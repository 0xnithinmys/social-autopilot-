import "server-only";
import type { ReactNode } from "react";
import { contrast, ICONS, mix } from "../image/color";
import { aurora, barcode, bars, orb, zigzag } from "./art";
import { F, Fit, fitText, type Face } from "./type";
import type { LayoutId } from "./catalog";

export const W = 1080, H = 1350;
export type Card = {
  kicker: string; headline: string; highlight: string; sub: string; question: string;
  points: { icon: string; label: string; note: string }[];
  stat: { value: string; label: string };
  before: { title: string; points: string[] };
  after: { title: string; points: string[] };
};
export type Theme = { dark: boolean; bg: string; text: string; muted: string; accent: string; accent2: string; panel: string };
export type Ctx = { c: Card; name: string; site: string; tagline: string; logoDark: string | null; logoLight: string | null; dark: Theme; light: Theme; bold: Theme; pic: string; seed: number };

// ---------- small parts ----------
const abs = (x: number, y: number, w: number, h: number) => ({ position: "absolute" as const, display: "flex" as const, left: x, top: y, width: w, height: h });
const col = { display: "flex" as const, flexDirection: "column" as const };
const on = (bg: string, a: string, b: string) => (contrast(a, bg) >= contrast(b, bg) ? a : b);
const Icon = ({ name, size, color, w = 1.8 }: { name: string; size: number; color: string; w?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24"><path d={ICONS[name] ?? ICONS.check} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const Cross = ({ size, color }: { size: number; color: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" /></svg>
);
const Pic = ({ src, w, h, r = 0 }: { src: string; w: number; h: number; r?: number }) => <img src={src} width={w} height={h} alt="" style={{ width: w, height: h, objectFit: "cover", borderRadius: r }} />;
/** The logo for the ground it sits on, or the company name set in type. */
function Brand({ x, dark, color, h = 58, w = 420, align = "left" }: { x: Ctx; dark: boolean; color: string; h?: number; w?: number; align?: "left" | "center" | "right" }) {
  const src = dark ? x.logoDark : x.logoLight;
  return (
    <div style={{ display: "flex", width: w, height: h, alignItems: "center", justifyContent: align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start" }}>
      {src ? <img src={src} height={h} alt="" style={{ height: h, objectFit: "contain" }} /> : <Fit text={x.name} face={F.round} w={w} h={h} max={36} min={16} color={color} align={align} />}
    </div>
  );
}
const Small = ({ t, color, w, size = 25, face = F.textBold, align }: { t: string; color: string; w: number; size?: number; face?: Face; align?: "left" | "center" | "right" }) => <Fit text={t} face={face} w={w} h={size * 1.4} max={size} min={13} lh={1.3} color={color} align={align} />;

// ---------- the layouts ----------
type Draw = (x: Ctx) => ReactNode | Promise<ReactNode>;

/** 1. A dotted sphere on near-black, quiet thin type. */
const Orb: Draw = async (x) => {
  const { c, dark: t } = x;
  const bg = mix(t.bg, "#050506", 0.35);
  const art = await orb(900, t.accent2, t.accent, x.seed);
  return (
    <div style={{ ...abs(0, 0, W, H), backgroundColor: bg }}>
      <img src={art} width={900} height={900} alt="" style={{ position: "absolute", left: x.seed % 2 ? 90 : 330, top: -110 }} />
      <div style={{ ...abs(0, 420, W, 480), backgroundImage: `linear-gradient(180deg, ${bg}00, ${bg})` }} />
      <div style={abs(72, 68, 500, 58)}><Brand x={x} dark color="#fff" /></div>
      <div style={{ ...abs(72, 700, 936, 360), alignItems: "flex-end" }}><Fit text={c.headline} highlight={c.highlight} face={F.sans} w={936} h={360} max={124} min={64} lh={1.02} color="#fff" accent={t.accent} /></div>
      <div style={{ ...abs(72, 1100, 936, 2), backgroundColor: "rgba(255,255,255,0.16)" }} />
      {c.points.map((p, i) => (
        <div key={i} style={{ ...abs(72 + i * 318, 1128, 300, 110), ...col }}>
          <Small t={`0${i + 1}`} color={t.accent} w={300} size={20} face={F.mono} />
          <div style={{ display: "flex", marginTop: 8 }}><Fit text={p.label} face={F.textBold} w={292} h={70} max={27} min={18} lh={1.25} color="rgba(255,255,255,0.86)" /></div>
        </div>
      ))}
      <div style={abs(72, 1268, 600, 34)}><Small t={x.site} color="rgba(255,255,255,0.5)" w={600} size={22} face={F.text} /></div>
    </div>
  );
};

/** 2. A board of tiles: one idea per tile, like a product page. */
const Bento: Draw = (x) => {
  const { c, light: l, bold: b, dark: d } = x;
  const tile = (X: number, Y: number, w: number, h: number, bg: string, kids: ReactNode, pad = 36) => <div style={{ ...abs(X, Y, w, h), ...col, borderRadius: 40, backgroundColor: bg, padding: pad, overflow: "hidden", justifyContent: "space-between" }}>{kids}</div>;
  const small = (i: number, X: number, Y: number, w: number, h: number, bg: string, fg: string, ic: string) =>
    tile(X, Y, w, h, bg, [
      <div key="i" style={{ display: "flex", width: 64, height: 64, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: ic, flexShrink: 0 }}><Icon name={c.points[i].icon} size={34} color={on(ic, "#ffffff", d.bg)} /></div>,
      <Fit key="t" text={c.points[i].label} face={F.round} w={w - 72} h={h - 150} max={38} min={22} lh={1.12} color={fg} />,
    ]);
  const ground = mix(l.bg, "#e9e9ec", 0.35);
  return (
    <div style={{ ...abs(0, 0, W, H), backgroundColor: ground }}>
      {tile(36, 36, 1008, 470, d.bg, [
        <div key="h" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: 920 }}><Brand x={x} dark color="#fff" h={52} /><Small t={c.kicker} color={d.accent} w={420} size={23} align="right" /></div>,
        <Fit key="t" text={c.headline} highlight={c.highlight} face={F.bold} w={920} h={310} max={120} min={60} lh={1.0} color="#fff" accent={d.accent} />,
      ], 44)}
      <div style={{ ...abs(36, 526, 494, 500), borderRadius: 40, overflow: "hidden" }}><Pic src={x.pic} w={494} h={500} r={40} /></div>
      {small(0, 550, 526, 494, 240, "#ffffff", d.bg, l.accent)}
      {small(1, 550, 786, 494, 240, b.bg, b.text, on(b.bg, "#ffffff", d.bg) === "#ffffff" ? "#ffffff" : d.bg)}
      {small(2, 36, 1046, 330, 268, "#ffffff", d.bg, l.accent)}
      {tile(386, 1046, 658, 268, mix(l.accent, l.bg, 0.16), [
        <Fit key="s" text={c.sub} face={F.textBold} w={586} h={130} max={36} min={22} lh={1.25} color={d.bg} />,
        <Small key="w" t={x.site} color={l.accent} w={586} size={26} />,
      ])}
    </div>
  );
};

/** 3. A chat: the customer's question, answered. */
const Chat: Draw = async (x) => {
  const { c, light: l, bold: b, dark: d } = x;
  const art = await aurora(W, H, l.bg, [mix(b.bg, l.bg, 0.55), mix(d.accent2, l.bg, 0.5), mix(b.bg, l.bg, 0.4)], x.seed);
  const q = fitText({ text: c.question, face: F.textBold, w: 632, h: 130, max: 38, min: 24, lh: 1.25 });
  return (
    <div style={abs(0, 0, W, H)}>
      <img src={art} width={W} height={H} alt="" style={{ position: "absolute", left: 0, top: 0 }} />
      <div style={{ ...abs(0, 60, W, 60), justifyContent: "center" }}><Brand x={x} dark={false} color={d.bg} align="center" /></div>
      <div style={{ ...abs(80, 160, 920, 330), justifyContent: "center", alignItems: "center" }}><Fit text={c.headline} highlight={c.highlight} face={F.round} w={920} h={310} max={104} min={56} lh={1.04} color={d.bg} accent={l.accent} align="center" /></div>
      <div style={{ ...abs(300, 530, 708, q.height + 60), justifyContent: "flex-end" }}>
        <div style={{ display: "flex", padding: "30px 38px", borderRadius: 44, borderBottomRightRadius: 12, backgroundColor: d.bg }}><Fit text={c.question} face={F.textBold} w={632} h={130} max={38} min={24} lh={1.25} color="#ffffff" /></div>
      </div>
      <div style={{ ...abs(72, 560 + q.height + 60, 800, 1160 - (560 + q.height + 60) + 60), ...col, padding: 40, borderRadius: 44, borderTopLeftRadius: 12, backgroundColor: "#ffffff", boxShadow: "0 30px 70px rgba(15,23,42,0.14)", justifyContent: "space-between" }}>
        <Fit text={c.sub} face={F.text} w={720} h={96} max={32} min={22} lh={1.35} color={mix(d.bg, "#ffffff", 0.75)} />
        {c.points.map((p, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center" }}>
            <div style={{ display: "flex", width: 60, height: 60, borderRadius: 60, marginRight: 24, alignItems: "center", justifyContent: "center", backgroundColor: mix(l.accent, "#ffffff", 0.14) }}><Icon name={p.icon} size={32} color={l.accent} w={2} /></div>
            <Fit text={p.label} face={F.round} w={620} h={52} max={37} min={24} color={d.bg} />
          </div>
        ))}
      </div>
      <div style={{ ...abs(0, 1268, W, 36), justifyContent: "center" }}><Small t={x.site} color={d.bg} w={700} size={26} align="center" /></div>
    </div>
  );
};

/** 4. A film poster: the picture is everything, one huge line of tall type. */
const Poster: Draw = (x) => {
  const { c, dark: t } = x;
  return (
    <div style={{ ...abs(0, 0, W, H), backgroundColor: t.bg }}>
      <Pic src={x.pic} w={W} h={H} />
      <div style={{ ...abs(0, 0, W, H), backgroundImage: `linear-gradient(180deg, ${t.bg}b0 0%, ${t.bg}00 22%, ${t.bg}00 40%, ${t.bg}d9 72%, ${t.bg} 100%)` }} />
      <div style={abs(64, 60, 500, 58)}><Brand x={x} dark color="#fff" /></div>
      <div style={{ ...abs(64, 640, 952, 480), ...col, justifyContent: "flex-end" }}><Fit text={c.headline} highlight={c.highlight} face={F.tall} upper w={952} h={470} max={196} min={84} lh={1.12} color="#fff" accent={t.accent} /></div>
      <div style={{ ...abs(64, 1150, 952, 130), alignItems: "center", justifyContent: "space-between" }}>
        <Fit text={c.sub} face={F.textBold} w={540} h={124} max={32} min={20} lh={1.3} color="rgba(255,255,255,0.88)" />
        <div style={{ display: "flex", padding: "24px 30px", borderRadius: 80, backgroundColor: t.accent }}><Small t={x.site} color={on(t.accent, "#ffffff", t.bg)} w={320} size={25} face={F.round} align="center" /></div>
      </div>
    </div>
  );
};

/** 5. Half colour, half picture. */
const Split: Draw = (x) => {
  const { c, bold: b } = x;
  const flip = x.seed % 2 === 1;
  const L = flip ? 480 : 0, P = flip ? 0 : 600;
  return (
    <div style={{ ...abs(0, 0, W, H), backgroundColor: b.bg }}>
      <div style={abs(P, 0, 480, H)}><Pic src={x.pic} w={480} h={H} /></div>
      <div style={abs(L + 60, 64, 480, 58)}><Brand x={x} dark={b.dark} color={b.text} /></div>
      <div style={abs(L + 60, 210, 490, 520)}><Fit text={c.headline} highlight={c.highlight} face={F.grotesk} w={490} h={520} max={104} min={50} lh={1.0} color={b.text} accent={b.bg} mark={b.text} /></div>
      {c.points.map((p, i) => (
        <div key={i} style={{ ...abs(L + 60, 790 + i * 130, 480, 130), alignItems: "center", borderTop: `2px solid ${mix(b.text, b.bg, 0.3)}` }}>
          <div style={{ display: "flex", width: 90 }}><Small t={String(i + 1)} color={b.text} w={80} size={54} face={F.grotesk} /></div>
          <Fit text={p.label} face={F.textBold} w={385} h={92} max={34} min={22} lh={1.2} color={b.text} />
        </div>
      ))}
      <div style={abs(L + 60, 1254, 480, 36)}><Small t={x.site} color={b.text} w={480} size={25} /></div>
    </div>
  );
};

/** 6. A printed bill. */
const Bill: Draw = (x) => {
  const { c, bold: b } = x;
  const ink = "#1c1b19", paper = "#fdfcf7";
  const pw = 780, dash = { display: "flex" as const, width: pw - 112, height: 0, borderTop: `3px dashed ${ink}55` };
  return (
    <div style={{ ...abs(0, 0, W, H), backgroundColor: b.bg }}>
      <div style={{ ...abs(172, 130, pw - 44, 1120), backgroundColor: mix("#000000", b.bg, 0.5), boxShadow: `0 20px 70px 30px ${mix("#000000", b.bg, 0.5)}`, opacity: 0.55, transform: `rotate(${x.seed % 2 ? 2 : -2}deg)` }} />
      <div style={{ ...abs(150, 78, pw, 1194), ...col, transform: `rotate(${x.seed % 2 ? 2 : -2}deg)` }}>
        <img src={zigzag(pw, paper, true)} width={pw} height={20} alt="" />
        <div style={{ ...col, width: pw, height: 1154, backgroundColor: paper, padding: "38px 56px", justifyContent: "space-between", alignItems: "center" }}>
          <Brand x={x} dark={false} color={ink} align="center" w={560} />
          <Small t={x.tagline || c.kicker} color={`${ink}`} w={660} size={23} face={F.mono} align="center" />
          <div style={dash} />
          <Fit text={c.headline} highlight={c.highlight} face={F.tech} w={668} h={300} max={88} min={46} lh={1.05} color={ink} accent={ink} mark={mix(b.bg, "#ffffff", 0.45)} align="center" />
          <div style={dash} />
          <div style={{ ...col, width: 668 }}>
            {c.points.map((p, i) => (
              <div key={i} style={{ display: "flex", width: 668, height: 78, alignItems: "center", justifyContent: "space-between" }}>
                <Fit text={p.label} face={F.monoBold} w={450} h={66} max={29} min={18} lh={1.15} color={ink} />
                <Small t={p.note} color={ink} w={200} size={26} face={F.mono} align="right" />
              </div>
            ))}
          </div>
          <div style={dash} />
          <Fit text={c.sub} face={F.mono} w={668} h={96} max={26} min={17} lh={1.3} color={ink} align="center" />
          <img src={barcode(520, 84, ink, x.seed)} width={520} height={84} alt="" />
          <Small t={x.site} color={ink} w={600} size={24} face={F.monoBold} align="center" />
        </div>
        <img src={zigzag(pw, paper)} width={pw} height={20} alt="" />
      </div>
    </div>
  );
};

/** 7. One giant number or word, edge to edge. */
const Giant: Draw = (x) => {
  const { c, bold: b } = x;
  const big = c.stat.value.trim() || c.highlight;
  // Without a figure the headline's own words go big, so the line below only carries on from them.
  const rest = c.headline.toLowerCase().startsWith(big.toLowerCase()) ? c.headline.slice(big.length).trim() : "";
  const s = fitText({ text: big, face: F.tall, upper: true, w: 960, h: 620, max: 640, min: 110, lh: 1.16 });
  return (
    <div style={{ ...abs(0, 0, W, H), backgroundColor: b.bg }}>
      <div style={{ ...abs(60, 60, 960, 58), justifyContent: "space-between", alignItems: "center" }}><Brand x={x} dark={b.dark} color={b.text} /><Small t={c.kicker} color={b.text} w={420} size={25} align="right" /></div>
      <div style={{ ...abs(60, 160, 960, 640), ...col, justifyContent: "center" }}><Fit text={big} face={F.tall} upper w={960} h={620} max={s.size} min={s.size} lh={1.16} color={b.text} /></div>
      <div style={{ ...abs(60, 830, 960, 5), backgroundColor: b.text }} />
      <div style={abs(60, 866, 960, 250)}><Fit text={c.stat.value.trim() ? c.stat.label : rest || c.headline} face={F.bold} w={960} h={240} max={92} min={44} lh={1.04} color={b.text} /></div>
      <div style={{ ...abs(60, 1150, 960, 130), justifyContent: "space-between", alignItems: "flex-end" }}><Fit text={c.sub} face={F.textBold} w={600} h={124} max={31} min={20} lh={1.3} color={b.text} /><Small t={x.site} color={b.text} w={320} size={26} align="right" /></div>
    </div>
  );
};

/** 8. A magazine cover, all serif. */
const Magazine: Draw = (x) => {
  const { c, light: l, dark: d } = x;
  const paper = mix(l.bg, "#fffdf8", 0.4), ink = d.bg;
  return (
    <div style={{ ...abs(0, 0, W, H), backgroundColor: paper }}>
      <div style={{ ...abs(60, 50, 960, 60), justifyContent: "space-between", alignItems: "center" }}><Brand x={x} dark={false} color={ink} /><Small t={c.kicker} color={ink} w={420} size={27} face={F.serifItalic} align="right" /></div>
      <div style={{ ...abs(60, 128, 960, 2), backgroundColor: ink }} />
      <div style={{ ...abs(60, 160, 960, 330), alignItems: "center" }}><Fit text={c.headline} highlight={c.highlight} face={F.serif} accentFace={F.serifItalic} w={960} h={330} max={168} min={78} lh={0.96} color={ink} accent={l.accent} /></div>
      <div style={abs(60, 530, 620, 700)}><Pic src={x.pic} w={620} h={700} /></div>
      <div style={{ ...abs(716, 530, 304, 700), ...col, justifyContent: "space-between" }}>
        <Fit text={c.sub} face={F.serif} w={304} h={250} max={44} min={26} lh={1.12} color={ink} />
        <div style={col}>
          {c.points.map((p, i) => (
            <div key={i} style={{ ...col, width: 304, padding: "18px 0", borderTop: `2px solid ${ink}` }}><Small t={`No. ${i + 1}`} color={l.accent} w={300} size={24} face={F.serifItalic} /><Fit text={p.label} face={F.textBold} w={300} h={72} max={27} min={18} lh={1.25} color={ink} /></div>
          ))}
        </div>
      </div>
      <div style={{ ...abs(60, 1262, 960, 36), justifyContent: "space-between" }}><Small t={x.site} color={ink} w={460} size={24} /><Small t={x.tagline} color={mix(ink, paper, 0.65)} w={460} size={22} face={F.text} align="right" /></div>
    </div>
  );
};

/** 9. Old way above, better way below. */
const Versus: Draw = (x) => {
  const { c, bold: b, dark: d } = x;
  const grey = "#e7e6e3", gInk = "#6f6d69";
  const half = (y: number, title: string, pts: string[], good: boolean) => {
    const fg = good ? b.text : gInk;
    return (
      <div style={{ ...abs(0, y, W, 480), ...col, padding: good ? "76px 64px 0" : "0 64px 76px", justifyContent: good ? "flex-start" : "flex-end", backgroundColor: good ? b.bg : grey }}>
        <Fit text={title} face={F.grotesk} w={950} h={108} max={92} min={44} color={fg} />
        <div style={{ ...col, marginTop: 24 }}>
          {pts.map((p, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", height: 72 }}>
              <div style={{ display: "flex", width: 48, height: 48, borderRadius: 48, marginRight: 22, alignItems: "center", justifyContent: "center", backgroundColor: good ? b.text : "#d3d1cc" }}>{good ? <Icon name="check" size={30} color={b.bg} w={2.8} /> : <Cross size={26} color={gInk} />}</div>
              <Fit text={p} face={F.textBold} w={860} h={56} max={40} min={24} color={fg} />
            </div>
          ))}
        </div>
      </div>
    );
  };
  return (
    <div style={{ ...abs(0, 0, W, H), backgroundColor: d.bg }}>
      <div style={{ ...abs(0, 0, W, 330), backgroundColor: d.bg }} />
      <div style={{ ...abs(64, 50, 952, 54), justifyContent: "space-between", alignItems: "center" }}><Brand x={x} dark color="#fff" h={52} /><Small t={x.site} color="rgba(255,255,255,0.7)" w={440} size={24} align="right" /></div>
      <div style={{ ...abs(64, 130, 952, 220), alignItems: "center" }}><Fit text={c.headline} highlight={c.highlight} face={F.bold} w={952} h={216} max={98} min={48} lh={1.02} color="#fff" accent={d.accent} /></div>
      {half(390, c.before.title, c.before.points, false)}
      {half(870, c.after.title, c.after.points, true)}
      <div style={{ ...abs(870, 800, 140, 140), borderRadius: 140, alignItems: "center", justifyContent: "center", backgroundColor: d.bg, transform: "rotate(90deg)" }}><Icon name="arrow" size={66} color="#ffffff" w={2} /></div>
    </div>
  );
};

/** 10. Notifications arriving on a phone. */
const Phone: Draw = async (x) => {
  const { c, dark: d, bold: b } = x;
  const art = await aurora(W, H, d.bg, [mix(b.bg, d.bg, 0.8), mix(d.accent2, d.bg, 0.45), mix(d.accent, d.bg, 0.5)], x.seed);
  const wall = await aurora(640, 900, mix(d.bg, "#000000", 0.6), [mix(d.accent, d.bg, 0.55), mix(b.bg, d.bg, 0.7)], x.seed + 1);
  return (
    <div style={abs(0, 0, W, H)}>
      <img src={art} width={W} height={H} alt="" style={{ position: "absolute", left: 0, top: 0 }} />
      <div style={{ ...abs(0, 58, W, 58), justifyContent: "center" }}><Brand x={x} dark color="#fff" align="center" /></div>
      <div style={{ ...abs(80, 150, 920, 300), alignItems: "center", justifyContent: "center" }}><Fit text={c.headline} highlight={c.highlight} face={F.sans} accentFace={F.serifItalic} w={920} h={290} max={112} min={60} lh={1.04} color="#fff" accent="#ffffff" align="center" /></div>
      <div style={{ ...abs(200, 500, 680, 930), borderRadius: 92, backgroundColor: "#0b0b0d", border: "3px solid rgba(255,255,255,0.28)", boxShadow: "0 60px 120px rgba(0,0,0,0.5)" }} />
      <div style={{ ...abs(220, 520, 640, 900), borderRadius: 74, overflow: "hidden" }}><img src={wall} width={640} height={900} alt="" /></div>
      <div style={{ ...abs(460, 544, 160, 42), borderRadius: 42, backgroundColor: "#0b0b0d" }} />
      <div style={{ ...abs(220, 610, 640, 120), justifyContent: "center" }}><Fit text="9:41" face={F.sans} w={400} h={120} max={112} min={100} color="#fff" align="center" /></div>
      {c.points.map((p, i) => (
        <div key={i} style={{ ...abs(148, 770 + i * 150, 784, 132), borderRadius: 38, backgroundColor: "#ffffff", boxShadow: "0 24px 50px rgba(0,0,0,0.3)", alignItems: "center", padding: "0 28px" }}>
          <div style={{ display: "flex", width: 76, height: 76, borderRadius: 22, marginRight: 24, alignItems: "center", justifyContent: "center", backgroundColor: b.bg, flexShrink: 0 }}><Icon name={p.icon} size={40} color={b.text} w={2} /></div>
          <div style={{ ...col, width: 620 }}><Fit text={p.label} face={F.round} w={620} h={46} max={34} min={22} color="#15161a" /><Small t={p.note} color="#6b6e76" w={600} size={25} face={F.text} /></div>
        </div>
      ))}
      <div style={{ ...abs(0, 1246, W, 104), alignItems: "center", justifyContent: "center", backgroundImage: "linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,0.65))" }}><Small t={x.site} color="#fff" w={700} size={27} align="center" /></div>
    </div>
  );
};

/** 11. A picture in an arch, centred and calm. */
const Arch: Draw = (x) => {
  const { c, light: l, dark: d, bold: b } = x;
  return (
    <div style={{ ...abs(0, 0, W, H), backgroundColor: mix(b.bg, l.bg, 0.16) }}>
      <div style={{ ...abs(0, 54, W, 58), justifyContent: "center" }}><Brand x={x} dark={false} color={d.bg} align="center" /></div>
      <div style={{ ...abs(214, 146, 652, 660), borderTopLeftRadius: 326, borderTopRightRadius: 326, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, border: `3px solid ${l.accent}` }} />
      <div style={{ ...abs(236, 168, 608, 616), borderTopLeftRadius: 304, borderTopRightRadius: 304, borderBottomLeftRadius: 20, borderBottomRightRadius: 20, overflow: "hidden" }}><Pic src={x.pic} w={608} h={616} /></div>
      <div style={{ ...abs(90, 836, 900, 260), alignItems: "center", justifyContent: "center" }}><Fit text={c.headline} highlight={c.highlight} face={F.serif} accentFace={F.serifItalic} w={900} h={256} max={124} min={64} lh={1.0} color={d.bg} accent={l.accent} align="center" /></div>
      <div style={{ ...abs(60, 1130, 960, 76), justifyContent: "space-between" }}>
        {c.points.map((p, i) => (
          <div key={i} style={{ display: "flex", width: 308, height: 76, borderRadius: 76, alignItems: "center", justifyContent: "center", backgroundColor: "#ffffff" }}><Fit text={p.label} face={F.textBold} w={268} h={62} max={26} min={16} lh={1.15} color={d.bg} align="center" /></div>
        ))}
      </div>
      <div style={{ ...abs(0, 1258, W, 36), justifyContent: "center" }}><Small t={x.site} color={l.accent} w={700} size={27} align="center" /></div>
    </div>
  );
};

/** 12. Bars of light behind frosted glass. */
const Glass: Draw = async (x) => {
  const { c, dark: d } = x;
  const bg = mix(d.bg, "#040405", 0.45);
  const art = await bars(W, 1000, d.accent, d.accent2, x.seed);
  return (
    <div style={{ ...abs(0, 0, W, H), backgroundColor: bg }}>
      <img src={art} width={W} height={1000} alt="" style={{ position: "absolute", left: 0, top: 350, opacity: 0.8 }} />
      <div style={{ ...abs(68, 64, 944, 58), justifyContent: "space-between", alignItems: "center" }}><Brand x={x} dark color="#fff" /><Small t={c.kicker} color="rgba(255,255,255,0.7)" w={420} size={24} align="right" /></div>
      <div style={abs(68, 190, 944, 390)}><Fit text={c.headline} highlight={c.highlight} face={F.tech} w={944} h={380} max={128} min={62} lh={1.0} color="#fff" accent={d.accent} /></div>
      <div style={{ ...abs(68, 640, 944, 620), ...col, borderRadius: 48, padding: 48, justifyContent: "space-between", backgroundColor: mix(bg, "#000000", 0.7) + "d9", border: "2px solid rgba(255,255,255,0.2)" }}>
        <Fit text={c.sub} face={F.text} w={840} h={90} max={33} min={22} lh={1.35} color="rgba(255,255,255,0.78)" />
        {c.points.map((p, i) => (
          <div key={i} style={{ display: "flex", width: 844, height: 104, alignItems: "center", borderRadius: 28, padding: "0 26px", backgroundColor: "rgba(255,255,255,0.08)" }}>
            <Icon name={p.icon} size={42} color={d.accent} />
            <div style={{ display: "flex", marginLeft: 26 }}><Fit text={p.label} face={F.textBold} w={500} h={52} max={34} min={20} color="#fff" /></div>
            <div style={{ display: "flex", flex: 1, justifyContent: "flex-end" }}><Small t={p.note} color={d.accent} w={210} size={25} face={F.mono} align="right" /></div>
          </div>
        ))}
        <Small t={x.site} color="#fff" w={800} size={27} />
      </div>
    </div>
  );
};

export const DRAW: Record<LayoutId, Draw> = { orb: Orb, bento: Bento, chat: Chat, poster: Poster, split: Split, bill: Bill, giant: Giant, magazine: Magazine, versus: Versus, phone: Phone, arch: Arch, glass: Glass };
