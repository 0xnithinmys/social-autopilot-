import "server-only";
import { q, q1 } from "./db";
import { cleanPlan, type Plan } from "./plan";
import { wid } from "./tenant";

export type Brand = {
  companyName: string;
  website: string;
  supportEmail: string;
  phone: string;
  /** One line under the logo on every image, e.g. "Microsoft CSP Partner" */
  tagline: string;
  /** Who the posts are for */
  audience: string;
  /** Markets / cities to anchor posts in */
  regions: string;
  /** How the brand sounds, in plain words */
  voice: string;
  /** What we sell. The writer rotates through these so every service gets airtime. */
  services: string[];
  /** Always-on hashtags (without #). The writer adds 1-3 topical ones. */
  hashtags: string[];
  /** Words and phrases the writer must never use (on top of the built-in AI-slop list). */
  bannedPhrases: string[];
  /** Claims the writer may state as fact about us. Nothing else about the company may be asserted. */
  facts: string[];
  /** Standing rules from the owner's feedback on earlier posts. The Writer, Designer and Art Director all follow them. */
  feedback: string[];
  /** accent: main colour, accent2 and accent3: the others, background: the dark ground, light: the light ground */
  colors: { background: string; surface: string; text: string; accent: string; accent2: string; accent3?: string; light?: string };
  /** Layouts the customer likes; the agent picks among them. Empty = automatic, all layouts. */
  layouts?: string[];
  /** Logo shown on dark backgrounds / light backgrounds. Paths under /public or https URLs. */
  logoOnDark: string;
  logoOnLight: string;
  /** IANA time zone the posting schedule runs in */
  timeZone: string;
};

/** A blank brand. Customers' own details come from onboarding; nothing here may name a real company. */
export const DEFAULT_BRAND: Brand = {
  companyName: "", website: "", supportEmail: "", phone: "", tagline: "", audience: "", regions: "India",
  voice: "Friendly expert: plain, specific and practical. Confident without hype. Short sentences. Explains what it means for the reader in money, time or peace of mind.",
  services: [], hashtags: [], bannedPhrases: [], feedback: [], facts: [],
  colors: { background: "#0b1f44", surface: "#123056", text: "#ffffff", accent: "#b5ffd7", accent2: "#bdeaff" },
  layouts: [], logoOnDark: "", logoOnLight: "", timeZone: "Asia/Kolkata",
};

export type Settings = { brand: Brand; plan: Plan; paused: boolean };

export async function getSettings(): Promise<Settings> {
  const row = await q1<{ brand: Partial<Brand>; plan: Partial<Plan>; paused: boolean }>("SELECT brand, plan, paused FROM workspaces WHERE id = $1", [wid()]);
  if (!row) throw new Error("This workspace no longer exists.");
  return { brand: { ...DEFAULT_BRAND, ...row.brand, colors: { ...DEFAULT_BRAND.colors, ...row.brand.colors } }, plan: cleanPlan(row.plan), paused: row.paused };
}
export const getBrand = async (): Promise<Brand> => (await getSettings()).brand;
export const saveBrand = (brand: Brand) => q("UPDATE workspaces SET brand = $2, updated_at = now() WHERE id = $1", [wid(), JSON.stringify(brand)]);
export const savePlan = (plan: Plan) => q("UPDATE workspaces SET plan = $2, updated_at = now() WHERE id = $1", [wid(), JSON.stringify(cleanPlan(plan))]);
export const setPaused = (paused: boolean) => q("UPDATE workspaces SET paused = $2, updated_at = now() WHERE id = $1", [wid(), paused]);

/** The owner's feedback rules as a prompt block, or nothing when there are none. */
export function feedbackRules(brand: Brand, heading = "Rules from the owner's feedback on earlier posts. These override everything above:") {
  const rules = (brand.feedback ?? []).map((f) => f.trim()).filter(Boolean);
  return rules.length ? `\n\n${heading}\n${rules.map((f) => `- ${f}`).join("\n")}` : "";
}
