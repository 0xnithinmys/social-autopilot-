import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { type Account, byHand, getAccount, saveAccount } from "../accounts";
import { withLock } from "../db";
import { appUrl, env, envOr } from "../env";
import { wid } from "../tenant";

// X (Twitter) API v2, signed in with OAuth 2.0 and PKCE. X charges the owner of the app for every request:
// about $0.015 for a post and $0.20 for one with a link (docs.x.com, December 2026).
// The *_BASE overrides exist only for automated tests against a mock server. Leave them unset in production.
const AUTH_URL = () => `${envOr("X_OAUTH_BASE", "https://x.com/i/oauth2")}/authorize`;
const API = () => `${envOr("X_API_BASE", "https://api.x.com")}/2`;
const SCOPES = ["tweet.read", "tweet.write", "users.read", "media", "offline.access"];
export const redirectUri = () => `${appUrl()}/api/auth/x/callback`;

async function json<T>(res: Response, what: string): Promise<T> {
  const text = await res.text();
  if (!res.ok) throw new Error(`X ${what} failed (${res.status}): ${text.slice(0, 500)}`);
  return JSON.parse(text) as T;
}

/** The secret half of PKCE. It is kept with the sign-in state until X sends the customer back. */
export const newVerifier = () => randomBytes(48).toString("base64url");

export function authorizeUrl(state: string, verifier: string): string {
  const u = new URL(AUTH_URL());
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", env("X_CLIENT_ID"));
  u.searchParams.set("redirect_uri", redirectUri());
  u.searchParams.set("scope", SCOPES.join(" "));
  u.searchParams.set("state", state);
  u.searchParams.set("code_challenge", createHash("sha256").update(verifier).digest("base64url"));
  u.searchParams.set("code_challenge_method", "S256");
  return u.toString();
}

type Token = { access_token: string; expires_in: number; refresh_token?: string };
const tokenRequest = (body: Record<string, string>) =>
  fetch(`${API()}/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: `Basic ${Buffer.from(`${env("X_CLIENT_ID")}:${env("X_CLIENT_SECRET")}`).toString("base64")}` },
    body: new URLSearchParams(body),
  });
const until = (t: Token) => Date.now() + t.expires_in * 1000;

export async function completeAuth(code: string, verifier: string | null): Promise<void> {
  if (!verifier) throw new Error("The X sign-in was not started here. Try again.");
  const t = await json<Token>(await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri(), code_verifier: verifier }), "sign-in");
  const me = await json<{ data: { id: string; username: string } }>(await fetch(`${API()}/users/me`, { headers: { Authorization: `Bearer ${t.access_token}` } }), "profile");
  await saveAccount({
    platform: "x", accountId: me.data.id, accountName: `@${me.data.username}`, accessToken: t.access_token, refreshToken: t.refresh_token ?? null,
    // The two-hour access renews by itself, so it is not an end date the customer should see.
    expiresAt: null, refreshExpiresAt: null, meta: { tokenUntil: until(t) },
  });
}

const SIGN_IN = "X needs a new sign-in. Connect it again in Settings.";
const tokenUntil = (a: Account) => Number(a.meta.tokenUntil) || 0;
const good = (a: Account) => tokenUntil(a) > Date.now() + 2 * 60_000;

async function renew(a: Account): Promise<Account> {
  const res = a.refreshToken ? await tokenRequest({ grant_type: "refresh_token", refresh_token: a.refreshToken }) : null;
  if (!res || res.status === 400) {
    // The customer took the access back, or it was unused for too long. Everywhere in Kite an end date in the past asks for a new sign-in.
    await saveAccount({ ...a, expiresAt: new Date(Date.now() - 2 * 86_400_000) });
    throw new Error(SIGN_IN);
  }
  const t = await json<Token>(res, "access renewal");
  const next = { ...a, accessToken: t.access_token, refreshToken: t.refresh_token ?? a.refreshToken, meta: { ...a.meta, tokenUntil: until(t) } };
  await saveAccount(next);
  return next;
}

/** An account whose access works now. A renewal key works only once, so two runs never renew at the same time. */
async function ready(a: Account): Promise<Account> {
  if (byHand(a)) throw new Error("Kite cannot post on this X account by itself. Open the post and press Post on X.");
  if (a.expiresAt) throw new Error(SIGN_IN);
  if (good(a)) return a;
  for (let i = 0; i < 20; i++) {
    const r = await withLock(`x-access:${wid()}`, async () => {
      const now = await getAccount("x");
      if (!now) throw new Error("X is not connected.");
      if (now.expiresAt) throw new Error(SIGN_IN);
      return good(now) ? now : renew(now);
    });
    if (r) return r;
    await new Promise((ok) => setTimeout(ok, 1000));
  }
  throw new Error("X access is being renewed. Kite tries again soon.");
}

/** Access is renewed when a post goes out. An account that posts nothing is renewed once a month, so it does not lapse. */
export async function refreshIfNeeded(a: Account): Promise<"ok" | "refreshed"> {
  if (byHand(a) || a.expiresAt || tokenUntil(a) > Date.now() - 30 * 86_400_000) return "ok";
  await ready(a);
  return "refreshed";
}

export async function publish(account: Account, post: { text: string; images: Buffer[]; alt: string; poll: { options: string[] } | null }): Promise<{ id: string; url: string }> {
  const a = await ready(account);
  const call = (path: string, body: unknown) =>
    fetch(`${API()}${path}`, { method: "POST", headers: { Authorization: `Bearer ${a.accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const ids: string[] = [];
  for (const image of post.poll ? [] : post.images) {
    const up = await json<{ data: { id: string } }>(await call("/media/upload", { media: image.toString("base64"), media_category: "tweet_image" }), "image upload");
    // Each description costs extra, so only the first picture gets one. The post goes out without it if X refuses.
    if (!ids.length && post.alt) await call("/media/metadata", { id: up.data.id, metadata: { alt_text: { text: post.alt.slice(0, 1000) } } }).catch(() => null);
    ids.push(up.data.id);
  }
  const made = await json<{ data: { id: string } }>(
    await call("/tweets", { text: post.text, ...(ids.length ? { media: { media_ids: ids } } : {}), ...(post.poll ? { poll: { options: post.poll.options.map((o) => o.slice(0, 25)), duration_minutes: 7 * 24 * 60 } } : {}) }),
    "post",
  );
  return { id: made.data.id, url: `https://x.com/${a.accountName.replace(/^@/, "")}/status/${made.data.id}` };
}

export async function deletePublished(account: Account, id: string): Promise<void> {
  const a = await ready(account);
  const res = await fetch(`${API()}/tweets/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${a.accessToken}` } });
  if (!res.ok && res.status !== 404) throw new Error(`X delete failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
}
