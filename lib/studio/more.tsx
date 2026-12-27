import "server-only";
import { mix } from "../image/color";
import { dotted, tiles } from "./art";
import { abs, Brand, col, type Draw, H, Icon, on, Pic, Small, W } from "./parts";
import { F, Fit, fitText } from "./type";

/** 13. A wall of shapes in all the brand's colours, with the three points as icons in it. */
export const Mosaic: Draw = async (x) => {
  const { c, light: l } = x;
  const colors = [...new Set([l.main.bg, l.pops[0].bg, l.pops[1].bg, l.ink, mix(l.main.bg, "#ffffff", 0.22)])];
  const free = [[1, 7, 13], [3, 6, 12], [2, 8, 10]][x.seed % 3];
  const { src, cells } = tiles(5, 3, 216, colors, x.seed, free);
  return (
    <div style={{ ...abs(0, 0, W, H), backgroundColor: l.bg }}>
      <img src={await src} width={W} height={648} alt="" style={{ position: "absolute", left: 0, top: 0 }} />
      {free.map((k, i) => (
        <div key={k} style={{ ...abs(cells[k].x, cells[k].y, 216, 216), alignItems: "center", justifyContent: "center" }}><Icon name={c.points[i].icon} size={124} color={on(cells[k].bg, "#ffffff", l.ink)} w={1.7} /></div>
      ))}
      <div style={{ ...abs(64, 690, 952, 350), alignItems: "center" }}><Fit text={c.headline} highlight={c.highlight} face={F.bold} w={952} h={350} max={134} min={58} lh={1.0} color={l.text} accent={l.accent} /></div>
      <div style={abs(64, 1064, 900, 116)}><Fit text={c.sub} face={F.text} w={900} h={114} max={40} min={26} lh={1.35} color={l.text} /></div>
      <div style={{ ...abs(64, 1236, 952, 58), justifyContent: "space-between", alignItems: "center" }}><Brand x={x} dark={false} color={l.text} /><Small t={x.site} color={l.accent} w={460} size={30} align="right" /></div>
    </div>
  );
};

/** 14. Three paper notes on a dotted board, written by hand. */
export const Notes: Draw = async (x) => {
  const { c, light: l } = x;
  const board = await dotted(W, H, mix(l.ink, l.bg, 0.2));
  const papers = [l.main, l.pops[0], l.pops[1]];
  const at = [{ x: 52, y: 610, r: -4 }, { x: 390, y: 690, r: 2.5 }, { x: 726, y: 598, r: -2 }];
  return (
    <div style={{ ...abs(0, 0, W, H), backgroundColor: l.bg }}>
      <img src={board} width={W} height={H} alt="" style={{ position: "absolute", left: 0, top: 0 }} />
      <div style={abs(64, 60, 620, 58)}><Brand x={x} dark={false} color={l.text} /></div>
      <div style={{ ...abs(64, 156, 952, 380), alignItems: "center" }}><Fit text={c.headline} highlight={c.highlight} face={F.round} w={952} h={380} max={128} min={58} lh={1.06} color={l.text} accent={l.main.text} mark={l.main.bg} /></div>
      {c.points.map((p, i) => {
        const n = papers[i];
        return (
          <div key={i} style={{ ...abs(at[i].x, at[i].y, 306, 390), ...col, padding: "62px 28px 28px", justifyContent: "space-between", backgroundColor: n.bg, boxShadow: "0 26px 44px rgba(17,24,39,0.24)", transform: `rotate(${at[i].r}deg)` }}>
            <div style={{ ...abs(98, -20, 110, 40), backgroundColor: "rgba(255,255,255,0.72)", boxShadow: "0 3px 8px rgba(17,24,39,0.14)", transform: "rotate(-3deg)" }} />
            <Icon name={p.icon} size={72} color={n.text} w={2} />
            <Fit text={p.label} face={F.hand} w={250} h={196} max={74} min={36} lh={0.95} color={n.text} />
          </div>
        );
      })}
      <div style={abs(64, 1116, 952, 104)}><Fit text={c.sub} face={F.textBold} w={952} h={104} max={38} min={26} lh={1.32} color={l.text} /></div>
      <div style={abs(64, 1254, 952, 42)}><Small t={x.site} color={l.accent} w={800} size={30} /></div>
    </div>
  );
};

/** 15. A staircase: three steps that go up. */
export const Steps: Draw = (x) => {
  const { c, dark: d } = x;
  const blocks = [d.pops[0], d.pops[1], d.main];
  // The last step is the goal, so it must stand out from the ground and from the step before it.
  if (blocks[2].bg === blocks[1].bg || blocks[2].bg === blocks[0].bg) blocks[2] = { bg: "#ffffff", text: d.ink };
  return (
    <div style={{ ...abs(0, 0, W, H), backgroundColor: d.bg }}>
      <div style={{ ...abs(64, 60, 952, 58), justifyContent: "space-between", alignItems: "center" }}><Brand x={x} dark color="#fff" /><Small t={x.site} color={d.muted} w={480} align="right" /></div>
      <div style={abs(64, 170, 952, 390)}><Fit text={c.headline} highlight={c.highlight} face={F.bold} w={952} h={390} max={136} min={58} lh={1.0} color="#fff" accent={d.accent} /></div>
      <div style={abs(64, 590, 560, 170)}><Fit text={c.sub} face={F.text} w={560} h={168} max={38} min={24} lh={1.34} color={d.muted} /></div>
      {c.points.map((p, i) => {
        const b = blocks[i], top = 930 - i * 140;
        return (
          <div key={i} style={{ ...abs(i * 360, top, 360, H - top), ...col, padding: "34px 36px", justifyContent: "space-between", backgroundColor: b.bg }}>
            <div style={{ display: "flex", width: 288, justifyContent: "space-between", alignItems: "flex-start" }}><Fit text={String(i + 1)} face={F.tall} w={130} h={156} max={132} min={100} lh={1.1} color={b.text} /><Icon name={p.icon} size={76} color={b.text} /></div>
            <div style={col}>
              <Fit text={p.label} face={F.round} w={292} h={148} max={50} min={28} lh={1.08} color={b.text} />
              {p.note ? <div style={{ display: "flex", marginTop: 12 }}><Small t={p.note} color={b.text} w={288} size={28} /></div> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/** 16. Very big words on one colour, with a disc of a second colour rising from the corner. */
export const Statement: Draw = (x) => {
  const { c, bold: b } = x;
  const p = b.pops[0];
  const s = fitText({ text: c.headline, highlight: c.highlight, face: F.grotesk, w: 952, h: 640, max: 196, min: 70, lh: 1.0 });
  return (
    <div style={{ ...abs(0, 0, W, H), backgroundColor: b.bg, overflow: "hidden" }}>
      <div style={{ ...abs(410, 830, 900, 900), borderRadius: 900, backgroundColor: p.bg }} />
      <div style={{ ...abs(300, 1010, 200, 200), borderRadius: 200, backgroundColor: b.pops[1].bg }} />
      <div style={{ ...abs(64, 60, 952, 58), justifyContent: "space-between", alignItems: "center" }}><Brand x={x} dark={b.dark} color={b.text} chip /><Small t={c.kicker} color={b.text} w={420} size={30} align="right" /></div>
      <div style={abs(64, 176, 952, 640)}><Fit text={c.headline} highlight={c.highlight} face={F.grotesk} w={952} h={640} max={s.size} min={s.size} lh={1.0} color={b.text} accent={b.accent === b.text ? b.bg : b.accent} mark={b.accent === b.text ? b.text : undefined} /></div>
      <div style={{ ...abs(566, 1010, 450, 210), alignItems: "center" }}><Fit text={c.sub} face={F.textBold} w={450} h={206} max={42} min={25} lh={1.26} color={p.text} /></div>
      <div style={{ ...abs(566, 1250, 450, 42), justifyContent: "flex-end" }}><Small t={x.site} color={p.text} w={450} size={30} align="right" /></div>
      <div style={{ ...abs(300, 1010, 200, 200), alignItems: "center", justifyContent: "center" }}><Icon name={c.points[0].icon} size={104} color={b.pops[1].text} /></div>
    </div>
  );
};

/** 17. The photo in a huge circle that runs off the corner. */
export const Spotlight: Draw = (x) => {
  const { c, light: l } = x;
  const flip = x.seed % 2 === 1;
  const X = flip ? -130 : 330;
  const [ring, dot] = l.pops;
  return (
    <div style={{ ...abs(0, 0, W, H), backgroundColor: l.bg, overflow: "hidden" }}>
      <div style={{ ...abs(X + (flip ? 56 : -56), -150, 880, 880), borderRadius: 880, backgroundColor: l.main.bg }} />
      <div style={{ ...abs(X, -110, 880, 880), borderRadius: 880, overflow: "hidden" }}><Pic src={x.pic} w={880} h={880} r={880} /></div>
      <div style={{ ...abs(flip ? 660 : 236, 560, 200, 200), borderRadius: 200, backgroundColor: ring.bg, alignItems: "center", justifyContent: "center" }}><Icon name={c.points[0].icon} size={104} color={ring.text} /></div>
      <div style={{ ...abs(flip ? 880 : 150, 730, 62, 62), borderRadius: 62, backgroundColor: dot.bg }} />
      <div style={{ ...abs(64, 820, 952, 300), alignItems: "center" }}><Fit text={c.headline} highlight={c.highlight} face={F.grotesk} w={952} h={300} max={126} min={54} lh={1.0} color={l.text} accent={l.accent} /></div>
      <div style={abs(64, 1134, 900, 92)}><Fit text={c.sub} face={F.text} w={900} h={92} max={36} min={24} lh={1.28} color={l.text} /></div>
      <div style={{ ...abs(64, 1254, 952, 54), justifyContent: "space-between", alignItems: "center" }}><Brand x={x} dark={false} color={l.text} h={50} /><Small t={x.site} color={l.accent} w={460} size={30} align="right" /></div>
    </div>
  );
};

/** 18. A full-width photo with a block of brand colour laid over its lower edge. */
export const Postcard: Draw = (x) => {
  const { c, bold: b, dark: d } = x;
  const p = b.pops[0];
  return (
    <div style={{ ...abs(0, 0, W, H), backgroundColor: p.bg }}>
      <Pic src={x.pic} w={W} h={800} />
      <div style={{ ...abs(0, 0, W, 200), backgroundImage: `linear-gradient(180deg, ${d.bg}b8, ${d.bg}00)` }} />
      <div style={{ ...abs(60, 54, 960, 58), justifyContent: "space-between", alignItems: "center" }}><Brand x={x} dark color="#fff" /><Small t={c.kicker} color="#fff" w={420} align="right" /></div>
      <div style={{ ...abs(60, 640, 960, 440), ...col, borderRadius: 40, padding: "48px 52px", justifyContent: "space-between", backgroundColor: b.bg, boxShadow: "0 30px 60px rgba(0,0,0,0.28)" }}>
        <Fit text={c.headline} highlight={c.highlight} face={F.bold} w={856} h={236} max={106} min={48} lh={1.0} color={b.text} accent={b.accent} />
        <Fit text={c.sub} face={F.textBold} w={856} h={88} max={34} min={23} lh={1.28} color={b.text} />
      </div>
      {c.points.map((q, i) => (
        <div key={i} style={{ ...abs(60 + i * 324, 1112, 312, 116), alignItems: "center" }}><Icon name={q.icon} size={58} color={p.text} w={2} /><div style={{ display: "flex", marginLeft: 16 }}><Fit text={q.label} face={F.round} w={230} h={104} max={32} min={21} lh={1.14} color={p.text} /></div></div>
      ))}
      <div style={{ ...abs(0, 1264, W, 42), justifyContent: "center" }}><Small t={x.site} color={p.text} w={800} size={30} align="center" /></div>
    </div>
  );
};
