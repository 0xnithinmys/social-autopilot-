export function fmtTime(d: Date | string | null | undefined, timeZone: string): string {
  if (!d) return "-";
  return new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(d));
}

export function daysUntil(d: Date | null | undefined): number | null {
  return d ? Math.round((new Date(d).getTime() - Date.now()) / 86_400_000) : null;
}

export function metricsLine(m: Record<string, number> | null | undefined): string {
  if (!m) return "-";
  const parts: string[] = [];
  const seen = m.impressions ?? m.reach;
  if (seen !== undefined) parts.push(`${seen.toLocaleString()} ${m.impressions !== undefined ? "views" : "reach"}`);
  if (m.likes !== undefined) parts.push(`${m.likes} likes`);
  if (m.comments !== undefined) parts.push(`${m.comments} comments`);
  if (m.shares) parts.push(`${m.shares} shares`);
  if (m.saves) parts.push(`${m.saves} saves`);
  if (m.clicks) parts.push(`${m.clicks} clicks`);
  return parts.join(" · ") || "-";
}

export const PLATFORM_LABEL = { linkedin: "LinkedIn", instagram: "Instagram", threads: "Threads", x: "X" } as const;
