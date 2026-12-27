import "server-only";

/** Reads a required environment variable. Throws a clear error at the point of use if it is missing. */
export function env(name: string): string {
  const v = process.env[name];
  if (!v || !v.trim()) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return v.trim();
}

export function envOr(name: string, fallback: string): string {
  const v = process.env[name];
  return v && v.trim() ? v.trim() : fallback;
}

/** Public base URL of this app, without a trailing slash. Used for OAuth redirects and public image links. */
export function appUrl(): string {
  return env("APP_URL").replace(/\/+$/, "");
}

/** Which platforms have app credentials configured (independent of whether an account is connected). */
export function platformConfigured(platform: "linkedin" | "instagram"): boolean {
  return platform === "linkedin"
    ? Boolean(process.env.LINKEDIN_CLIENT_ID && process.env.LINKEDIN_CLIENT_SECRET)
    : Boolean(process.env.INSTAGRAM_APP_ID && process.env.INSTAGRAM_APP_SECRET);
}

/** Posting as a company page needs LinkedIn's approval (Community Management API). Until then it is shown as coming soon. */
export const linkedInPagesOpen = () => process.env.LINKEDIN_PAGES?.trim() === "1";

/** Platforms customers can use. LinkedIn only at launch; add "instagram" to PLATFORMS to open it. */
export function activePlatforms(): ("linkedin" | "instagram")[] {
  const want = envOr("PLATFORMS", "linkedin").toLowerCase().split(/[,\s]+/);
  const on = (["linkedin", "instagram"] as const).filter((p) => want.includes(p));
  return on.length ? on : ["linkedin"];
}

/** GST added on top of the pack prices, in percent. 0 until the business charges GST. */
export const gstPercent = () => Math.min(28, Math.max(0, Number(process.env.GST_PERCENT) || 0));
