import { creditsFor, isKind, type Kind, KIND_IDS, PACK_IDS, type PackId, PACKS } from "./pricing";

// When and what to post. No server code here: the forms show the same sums the scheduler uses.

export type Plan = {
  /** Every day, every few days, or on chosen weekdays */
  mode: "daily" | "every" | "weekdays";
  /** Posts on a posting day: 1 to 3 */
  perDay: number;
  /** "every": days between posts, 2 to 30 */
  every: number;
  /** "weekdays": 0 = Sunday */
  weekdays: number[];
  /** The day "every" counts from, YYYY-MM-DD */
  anchor: string;
  /** Post types to rotate through */
  kinds: Kind[];
  /** Fixed local times, "HH:MM", one per post. Empty: Kite picks the best hours. */
  times: string[];
};

export const MAX_PER_DAY = 3;
export const DEFAULT_PLAN: Plan = { mode: "daily", perDay: 1, every: 4, weekdays: [1, 3, 5], anchor: "2026-01-01", kinds: ["document", "single", "poll", "carousel"], times: [] };

const int = (v: unknown, lo: number, hi: number, d: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && v !== null && v !== "" ? Math.min(hi, Math.max(lo, n)) : d;
};
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Makes any stored or submitted value a valid plan. */
export function cleanPlan(p: Partial<Plan> | null | undefined): Plan {
  const mode = p?.mode === "every" || p?.mode === "weekdays" ? p.mode : "daily";
  const perDay = mode === "every" ? 1 : int(p?.perDay, 1, MAX_PER_DAY, 1);
  const weekdays = [...new Set((p?.weekdays ?? DEFAULT_PLAN.weekdays).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
  const kinds = KIND_IDS.filter((k) => (p?.kinds ?? DEFAULT_PLAN.kinds).includes(k)).filter(isKind);
  const times = [...new Set((p?.times ?? []).filter((t) => TIME.test(t)))].sort().slice(0, perDay);
  return {
    mode, perDay, every: int(p?.every, 2, 30, 4),
    weekdays: weekdays.length ? weekdays : DEFAULT_PLAN.weekdays,
    anchor: /^\d{4}-\d{2}-\d{2}$/.test(p?.anchor ?? "") ? p!.anchor! : DEFAULT_PLAN.anchor,
    kinds: kinds.length ? kinds : ["single"],
    // Fewer times than posts would leave a post without a time, so then the times are chosen automatically.
    times: times.length === perDay ? times : [],
  };
}

const dayNumber = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();

export function isPostingDay(p: Plan, day: string): boolean {
  if (p.mode === "daily") return true;
  if (p.mode === "weekdays") return p.weekdays.includes(weekdayOf(day));
  const n = dayNumber(day) - dayNumber(p.anchor);
  return n >= 0 && n % p.every === 0;
}

/** Posts planned in the `days` days from `from`. */
export const postsIn = (p: Plan, from: string, days: number) => Array.from({ length: days }, (_, i) => addDays(from, i)).filter((d) => isPostingDay(p, d)).length * p.perDay;
export const averageCredits = (p: Plan, platforms = 1) => p.kinds.reduce((s, k) => s + creditsFor(k, platforms), 0) / p.kinds.length;
export function monthly(p: Plan, platforms = 1) {
  const days = p.mode === "daily" ? 30 : p.mode === "weekdays" ? (p.weekdays.length * 30) / 7 : 30 / p.every;
  const posts = days * p.perDay;
  return { posts: Math.round(posts), credits: Math.round(posts * averageCredits(p, platforms)) };
}

/** How far a number of credits goes on this plan. */
export function runway(credits: number, p: Plan, platforms = 1): { posts: number; days: number } {
  const perDay = p.mode === "daily" ? p.perDay : p.mode === "weekdays" ? (p.weekdays.length * p.perDay) / 7 : 1 / p.every;
  const posts = Math.floor(credits / averageCredits(p, platforms));
  return { posts, days: Math.floor(posts / perDay) };
}
/** The smallest pack that covers a month of this plan, or the largest one. */
export const packFor = (p: Plan, platforms = 1): PackId => PACK_IDS.find((id) => runway(PACKS[id].credits, p, platforms).days >= 30) ?? PACK_IDS[PACK_IDS.length - 1];

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export function describePlan(p: Plan): string {
  const n = p.perDay === 1 ? "1 post" : `${p.perDay} posts`;
  if (p.mode === "daily") return `${n} a day`;
  if (p.mode === "every") return `1 post every ${p.every} days`;
  return `${n} on ${p.weekdays.map((d) => DAY_NAMES[d]).join(", ")}`;
}

/**
 * Which type comes next. Never the same twice in a row when there is a choice. Once enough posts have engagement
 * numbers, 2 of 3 posts use the types this audience responds to best; the rest keep trying the others.
 */
export function nextKind(allowed: Kind[], past: { kind: Kind; score: number | null }[], affordable: (k: Kind) => boolean, roll: number): Kind | null {
  const can = allowed.filter(affordable);
  if (!can.length) return null;
  const fresh = can.filter((k) => k !== past[0]?.kind);
  const pool = fresh.length ? fresh : can;
  const measured = past.filter((p) => p.score !== null);
  if (measured.length >= 10 && roll < 0.67) {
    const mean = (k: Kind) => {
      const s = measured.filter((p) => p.kind === k).map((p) => p.score as number);
      return s.length >= 2 ? s.reduce((a, b) => a + b, 0) / s.length : -1;
    };
    const best = [...pool].sort((a, b) => mean(b) - mean(a))[0];
    if (mean(best) > 0) return best;
  }
  // Otherwise the type that has rested longest.
  const rest = (k: Kind) => {
    const i = past.findIndex((p) => p.kind === k);
    return i < 0 ? Infinity : i;
  };
  return pool.reduce((a, b) => (rest(b) > rest(a) ? b : a));
}
