import Link from "next/link";
import { KINDS } from "@/lib/pricing";
import type { Slot } from "@/lib/upcoming";
import { Paper } from "./Paper";
import { TopUpButton } from "./TopUp";

const label = (day: string, today: string) => {
  const d = new Date(`${day}T00:00:00Z`);
  const gap = Math.round((+d - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return gap <= 0 ? "Today" : gap === 1 ? "Tomorrow" : new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(d);
};

/** The next posts pegged to the kite's string: written ones show their face, the others are still blank paper. */
export default function WashingLine({ slots, today }: { slots: Slot[]; today: string }) {
  const firstOut = slots.findIndex((s) => !s.covered);
  return (
    <div className="line-wrap" tabIndex={0} role="group" aria-label="Next posts, scroll sideways">
      <ol className="line" style={{ "--n": slots.length } as React.CSSProperties}>
        <svg className="line-string" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 4Q50 42 100 4" vectorEffect="non-scaling-stroke" />
        </svg>
        {slots.map((s, i) => {
          const t = (i + 0.5) / slots.length;
          // The same curve as the string above: 4 at the ends, 23 in the middle.
          const drop = 4 + 76 * t * (1 - t);
          const text = (
            <>
              <b>{label(s.day, today)}</b>
              <small>{s.time ?? "Best time"}</small>
            </>
          );
          return (
            <li key={s.key} style={{ "--drop": `${drop}px`, "--tilt": `${[-1.4, 0.9, -0.5, 1.5, -1, 0.6, -1.3][i % 7]}deg` } as React.CSSProperties} className={s.covered ? "" : "bare"}>
              <i className="peg" aria-hidden="true" />
              {s.post ? (
                <Link href={`/posts/${s.post.id}`} aria-label={`${label(s.day, today)}: ${KINDS[s.post.kind].name}, ${s.post.topic.title}`}>
                  <Paper p={s.post} />
                  {text}
                </Link>
              ) : (
                <div>
                  <span className="paper blank">{s.covered ? "Not written yet" : i === firstOut ? <TopUpButton className="btn credit sm">Recharge</TopUpButton> : "No credits left"}</span>
                  {text}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
