import "server-only";
import type { Brand } from "./brand";
import { q } from "./db";
import { addDays, isPostingDay, type Plan, runway } from "./plan";
import { localParts } from "./schedule";
import { wid } from "./tenant";
import type { PostRow } from "./types";

export type Slot = { key: string; day: string; time: string | null; post: PostRow | null; covered: boolean };

/** The next posts in order: the ones already written, then the empty places of the plan. `covered`: the credits reach that far. */
export async function upcoming(brand: Brand, plan: Plan, credits: number, platforms: number, n = 7): Promise<Slot[]> {
  const now = localParts(new Date(), brand.timeZone);
  const rows = await q<PostRow>("SELECT * FROM posts WHERE workspace_id = $1 AND (status IN ('scheduled', 'publishing') OR day >= $2) ORDER BY scheduled_at", [wid(), now.day]);
  const time = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: brand.timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(d));
  const out: Slot[] = rows.filter((p) => p.status === "scheduled" || p.status === "publishing").map((p) => ({ key: p.id, day: localParts(new Date(p.scheduled_at), brand.timeZone).day, time: time(p.scheduled_at), post: p, covered: true }));
  let left = runway(credits, plan, platforms).posts;
  for (let i = 0; i < 62 && out.length < n + 3; i++) {
    const day = addDays(now.day, i);
    if (!isPostingDay(plan, day)) continue;
    for (let slot = 0; slot < plan.perDay; slot++) {
      if (rows.some((p) => p.day === day && p.slot === slot && !p.extra)) continue;
      const at = plan.times[slot] ?? null;
      if (!i && now.hour >= (at ? Number(at.slice(0, 2)) : 18)) continue;
      out.push({ key: `${day}-${slot}`, day, time: at, post: null, covered: left-- > 0 });
    }
  }
  return out.sort((a, b) => `${a.day}${a.time ?? "24"}`.localeCompare(`${b.day}${b.time ?? "24"}`)).slice(0, n);
}
