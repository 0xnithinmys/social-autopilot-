"use client";

import { useEffect, useRef } from "react";
import { KiteShape } from "./Kite";

const HAND = { x: 489, y: 318 };

/**
 * The customer's kite over the rooftops. `height` (0 to 1) is how long the credits last: it climbs after a recharge
 * and sinks as they are used. It leans away from the pointer like a gust of wind.
 */
export default function Sky({ height }: { height: number }) {
  const svg = useRef<SVGSVGElement>(null);
  const kite = useRef<SVGGElement>(null);
  const line = useRef<SVGPathElement>(null);
  const aim = useRef(height);
  aim.current = height;

  useEffect(() => {
    // Kept here: the refs are empty before the last frame of a page that is being left.
    const [root, kiteEl, lineEl] = [svg.current!, kite.current!, line.current!];
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let up = still ? aim.current : 0;
    let speed = 0;
    let wind = 0;
    let gust = 0;
    let id = 0;
    let before = 0;
    let gone = false;
    const draw = (t: number) => {
      const s = t / 1000;
      const down = up < 0.02;
      const x = 372 - 190 * up + (down ? 0 : 13 * Math.sin(s * 0.7) + 5 * Math.sin(s * 1.9)) + wind * 46;
      const y = 336 - 222 * up + (down ? 0 : 8 * Math.sin(s * 1.1 + 1) + 3 * Math.sin(s * 2.7)) - Math.abs(wind) * 8;
      const turn = down ? -74 : -16 + 7 * Math.sin(s * 0.9 + 0.6) + 2.5 * Math.sin(s * 3.1) + wind * 24;
      kiteEl.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(1)}) scale(.96)`);
      const sag = 26 + 34 * (1 - up) + 6 * Math.sin(s * 1.3);
      lineEl.setAttribute("d", `M${HAND.x} ${HAND.y}Q${(HAND.x + x) / 2 + 12} ${((HAND.y + y) / 2 + sag).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`);
    };
    const frame = (t: number) => {
      const dt = Math.min(0.05, (t - (before || t)) / 1000);
      before = t;
      speed += ((aim.current - up) * 5 - speed * 3.2) * dt;
      up += speed * dt;
      wind += (gust - wind) * Math.min(1, dt * 2.2);
      draw(t);
      id = requestAnimationFrame(frame);
    };
    if (still) return draw(0);
    const move = (e: PointerEvent) => {
      const r = root.getBoundingClientRect();
      gust = Math.max(-1, Math.min(1, -(e.clientX - (r.left + r.width * 0.4)) / 520));
    };
    // Not drawn while it is off the screen.
    const see = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(id);
      before = 0;
      if (e.isIntersecting && !gone) id = requestAnimationFrame(frame);
    });
    see.observe(root);
    const area = root.closest(".sky") as HTMLElement | null;
    area?.addEventListener("pointermove", move);
    return () => {
      gone = true;
      cancelAnimationFrame(id);
      see.disconnect();
      area?.removeEventListener("pointermove", move);
    };
  }, []);

  return (
    <svg ref={svg} className="scene" viewBox="0 0 620 460" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      <circle className="orb" cx="560" cy="122" r="30" />
      <path className="cloud c1" d="M20 176h92a17 17 0 0 0 0-34 13 13 0 0 0-6 1 29 29 0 0 0-54-6A20 20 0 0 0 20 176Z" />
      <path className="cloud c2" d="M396 92h70a13 13 0 0 0 0-26 10 10 0 0 0-5 1 22 22 0 0 0-41-5A15 15 0 0 0 396 92Z" />
      <path className="house" d="M418 460V382h202v78Z" />
      <path className="house" d="M412 374h214v9H412Z" />
      <path className="lamp" d="M446 408h20v24h-20zM486 408h20v24h-20z" />
      <path className="house" d="M560 374v-10h6v-6h40v6h6v10Zm8-20v-30q18-8 36 0v30Z" />
      <path ref={line} className="string" d={`M${HAND.x} ${HAND.y}L372 336`} />
      <g className="flyer">
        <circle cx="506" cy="318" r="7.5" />
        <path d="M499 328q8-4 14 1l4 23-4 1v21h-5l-1-18-3 18h-5l1-24Z" />
        <path d="M503 330l-13-12M512 331l-20 0" fill="none" strokeWidth="4.4" strokeLinecap="round" />
      </g>
      <g ref={kite} transform="translate(372 336) rotate(-74)">
        <KiteShape />
      </g>
    </svg>
  );
}
