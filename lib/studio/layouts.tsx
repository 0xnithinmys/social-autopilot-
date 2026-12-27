import "server-only";
import type { ReactNode } from "react";
import { vividness } from "../engine/theme";
import { contrast, mix } from "../image/color";
import { aurora, barcode, bars, orb, zigzag } from "./art";
import type { LayoutId } from "./catalog";
import { Mosaic, Notes, Postcard, Spotlight, Statement, Steps } from "./more";
import { abs, Brand, col, Cross, type Draw, H, Icon, on, Pic, Small, W } from "./parts";
import { F, Fit, fitText } from "./type";

export { type Card, H, W } from "./parts";

// ---------- the layouts ----------

/** 1. A dotted sphere on near-black, quiet thin type. */
const Orb: Draw = async (x) => {
  const { c, dark: t } = x;
  const bg = mix(t.bg, "#050506", 0.35);
  const art = await orb(900, t.accent2, t.accent, x.seed);
  return (
    <div style={{ ...abs(0, 0, W, H), backgroundColor: bg }}>
      <img src={art} width={900} height={900} alt="" style={{ position: "absolute", left: x.seed % 2 ? 500 : 400, top: x.seed % 2 ? -60 : 40 }} />
      <div style={{ ...abs(0, 420, W, 480), backgroundImage: `linear-gradient(180deg, ${bg}00, ${bg})` }} />
      <div style={abs(72, 68, 500, 58)}><Brand x={x} dark color="#fff" /></div>
      <div style={{ ...abs(72, 660, 936, 390), alignItems: "flex-end" }}><Fit text={c.headline} highlight={c.highlight} face={F.sans} w={936} h={390} max={136} min={64} lh={1.02} color="#fff" accent={t.accent} /></div>
      <div style={{ ...abs(72, 1082, 936, 2), backgroundColor: "rgba(255,255,255,0.16)" }} />
      {c.points.map((p, i) => (
        <div key={i} style={{ ...abs(72 + i * 318, 1112, 300, 140), ...col }}>
          <Icon name={p.icon} size={44} color={i % 2 ? t.accent2 : t.accent} w={2} />
          <div style={{ display: "flex", marginTop: 8 }}><Fit text={p.label} face={F.textBold} w={292} h={70} max={34} min={21} lh={1.18} color="#ffffff" /></div>
        </div>
      ))}
      <div style={abs(72, 1268, 700, 40)}><Small t={x.site} color={t.muted} w={700} /></div>
    </div>
  );
};

/** 2. A board of tiles: one idea per tile, like a product page. */
const Bento: Draw = (x) => {
  const { c, light: l, dark: d } = x;
  const tile = (X: number, Y: number, w: number, h: number, bg: string, kids: ReactNode, pad = 36) => <div style={{ ...abs(X, Y, w, h), ...col, borderRadius: 40, backgroundColor: bg, padding: pad, overflow: "hidden", justifyContent: "space-between" }}>{kids}</div>;
  const small = (i: number, X: number, Y: number, w: number, h: number, bg: string, fg: string, ic: string) =>
    tile(X, Y, w, h, bg, [
      <div key="i" style={{ display: "flex", width: 64, height: 64, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: ic, flexShrink: 0 }}><Icon name={c.points[i].icon} size={34} color={on(ic, "#ffffff", d.bg)} /></div>,
      <Fit key="t" text={c.points[i].label} face={F.round} w={w - 72} h={h - 150} max={44} min={24} lh={1.1} color={fg} />,
    ]);
  const ground = mix(l.bg, "#e9e9ec", 0.35);
  return (
    <div style={{ ...abs(0, 0, W, H), backgroundColor: ground }}>
      {tile(36, 36, 1008, 470, d.bg, [
        <div key="h" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: 920 }}><Brand x={x} dark color="#fff" h={52} /><Small t={c.kicker} color={d.accent} w={420} align="right" /></div>,
        <Fit key="t" text={c.headline} highlight={c.highlight} face={F.bold} w={920} h={310} max={120} min={60} lh={1.0} color="#fff" accent={d.accent} />,
      ], 44)}
      <div style={{ ...abs(36, 526, 494, 500), borderRadius: 40, overflow: "hidden" }}><Pic src={x.pic} w={494} h={500} r={40} /></div>
      {small(0, 550, 526, 494, 240, "#ffffff", d.bg, l.accent)}
      {small(1, 550, 786, 494, 240, l.pops[0].bg, l.pops[0].text, l.pops[0].text)}
      {small(2, 36, 1046, 330, 268, l.main.bg, l.main.text, l.main.text)}
      {tile(386, 1046, 658, 268, mix(l.accent, l.bg, 0.16), [
        <Fit key="s" text={c.sub} face={F.textBold} w={586} h={130} max={40} min={24} lh={1.22} color={d.bg} />,
        <Small key="w" t={x.site} color={l.accent} w={586} />,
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
        <Fit text={c.sub} face={F.text} w={720} h={100} max={36} min={23} lh={1.3} color={mix(d.bg, "#ffffff", 0.85)} />
        {c.points.map((p, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center" }}>
            <div style={{ display: "flex", width: 60, height: 60, borderRadius: 60, marginRight: 24, alignItems: "center", justifyContent: "center", backgroundColor: [l.main, l.pops[0], l.pops[1]][i].bg }}><Icon name={p.icon} size={34} color={[l.main, l.pops[0], l.pops[1]][i].text} w={2} /></div>
            <Fit text={p.label} face={F.round} w={620} h={54} max={42} min={24} color={d.bg} />
          </div>
        ))}
      </div>
      <div style={{ ...abs(0, 1268, W, 36), justifyContent: "center" }}><Small t={x.site} color={d.bg} w={700} size={30} align="center" /></div>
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
        <Fit text={c.sub} face={F.textBold} w={540} h={124} max={36} min={22} lh={1.26} color="#ffffff" />
        <div style={{ display: "flex", padding: "24px 30px", borderRadius: 80, backgroundColor: t.pops[0].bg }}><Small t={x.site} color={t.pops[0].text} w={320} size={28} face={F.round} align="center" /></div>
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
      <div style={abs(L + 60, 64, 480, 58)}><Brand x={x} dark={b.dark} color={b.text} chip /></div>
      <div style={abs(L + 60, 210, 490, 520)}><Fit text={c.headline} highlight={c.highlight} face={F.grotesk} w={490} h={520} max={104} min={50} lh={1.0} color={b.text} accent={b.pops[0].text} mark={b.pops[0].bg} /></div>
      {c.points.map((p, i) => (
        <div key={i} style={{ ...abs(L + 60, 790 + i * 130, 480, 130), alignItems: "center", borderTop: `2px solid ${mix(b.text, b.bg, 0.3)}` }}>
          <div style={{ display: "flex", width: 90 }}><Small t={String(i + 1)} color={b.text} w={80} size={54} face={F.grotesk} /></div>
          <Fit text={p.label} face={F.textBold} w={385} h={96} max={40} min={23} lh={1.14} color={b.text} />
        </div>
      ))}
      <div style={abs(L + 60, 1254, 480, 36)}><Small t={x.site} color={b.text} w={480} /></div>
    </div>
  );
};

/** 6. A printed bill. */
const Bill: Draw = (x) => {
  const { c, bold: b } = x;
  const ink = "#1c1b19", paper = "#fdfcf7";
  // A highlighter pen in the liveliest brand colour, light enough for the words on it.
  const pen = [b.pops[0].bg, b.pops[1].bg, b.main.bg].sort((p, q) => vividness(q) - vividness(p))[0];
  const mark = [1, 0.8, 0.6, 0.45, 0.3].map((a) => mix(pen, "#ffffff", a)).find((m) => contrast(m, ink) >= 8) ?? "#ffffff";
  const pw = 780, dash = { display: "flex" as const, width: pw - 112, height: 0, borderTop: `3px dashed ${ink}55` };
  return (
    <div style={{ ...abs(0, 0, W, H), backgroundColor: b.bg }}>
      <div style={{ ...abs(172, 130, pw - 44, 1120), backgroundColor: mix("#000000", b.bg, 0.5), boxShadow: `0 20px 70px 30px ${mix("#000000", b.bg, 0.5)}`, opacity: 0.55, transform: `rotate(${x.seed % 2 ? 2 : -2}deg)` }} />
      <div style={{ ...abs(150, 78, pw, 1194), ...col, transform: `rotate(${x.seed % 2 ? 2 : -2}deg)` }}>
        <img src={zigzag(pw, paper, true)} width={pw} height={20} alt="" />
        <div style={{ ...col, width: pw, height: 1154, backgroundColor: paper, padding: "38px 56px", justifyContent: "space-between", alignItems: "center" }}>
          <Brand x={x} dark={false} color={ink} align="center" w={560} />
          <Small t={x.tagline || c.kicker} color={`${ink}`} w={660} size={26} face={F.mono} align="center" />
          <div style={dash} />
          <Fit text={c.headline} highlight={c.highlight} face={F.tech} w={668} h={300} max={88} min={46} lh={1.05} color={ink} accent={ink} mark={mark} align="center" />
          <div style={dash} />
          <div style={{ ...col, width: 668 }}>
            {c.points.map((p, i) => (
              <div key={i} style={{ display: "flex", width: 668, height: 78, alignItems: "center", justifyContent: "space-between" }}>
                <Fit text={p.label} face={F.monoBold} w={450} h={70} max={34} min={19} lh={1.15} color={ink} />
                <Small t={p.note} color={ink} w={200} size={26} face={F.mono} align="right" />
              </div>
            ))}
          </div>
          <div style={dash} />
          <Fit text={c.sub} face={F.mono} w={668} h={96} max={30} min={18} lh={1.26} color={ink} align="center" />
          <img src={barcode(520, 84, ink, x.seed)} width={520} height={84} alt="" />
          <Small t={x.site} color={ink} w={600} size={28} face={F.monoBold} align="center" />
        </div>
        <img src={zigzag(pw, paper)} width={pw} height={20} alt="" />
      </div>
    </div>
  );
};

/** 7. One giant number or word, edge to edge. */
const Giant: Draw = (x) => {
  const { c, bold: b } = x;
  const p = b.pops[0];
  const big = c.stat.value.trim() || c.highlight;
  // Without a figure the headline's own words go big, so the line below only carries on from them.
  const rest = c.headline.toLowerCase().startsWith(big.toLowerCase()) ? c.headline.slice(big.length).trim() : "";
  const s = fitText({ text: big, face: F.tall, upper: true, w: 960, h: 620, max: 640, min: 110, lh: 1.16 });
  return (
    <div style={{ ...abs(0, 0, W, H), backgroundColor: b.bg }}>
      <div style={{ ...abs(60, 60, 960, 58), justifyContent: "space-between", alignItems: "center" }}><Brand x={x} dark={b.dark} color={b.text} chip /><Small t={c.kicker} color={b.text} w={420} size={30} align="right" /></div>
      <div style={{ ...abs(60, 160, 960, 640), ...col, justifyContent: "center" }}><Fit text={big} face={F.tall} upper w={960} h={620} max={s.size} min={s.size} lh={1.16} color={b.accent} /></div>
      <div style={{ ...abs(0, 806, W, H - 806), backgroundColor: p.bg }} />
      <div style={abs(60, 866, 960, 250)}><Fit text={c.stat.value.trim() ? c.stat.label : rest || c.headline} face={F.bold} w={960} h={240} max={98} min={44} lh={1.04} color={p.text} /></div>
      <div style={{ ...abs(60, 1150, 960, 130), justifyContent: "space-between", alignItems: "flex-end" }}><Fit text={c.sub} face={F.textBold} w={600} h={124} max={36} min={22} lh={1.26} color={p.text} /><Small t={x.site} color={p.text} w={320} size={28} align="right" /></div>
    </div>
  );
};

/** 8. A magazine cover, all serif. */
const Magazine: Draw = (x) => {
  const { c, light: l, dark: d } = x;
  const paper = mix(l.bg, "#fffdf8", 0.4), ink = d.bg;
  return (
    <div style={{ ...abs(0, 0, W, H), backgroundColor: paper }}>
      <div style={{ ...abs(60, 50, 960, 60), justifyContent: "space-between", alignItems: "center" }}><Brand x={x} dark={false} color={ink} /><Small t={c.kicker} color={ink} w={420} size={34} face={F.serifItalic} align="right" /></div>
      <div style={{ ...abs(60, 128, 960, 2), backgroundColor: ink }} />
      <div style={{ ...abs(60, 160, 960, 330), alignItems: "center" }}><Fit text={c.headline} highlight={c.highlight} face={F.serif} accentFace={F.serifItalic} w={960} h={330} max={168} min={78} lh={0.96} color={ink} accent={l.accent} /></div>
      <div style={abs(60, 530, 620, 700)}><Pic src={x.pic} w={620} h={700} /></div>
      <div style={{ ...abs(716, 530, 304, 700), ...col, justifyContent: "space-between" }}>
        <Fit text={c.sub} face={F.serif} w={304} h={240} max={48} min={26} lh={1.08} color={ink} />
        <div style={col}>
          {c.points.map((p, i) => (
            <div key={i} style={{ ...col, width: 304, padding: "18px 0", borderTop: `2px solid ${ink}` }}><Small t={`No. ${i + 1}`} color={l.accent} w={300} size={32} face={F.serifItalic} /><Fit text={p.label} face={F.textBold} w={300} h={76} max={32} min={19} lh={1.18} color={ink} /></div>
          ))}
        </div>
      </div>
      <div style={{ ...abs(60, 1262, 960, 36), justifyContent: "space-between" }}><Small t={x.site} color={ink} w={460} /><Small t={x.tagline} color={mix(ink, paper, 0.75)} w={460} size={26} face={F.text} align="right" /></div>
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
              <Fit text={p} face={F.textBold} w={860} h={60} max={46} min={25} color={fg} />
            </div>
          ))}
        </div>
      </div>
    );
  };
  return (
    <div style={{ ...abs(0, 0, W, H), backgroundColor: d.bg }}>
      <div style={{ ...abs(0, 0, W, 330), backgroundColor: d.bg }} />
      <div style={{ ...abs(64, 50, 952, 54), justifyContent: "space-between", alignItems: "center" }}><Brand x={x} dark color="#fff" h={52} /><Small t={x.site} color={d.muted} w={440} size={28} align="right" /></div>
      <div style={{ ...abs(64, 130, 952, 220), alignItems: "center" }}><Fit text={c.headline} highlight={c.highlight} face={F.bold} w={952} h={216} max={98} min={48} lh={1.02} color="#fff" accent={d.accent} /></div>
      {half(390, c.before.title, c.before.points, false)}
      {half(870, c.after.title, c.after.points, true)}
      <div style={{ ...abs(870, 800, 140, 140), borderRadius: 140, alignItems: "center", justifyContent: "center", backgroundColor: b.pops[0].bg, transform: "rotate(90deg)" }}><Icon name="arrow" size={70} color={b.pops[0].text} w={2.4} /></div>
    </div>
  );
};

/** 10. Notifications arriving on a phone. */
const Phone: Draw = async (x) => {
  const { c, dark: d, bold: b, light: l } = x;
  const g = [l.main, l.pops[0], l.pops[1]];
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
          <div style={{ display: "flex", width: 76, height: 76, borderRadius: 22, marginRight: 24, alignItems: "center", justifyContent: "center", backgroundColor: g[i].bg, flexShrink: 0 }}><Icon name={p.icon} size={44} color={g[i].text} w={2} /></div>
          <div style={{ ...col, width: 620 }}><Fit text={p.label} face={F.round} w={620} h={52} max={39} min={23} color="#15161a" /><Small t={p.note} color="#55585f" w={600} size={29} face={F.text} /></div>
        </div>
      ))}
      <div style={{ ...abs(0, 1246, W, 104), alignItems: "center", justifyContent: "center", backgroundImage: "linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,0.65))" }}><Small t={x.site} color="#fff" w={700} size={30} align="center" /></div>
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
      <div style={{ ...abs(48, 1118, 984, 104), justifyContent: "space-between" }}>
        {c.points.map((p, i) => (
          <div key={i} style={{ display: "flex", width: 320, height: 104, borderRadius: 34, alignItems: "center", justifyContent: "center", backgroundColor: [l.main, l.pops[0], l.pops[1]][i].bg }}><Fit text={p.label} face={F.textBold} w={284} h={88} max={33} min={20} lh={1.12} color={[l.main, l.pops[0], l.pops[1]][i].text} align="center" /></div>
        ))}
      </div>
      <div style={{ ...abs(0, 1258, W, 36), justifyContent: "center" }}><Small t={x.site} color={l.accent} w={700} size={30} align="center" /></div>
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
      <div style={{ ...abs(68, 64, 944, 58), justifyContent: "space-between", alignItems: "center" }}><Brand x={x} dark color="#fff" /><Small t={c.kicker} color={d.muted} w={420} size={28} align="right" /></div>
      <div style={abs(68, 190, 944, 390)}><Fit text={c.headline} highlight={c.highlight} face={F.tech} w={944} h={380} max={128} min={62} lh={1.0} color="#fff" accent={d.accent} /></div>
      <div style={{ ...abs(68, 640, 944, 620), ...col, borderRadius: 48, padding: 48, justifyContent: "space-between", backgroundColor: mix(bg, "#000000", 0.7) + "d9", border: "2px solid rgba(255,255,255,0.2)" }}>
        <Fit text={c.sub} face={F.text} w={840} h={94} max={37} min={23} lh={1.26} color="#ffffff" />
        {c.points.map((p, i) => (
          <div key={i} style={{ display: "flex", width: 844, height: 104, alignItems: "center", borderRadius: 28, padding: "0 26px", backgroundColor: "rgba(255,255,255,0.08)" }}>
            <Icon name={p.icon} size={50} color={i % 2 ? d.accent2 : d.accent} w={2} />
            <div style={{ display: "flex", marginLeft: 26 }}><Fit text={p.label} face={F.textBold} w={500} h={56} max={40} min={21} color="#fff" /></div>
            <div style={{ display: "flex", flex: 1, justifyContent: "flex-end" }}><Small t={p.note} color={d.accent} w={210} size={29} face={F.mono} align="right" /></div>
          </div>
        ))}
        <Small t={x.site} color="#fff" w={800} size={27} />
      </div>
    </div>
  );
};

export const DRAW: Record<LayoutId, Draw> = { orb: Orb, bento: Bento, chat: Chat, poster: Poster, split: Split, bill: Bill, giant: Giant, magazine: Magazine, versus: Versus, phone: Phone, arch: Arch, glass: Glass, mosaic: Mosaic, notes: Notes, steps: Steps, statement: Statement, spotlight: Spotlight, postcard: Postcard };
