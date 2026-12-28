import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { type Account, saveAccount, secondsFromNow } from "../accounts";
import { q } from "../db";
import { appUrl, env, envOr } from "../env";

// Threads API (developers.facebook.com/documentation/threads). Free. The app has its own Threads app ID and secret at Meta.
// The *_BASE overrides exist only for automated tests against a mock server. Leave them unset in production.
const AUTH_URL = () => `${envOr("THREADS_OAUTH_BASE", "https://threads.com/oauth")}/authorize`;
const HOST = () => envOr("THREADS_GRAPH_BASE", "https://graph.threads.com");
const API = () => `${HOST()}/v1.0`;
const SCOPES = ["threads_basic", "threads_content_publish", "threads_manage_insights", "threads_delete"];
export const redirectUri = () => `${appUrl()}/api/auth/threads/callback`;

async function json<T>(res: Response, what: string): Promise<T> {
  const text = await res.text();
  if (!res.ok) throw new Error(`Threads ${what} failed (${res.status}): ${text.slice(0, 500)}`);
  return JSON.parse(text) as T;
}
const get = async <T>(url: string, params: Record<string, string>, what: string) => json<T>(await fetch(`${url}?${new URLSearchParams(params)}`), what);
const post = (url: string, body: Record<string, string>) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body) });

export function authorizeUrl(state: string): string {
  const u = new URL(AUTH_URL());
  u.searchParams.set("client_id", env("THREADS_APP_ID"));
  u.searchParams.set("redirect_uri", redirectUri());
  u.searchParams.set("scope", SCOPES.join(","));
  u.searchParams.set("response_type", "code");
  u.searchParams.set("state", state);
  return u.toString();
}

export async function completeAuth(code: string): Promise<void> {
  const short = await json<{ access_token: string }>(
    await post(`${HOST()}/oauth/access_token`, {
      client_id: env("THREADS_APP_ID"), client_secret: env("THREADS_APP_SECRET"), grant_type: "authorization_code", redirect_uri: redirectUri(), code: code.replace(/#_$/, ""),
    }),
    "sign-in",
  );
  const long = await get<{ access_token: string; expires_in: number }>(`${HOST()}/access_token`, { grant_type: "th_exchange_token", client_secret: env("THREADS_APP_SECRET"), access_token: short.access_token }, "long-lived access");
  // The user ID of the first answer is a number too large for JavaScript. This one is text.
  const me = await get<{ id: string; username: string }>(`${API()}/me`, { fields: "id,username", access_token: long.access_token }, "profile");
  await saveAccount({
    platform: "threads", accountId: me.id, accountName: `@${me.username}`, accessToken: long.access_token, refreshToken: null,
    expiresAt: secondsFromNow(long.expires_in), refreshExpiresAt: null, meta: {},
  });
}

/** Access lasts 60 days and can be renewed once it is a day old. */
export async function refreshIfNeeded(a: Account, withinDays = 10): Promise<"ok" | "refreshed"> {
  if (!a.expiresAt || a.expiresAt.getTime() - Date.now() > withinDays * 86_400_000) return "ok";
  const t = await get<{ access_token: string; expires_in: number }>(`${HOST()}/refresh_access_token`, { grant_type: "th_refresh_token", access_token: a.accessToken }, "access renewal");
  await saveAccount({ ...a, accessToken: t.access_token, expiresAt: secondsFromNow(t.expires_in) });
  return "refreshed";
}

/** Threads fetches and processes a picture in its own time. */
async function processed(a: Account, id: string): Promise<void> {
  for (let i = 0; i < 20; i++) {
    const s = await get<{ status?: string; error_message?: string }>(`${API()}/${id}`, { fields: "status,error_message", access_token: a.accessToken }, "media status");
    if (s.status === "FINISHED") return;
    if (s.status === "ERROR" || s.status === "EXPIRED") throw new Error(`Threads could not process the post: ${s.error_message ?? s.status}`);
    await new Promise((ok) => setTimeout(ok, 3000));
  }
  throw new Error("Threads is still processing the post. Kite tries again soon.");
}

/** The most pictures Threads takes in one post. */
export const MAX_IMAGES = 20;

/** Publishes words, a poll, one picture, or several to swipe through. Threads fetches the pictures from their public addresses. */
export async function publish(a: Account, p: { text: string; imageUrls: string[]; alt: string; poll: { options: string[] } | null }): Promise<{ id: string; url: string }> {
  const urls = p.poll ? [] : p.imageUrls.slice(0, MAX_IMAGES);
  if (!urls.every((u) => u.startsWith("https://"))) throw new Error("Threads can only fetch pictures from a public https address. This works once Kite is online.");
  const container = async (fields: Record<string, string>) => {
    const { id } = await json<{ id: string }>(await post(`${API()}/${a.accountId}/threads`, { ...fields, access_token: a.accessToken }), "create post");
    await processed(a, id);
    return id;
  };
  const alt: Record<string, string> = p.alt ? { alt_text: p.alt.slice(0, 1000) } : {};
  let creation: string;
  if (urls.length > 1) {
    const children: string[] = [];
    for (const [i, u] of urls.entries()) children.push(await container({ media_type: "IMAGE", image_url: u, is_carousel_item: "true", ...(i ? {} : alt) }));
    creation = await container({ media_type: "CAROUSEL", children: children.join(","), text: p.text });
  } else if (urls.length) creation = await container({ media_type: "IMAGE", image_url: urls[0], text: p.text, ...alt });
  else {
    const answers = (p.poll?.options ?? []).slice(0, 4).map((o, i) => [`option_${"abcd"[i]}`, o.slice(0, 25)]);
    creation = await container({ media_type: "TEXT", text: p.text, ...(answers.length ? { poll_attachment: JSON.stringify(Object.fromEntries(answers)) } : {}) });
  }
  const { id } = await json<{ id: string }>(await post(`${API()}/${a.accountId}/threads_publish`, { creation_id: creation, access_token: a.accessToken }), "publish");
  // The post is live even if its address cannot be read.
  const link = await get<{ permalink?: string }>(`${API()}/${id}`, { fields: "permalink", access_token: a.accessToken }, "address").catch(() => null);
  return { id, url: link?.permalink ?? "" };
}

export async function deletePublished(a: Account, id: string): Promise<void> {
  const res = await fetch(`${API()}/${id}?${new URLSearchParams({ access_token: a.accessToken })}`, { method: "DELETE" });
  if (!res.ok && res.status !== 404) throw new Error(`Threads delete failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
}

export async function postMetrics(a: Account, id: string): Promise<Record<string, number> | null> {
  const r = await get<{ data?: { name: string; values?: { value: number }[] }[] }>(`${API()}/${id}/insights`, { metric: "views,likes,replies,reposts,quotes,shares", access_token: a.accessToken }, "numbers");
  const m = Object.fromEntries((r.data ?? []).map((x) => [x.name, x.values?.[0]?.value ?? 0]));
  if (!Object.keys(m).length) return null;
  return { impressions: m.views ?? 0, likes: m.likes ?? 0, comments: m.replies ?? 0, shares: (m.reposts ?? 0) + (m.quotes ?? 0) + (m.shares ?? 0) };
}

/** Meta signs what it sends to the uninstall and delete addresses with the Threads app secret. Returns the Threads user it is about. */
export function signedUser(signed: string): string | null {
  const [sig, payload] = signed.split(".");
  if (!sig || !payload) return null;
  const [got, want] = [Buffer.from(sig, "base64url"), createHmac("sha256", env("THREADS_APP_SECRET")).update(payload).digest()];
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    // A long ID written as a number would lose its last digits.
    const text = Buffer.from(payload, "base64url").toString("utf8").replace(/("user_id"\s*:\s*)(\d+)/, '$1"$2"');
    const id = (JSON.parse(text) as { user_id?: string }).user_id;
    return id && /^\d+$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** Removes the connection in every workspace that uses this Threads user. With `everything`, also what Threads told us about their posts. */
export async function forgetUser(userId: string, everything: boolean): Promise<void> {
  if (everything)
    await q("UPDATE posts SET metrics = NULL, external_id = NULL, external_url = NULL WHERE platform = 'threads' AND workspace_id IN (SELECT workspace_id FROM accounts WHERE platform = 'threads' AND account_id = $1)", [userId]);
  await q("DELETE FROM accounts WHERE platform = 'threads' AND account_id = $1", [userId]);
}
