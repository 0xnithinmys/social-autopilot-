import "server-only";
import { type Account, saveAccount, secondsFromNow } from "../accounts";
import { appUrl, env, envOr } from "../env";

// Instagram API with Instagram Login: needs an Instagram Business or Creator account (no Facebook Page required)
// and a Meta app approved for instagram_business_content_publish.
// The *_BASE overrides exist only for automated tests against a mock server. Leave them unset in production.
const AUTH_URL = () => `${envOr("INSTAGRAM_OAUTH_BASE", "https://www.instagram.com/oauth")}/authorize`;
const SHORT_TOKEN_URL = () => `${envOr("INSTAGRAM_TOKEN_BASE", "https://api.instagram.com/oauth")}/access_token`;
const GRAPH_BASE = () => envOr("INSTAGRAM_GRAPH_BASE", "https://graph.instagram.com");
const SCOPES = ["instagram_business_basic", "instagram_business_content_publish", "instagram_business_manage_insights"];

const version = () => envOr("INSTAGRAM_GRAPH_VERSION", "v23.0");
export const redirectUri = () => `${appUrl()}/api/auth/instagram/callback`;

async function json<T>(res: Response, what: string): Promise<T> {
  const text = await res.text();
  if (!res.ok) throw new Error(`Instagram ${what} failed (${res.status}): ${text.slice(0, 500)}`);
  return JSON.parse(text) as T;
}

export function authorizeUrl(state: string): string {
  const u = new URL(AUTH_URL());
  u.searchParams.set("client_id", env("INSTAGRAM_APP_ID"));
  u.searchParams.set("redirect_uri", redirectUri());
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", SCOPES.join(","));
  u.searchParams.set("state", state);
  return u.toString();
}

export async function completeAuth(code: string): Promise<void> {
  // 1. Code -> short-lived token (1 hour)
  const short = await json<{ access_token?: string; data?: { access_token: string }[] }>(
    await fetch(SHORT_TOKEN_URL(), {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: env("INSTAGRAM_APP_ID"),
        client_secret: env("INSTAGRAM_APP_SECRET"),
        grant_type: "authorization_code",
        redirect_uri: redirectUri(),
        code: code.replace(/#_$/, ""),
      }),
    }),
    "token exchange",
  );
  const shortToken = short.access_token ?? short.data?.[0]?.access_token;
  if (!shortToken) throw new Error("Instagram returned no access token.");

  // 2. Short-lived -> long-lived token (60 days, refreshable)
  const long = await json<{ access_token: string; expires_in: number }>(
    await fetch(`${GRAPH_BASE()}/access_token?${new URLSearchParams({ grant_type: "ig_exchange_token", client_secret: env("INSTAGRAM_APP_SECRET"), access_token: shortToken })}`),
    "long-lived token",
  );

  // 3. The professional account the token belongs to
  const me = await json<{ user_id: string; username: string; account_type?: string }>(
    await fetch(`${GRAPH_BASE()}/${version()}/me?${new URLSearchParams({ fields: "user_id,username,account_type", access_token: long.access_token })}`),
    "profile",
  );

  await saveAccount({
    platform: "instagram",
    accountId: me.user_id,
    accountName: `@${me.username}`,
    accessToken: long.access_token,
    refreshToken: null,
    expiresAt: secondsFromNow(long.expires_in),
    refreshExpiresAt: null,
    meta: { accountType: me.account_type ?? null },
  });
}

/** Long-lived tokens last 60 days and can be refreshed once they are at least a day old. */
export async function refreshIfNeeded(a: Account, withinDays = 10): Promise<"ok" | "refreshed"> {
  if (!a.expiresAt || a.expiresAt.getTime() - Date.now() > withinDays * 86_400_000) return "ok";
  const t = await json<{ access_token: string; expires_in: number }>(
    await fetch(`${GRAPH_BASE()}/refresh_access_token?${new URLSearchParams({ grant_type: "ig_refresh_token", access_token: a.accessToken })}`),
    "token refresh",
  );
  await saveAccount({ ...a, accessToken: t.access_token, expiresAt: secondsFromNow(t.expires_in) });
  return "refreshed";
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Publishes a single-image post. imageUrl must be a public JPEG URL Instagram can fetch. */
export async function publish(a: Account, caption: string, imageUrl: string, altText: string): Promise<{ id: string; url: string }> {
  const base = `${GRAPH_BASE()}/${version()}/${a.accountId}`;
  const create = (withAlt: boolean) =>
    fetch(`${base}/media`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        image_url: imageUrl,
        caption,
        ...(withAlt && altText ? { alt_text: altText.slice(0, 1000) } : {}),
        access_token: a.accessToken,
      }),
    });
  // Alt text is sent when the API version accepts it; otherwise the post goes out without it.
  let first = await create(true);
  if (first.status === 400 && /alt_text/i.test(await first.clone().text())) first = await create(false);
  const container = await json<{ id: string }>(first, "create media");

  // Instagram downloads and processes the image asynchronously.
  for (let i = 0; i < 20; i++) {
    const s = await json<{ status_code?: string; status?: string }>(
      await fetch(`${GRAPH_BASE()}/${version()}/${container.id}?${new URLSearchParams({ fields: "status_code,status", access_token: a.accessToken })}`),
      "media status",
    );
    if (s.status_code === "FINISHED") break;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error(`Instagram could not process the image: ${s.status ?? s.status_code}`);
    await sleep(3000);
  }

  const published = await json<{ id: string }>(
    await fetch(`${base}/media_publish`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ creation_id: container.id, access_token: a.accessToken }),
    }),
    "publish",
  );
  let url = "";
  try {
    const p = await json<{ permalink?: string }>(
      await fetch(`${GRAPH_BASE()}/${version()}/${published.id}?${new URLSearchParams({ fields: "permalink", access_token: a.accessToken })}`),
      "permalink",
    );
    url = p.permalink ?? "";
  } catch {
    /* the post is live even if the permalink lookup fails */
  }
  return { id: published.id, url };
}

export async function postMetrics(a: Account, mediaId: string): Promise<Record<string, number> | null> {
  const res = await fetch(
    `${GRAPH_BASE()}/${version()}/${mediaId}/insights?${new URLSearchParams({ metric: "reach,likes,comments,shares,saved", access_token: a.accessToken })}`,
  );
  if (!res.ok) return null;
  const data = (await res.json()) as { data?: { name: string; values?: { value: number }[]; total_value?: { value: number } }[] };
  const out: Record<string, number> = {};
  for (const m of data.data ?? []) out[m.name === "saved" ? "saves" : m.name] = m.total_value?.value ?? m.values?.[0]?.value ?? 0;
  return Object.keys(out).length ? out : null;
}
