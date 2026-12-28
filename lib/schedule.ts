import "server-only";
import { q } from "./db";
import type { Plan } from "./plan";
import { wid } from "./tenant";
import type { Platform } from "./types";

// ---------- time zone helpers (no dependencies) ----------

function offsetMinutes(at: Date, timeZone: string): number {
  const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName")?.value;
  const m = part?.match(/GMT([+-])(\d{2}):?(\d{2})?/);
  if (!m) return 0;
  const mins = Number(m[2]) * 60 + Number(m[3] ?? 0);
  return m[1] === "-" ? -mins : mins;
}

/** Calendar date (YYYY-MM-DD) and hour in the given time zone. */
export function localParts(at: Date, timeZone: string): { day: string; hour: number; weekday: number } {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23", weekday: "short",
  }).formatToParts(at);
  const get = (t: string) => f.find((p) => p.type === t)?.value ?? "";
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { day: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")), weekday };
}

/** The UTC instant of a local wall-clock time in the given time zone. */
export function zonedToUtc(day: string, hour: number, minute: number, timeZone: string): Date {
  const [y, mo, d] = day.split("-").map(Number);
  const guess = Date.UTC(y, mo - 1, d, hour, minute);
  let utc = guess - offsetMinutes(new Date(guess), timeZone) * 60_000;
  utc = guess - offsetMinutes(new Date(utc), timeZone) * 60_000; // second pass settles DST edges
  return new Date(utc);
}

// ---------- when to write ----------

/** A post is written this long before a fixed time, so a slow or retried run is never late. */
export const WRITE_LEAD_MINUTES = 180;
/** With automatic times, the day's posts are written from this local hour. */
const WRITE_FROM_HOUR = 5;

/** When the agents start writing a planned post. */
export function writeAt(day: string, slot: number, plan: Plan, timeZone: string): Date {
  const t = plan.times[slot];
  if (!t) return zonedToUtc(day, WRITE_FROM_HOUR, 0, timeZone);
  const [h, m] = t.split(":").map(Number);
  return new Date(zonedToUtc(day, h, m, timeZone).getTime() - WRITE_LEAD_MINUTES * 60_000);
}

// ---------- when to post ----------

/**
 * Candidate local hours and starting defaults for business audiences in India.
 * LinkedIn: business hours, strongest early morning. Instagram: lunch and evening. Threads and X: morning, lunch and the way home.
 */
const CANDIDATES: Record<Platform, number[]> = {
  linkedin: [8, 9, 10, 12, 13, 17],
  instagram: [9, 12, 13, 18, 19, 20, 21],
  threads: [8, 9, 12, 13, 17, 18, 20],
  x: [8, 9, 12, 13, 17, 18, 20],
};
/** Second and third post of a day: later, so the posts do not compete with each other. */
const LATER_HOUR: Record<Platform, number[]> = { linkedin: [13, 17], instagram: [13, 20], threads: [13, 18], x: [13, 18] };
const DEFAULT_HOUR: Record<Platform, number[]> = {
  //          Sun Mon Tue Wed Thu Fri Sat
  linkedin: [9, 9, 8, 9, 8, 10, 10],
  instagram: [12, 19, 19, 19, 19, 13, 12],
  threads: [11, 9, 9, 9, 9, 9, 11],
  x: [11, 9, 9, 9, 9, 9, 11],
};
/** Learning starts once this many published posts on the platform have engagement numbers. */
const MIN_SAMPLES = 8;
/** Share of days that try a different hour, so the model keeps learning. */
const EXPLORE = 0.2;

/** A steady pseudo-random number from 0 to 1 for a text. */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
}

/** Engagement score for one post. Uses a rate when reach/impressions are known, otherwise raw interactions. */
export function engagementScore(m: Record<string, number> | null | undefined): number | null {
  if (!m) return null;
  const interactions = (m.likes ?? 0) + 2 * (m.comments ?? 0) + 3 * (m.shares ?? 0) + 2 * (m.saves ?? 0) + (m.clicks ?? 0);
  const seen = m.impressions ?? m.reach ?? 0;
  return seen > 0 ? interactions / seen : interactions;
}

export type Slot = { hour: number; minute: number; reason: string };

/** The local time for a planned post: the customer's own time, or the best hour learned so far. */
export async function chooseSlot(platform: Platform, day: string, weekday: number, plan: Plan, slot = 0): Promise<Slot> {
  const fixed = plan.times[slot];
  if (fixed) {
    const [hour, m] = fixed.split(":").map(Number);
    return { hour, minute: m, reason: "The time you chose" };
  }
  // Differs per customer and day: looks human, and spreads the work.
  const minute = Math.floor(hash(`${wid()}:${day}:${platform}:${slot}:m`) * 25);
  if (slot > 0) return { hour: LATER_HOUR[platform][slot - 1] ?? 18, minute, reason: "Spaced out from the first post of the day" };
  const rows = await q<{ slot_hour: number; metrics: Record<string, number> }>(
    `SELECT slot_hour, metrics FROM posts
     WHERE workspace_id = $2 AND platform = $1 AND status = 'published' AND metrics IS NOT NULL
     ORDER BY published_at DESC LIMIT 120`,
    [platform, wid()],
  );
  const scored = rows.map((r) => ({ hour: r.slot_hour, score: engagementScore(r.metrics) })).filter((r) => r.score !== null) as {
    hour: number;
    score: number;
  }[];

  const fallback = DEFAULT_HOUR[platform][weekday];
  if (scored.length < MIN_SAMPLES) {
    return { hour: fallback, minute, reason: "A good time for most businesses on this day" };
  }

  const overall = scored.reduce((a, r) => a + r.score, 0) / scored.length;
  const byHour = CANDIDATES[platform].map((h) => {
    const s = scored.filter((r) => r.hour === h);
    // Untried hours get the overall average, so they stay in contention.
    return { hour: h, n: s.length, mean: s.length ? s.reduce((a, r) => a + r.score, 0) / s.length : overall };
  });
  byHour.sort((a, b) => b.mean - a.mean);

  if (hash(`${wid()}:${day}:${platform}:explore`) < EXPLORE) {
    const pool = byHour.slice(1);
    const pick = pool[Math.floor(hash(`${day}:${platform}:pick`) * pool.length)] ?? byHour[0];
    return { hour: pick.hour, minute, reason: "Kite is trying this hour to learn what works for you" };
  }
  const best = byHour[0];
  return { hour: best.hour, minute, reason: "Your best hour so far" };
}
