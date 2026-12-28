import "server-only";
import { type Account, getAccount, saveAccount, secondsFromNow } from "../accounts";
import { appUrl, env, envOr } from "../env";

// Instagram API with Unified Login, the only one Meta gives new apps since autumn 2026. The customer signs in with Instagram or
// Facebook and picks a business portfolio and an Instagram Business or Creator account. No Facebook Page is needed.
// What Kite asks for is not set here but in the login configuration at Meta (INSTAGRAM_CONFIG_ID).
// The *_BASE overrides exist only for automated tests against a mock server. Leave them unset in production.
const AUTH_URL = () => `${envOr("INSTAGRAM_OAUTH_BASE", "https://www.facebook.com/dialog")}/oauth`;
const GRAPH_BASE = () => envOr("INSTAGRAM_GRAPH_BASE", "https://graph.facebook.com");

const version = () => envOr("INSTAGRAM_GRAPH_VERSION", "v27.0");
export const redirectUri = () => `${appUrl()}/api/auth/instagram/callback`;

async function json<T>(res: Response, what: string): Promise<T> {
  const text = await res.text();
  if (!res.ok) throw new Error(`Instagram ${what} failed (${res.status}): ${text.slice(0, 500)}`);
  return JSON.parse(text) as T;
}

export function authorizeUrl(state: string): string {
  const u = new URL(AUTH_URL());
  u.searchParams.set("client_id", env("META_APP_ID"));
  u.searchParams.set("config_id", env("INSTAGRAM_CONFIG_ID"));
  u.searchParams.set("redirect_uri", redirectUri());
  u.searchParams.set("response_type", "code");
  // Always offers both Instagram and Facebook, also to people who are signed in to Facebook.
  u.searchParams.set("prompt", "login");
  u.searchParams.set("state", state);
  return u.toString();
}

export type Choice = { id: string; username: string };

export async function completeAuth(code: string): Promise<void> {
  const graph = async <T>(path: string, params: Record<string, string>, what: string) => json<T>(await fetch(`${GRAPH_BASE()}/${version()}/${path}?${new URLSearchParams(params)}`), what);
  // The access belongs to the customer's business portfolio, so it stays when the person who signed in leaves.
  const t = await graph<{ access_token: string; expires_in?: number }>("oauth/access_token", { client_id: env("META_APP_ID"), client_secret: env("META_APP_SECRET"), redirect_uri: redirectUri(), code }, "sign-in");
  const access_token = t.access_token;
  const { data = [] } = await graph<{ data?: Choice[] }>("me/assigned_instagram_accounts", { fields: "id,username", access_token }, "accounts");
  const accounts = data.map(({ id, username }) => ({ id, username }));
  if (!accounts.length) throw new Error("No Instagram account was shared. Connect again and choose your Instagram Business or Creator account.");
  const me = await graph<{ client_business_id?: string }>("me", { fields: "client_business_id", access_token }, "business").catch(() => null);
  // Connecting again keeps the account that was chosen before.
  const before = (await getAccount("instagram"))?.accountId;
  const use = accounts.find((x) => x.id === before) ?? accounts[0];
  await saveAccount({
    platform: "instagram", accountId: use.id, accountName: `@${use.username}`, accessToken: access_token, refreshToken: null,
    expiresAt: secondsFromNow(t.expires_in), refreshExpiresAt: null, meta: { accounts, businessId: me?.client_business_id ?? null },
  });
}

/** One sign-in can share several Instagram accounts. Kite posts as one of them. */
export async function selectAccount(id: string): Promise<void> {
  const a = await getAccount("instagram");
  const use = (a?.meta.accounts as Choice[] | undefined)?.find((x) => x.id === id);
  if (a && use) await saveAccount({ ...a, accountId: use.id, accountName: `@${use.username}` });
}

/** The configuration at Meta gives access without an end date. If it is ever set to 60 days, the customer signs in again. */
export async function refreshIfNeeded(a: Account, withinDays = 10): Promise<"ok" | "needs-reconnect"> {
  return !a.expiresAt || a.expiresAt.getTime() - Date.now() > withinDays * 86_400_000 ? "ok" : "needs-reconnect";
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Instagram downloads and processes a picture in its own time. */
async function processed(a: Account, id: string): Promise<void> {
  for (let i = 0; i < 20; i++) {
    const s = await json<{ status_code?: string; status?: string }>(
      await fetch(`${GRAPH_BASE()}/${version()}/${id}?${new URLSearchParams({ fields: "status_code,status", access_token: a.accessToken })}`),
      "media status",
    );
    if (s.status_code === "FINISHED") return;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error(`Instagram could not process the image: ${s.status ?? s.status_code}`);
    await sleep(3000);
  }
  throw new Error("Instagram is still processing the image. Kite tries again soon.");
}

/** The most pictures Kite puts in one post. */
export const MAX_IMAGES = 10;

/** Publishes one image, or several to swipe through. The addresses must be public JPEGs that Instagram can fetch. */
export async function publish(a: Account, caption: string, imageUrls: string[], altText: string): Promise<{ id: string; url: string }> {
  if (!imageUrls.length) throw new Error("Instagram posts need an image.");
  if (!imageUrls.every((u) => u.startsWith("https://"))) throw new Error("Instagram can only fetch pictures from a public https address. This works once Kite is online.");
  const base = `${GRAPH_BASE()}/${version()}/${a.accountId}`;
  const container = async (fields: Record<string, string>, alt = "") => {
    const create = (more: Record<string, string>) =>
      fetch(`${base}/media`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ ...fields, ...more, access_token: a.accessToken }),
      });
    let res = await create(alt ? { alt_text: alt.slice(0, 1000) } : {});
    // Alt text is sent when the API version accepts it; otherwise the post goes out without it.
    if (alt && res.status === 400 && /alt_text/i.test(await res.clone().text())) res = await create({});
    const { id } = await json<{ id: string }>(res, "create media");
    await processed(a, id);
    return id;
  };
  let creation: string;
  if (imageUrls.length === 1) creation = await container({ image_url: imageUrls[0], caption }, altText);
  else {
    const children: string[] = [];
    for (const [i, u] of imageUrls.slice(0, MAX_IMAGES).entries()) children.push(await container({ image_url: u, is_carousel_item: "true" }, i ? "" : altText));
    creation = await container({ media_type: "CAROUSEL", children: children.join(","), caption });
  }

  const published = await json<{ id: string }>(
    await fetch(`${base}/media_publish`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ creation_id: creation, access_token: a.accessToken }),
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
