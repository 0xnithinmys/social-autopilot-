import "server-only";
import { type Platform, PLATFORMS } from "./types";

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
export function platformConfigured(platform: Platform): boolean {
  const keys: Record<Platform, string[]> = {
    linkedin: ["LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET"],
    instagram: ["META_APP_ID", "META_APP_SECRET", "INSTAGRAM_CONFIG_ID"],
    threads: ["THREADS_APP_ID", "THREADS_APP_SECRET"],
    x: ["X_CLIENT_ID", "X_CLIENT_SECRET"],
  };
  return keys[platform].every((k) => process.env[k]?.trim());
}

/** Posting as a company page needs LinkedIn's approval (Community Management API). Until then it is shown as coming soon. */
export const linkedInPagesOpen = () => process.env.LINKEDIN_PAGES?.trim() === "1";

/** Platforms customers can use. LinkedIn only at launch; add "instagram", "threads" and "x" to PLATFORMS to open them. */
export function activePlatforms(): Platform[] {
  const want = envOr("PLATFORMS", "linkedin").toLowerCase().split(/[,\s]+/);
  const on = PLATFORMS.filter((p) => want.includes(p));
  return on.length ? on : ["linkedin"];
}

/** Built, but not open to customers yet: shown as coming soon. */
export const upcomingPlatforms = (): Platform[] => PLATFORMS.filter((p) => !activePlatforms().includes(p));

/** GST added on top of the pack prices, in percent. 0 until the business charges GST. */
export const gstPercent = () => Math.min(28, Math.max(0, Number(process.env.GST_PERCENT) || 0));
