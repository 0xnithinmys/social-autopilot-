import "server-only";
import { type Account, getAccount, saveAccount, secondsFromNow } from "../accounts";
import { appUrl, env, envOr, linkedInPagesOpen } from "../env";
import { pdfFromJpegs } from "../pdf";
import type { Kind } from "../pricing";

// Two ways to post on LinkedIn:
//   "page":   as the company page. Needs the Community Management API product (LinkedIn reviews it) and a page admin.
//   "person": as the signed-in member's own profile. Needs the self-serve "Share on LinkedIn" and
//             "Sign In with LinkedIn using OpenID Connect" products. No engagement numbers in this mode.
// The *_BASE overrides exist only for automated tests against a mock server. Leave them unset in production.
const OAUTH = () => envOr("LINKEDIN_OAUTH_BASE", "https://www.linkedin.com/oauth/v2");
const AUTH_URL = () => `${OAUTH()}/authorization`;
const TOKEN_URL = () => `${OAUTH()}/accessToken`;
const API_BASE = () => envOr("LINKEDIN_API_BASE", "https://api.linkedin.com/rest");
const USERINFO_URL = () => API_BASE().replace(/\/rest\/?$/, "") + "/v2/userinfo";

export type LinkedInMode = "page" | "person";
const SCOPES: Record<LinkedInMode, string[]> = {
  page: ["r_organization_social", "w_organization_social", "rw_organization_admin"],
  person: ["openid", "profile", "w_member_social"],
};
export const parseMode = (v: unknown): LinkedInMode | null => (v === "person" || v === "page" ? v : null);
/** Default when nothing was chosen: LINKEDIN_POST_AS, else the member's own profile, which needs no LinkedIn review. */
export const defaultMode = (): LinkedInMode => (linkedInPagesOpen() ? parseMode(process.env.LINKEDIN_POST_AS?.trim()) : null) ?? "person";
export const isPersonal = (a: { accountId: string }) => a.accountId.startsWith("urn:li:person:");

export const redirectUri = () => `${appUrl()}/api/auth/linkedin/callback`;

/** LinkedIn API versions are monthly (YYYYMM) and each is supported for about a year. Defaults to two months ago. */
function apiVersion(): string {
  const fixed = process.env.LINKEDIN_API_VERSION?.trim();
  if (fixed) return fixed;
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - 2);
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function headers(token: string, json = true): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    "LinkedIn-Version": apiVersion(),
    "X-Restli-Protocol-Version": "2.0.0",
    ...(json ? { "Content-Type": "application/json" } : {}),
  };
}

async function check(res: Response, what: string): Promise<Response> {
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`LinkedIn ${what} failed (${res.status}): ${body.slice(0, 500)}`);
  }
  return res;
}

export function authorizeUrl(state: string, mode: LinkedInMode = defaultMode()): string {
  const u = new URL(AUTH_URL());
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", env("LINKEDIN_CLIENT_ID"));
  u.searchParams.set("redirect_uri", redirectUri());
  u.searchParams.set("state", state);
  u.searchParams.set("scope", SCOPES[mode].join(" "));
  return u.toString();
}

type TokenResponse = { access_token: string; expires_in: number; refresh_token?: string; refresh_token_expires_in?: number };

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(TOKEN_URL(), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...body, client_id: env("LINKEDIN_CLIENT_ID"), client_secret: env("LINKEDIN_CLIENT_SECRET") }),
  });
  await check(res, "token request");
  return res.json();
}

export type Org = { urn: string; name: string };

/** Pages the signed-in member administers. */
export async function adminOrganizations(token: string): Promise<Org[]> {
  const res = await check(
    await fetch(`${API_BASE()}/organizationAcls?q=roleAssignee&role=ADMINISTRATOR&state=APPROVED`, { headers: headers(token, false) }),
    "list pages",
  );
  const data = (await res.json()) as { elements?: { organization: string }[] };
  const urns = [...new Set((data.elements ?? []).map((e) => e.organization).filter(Boolean))];
  const orgs: Org[] = [];
  for (const urn of urns) {
    const id = urn.split(":").pop();
    try {
      const r = await check(await fetch(`${API_BASE()}/organizations/${id}`, { headers: headers(token, false) }), "read page");
      const o = (await r.json()) as { localizedName?: string };
      orgs.push({ urn, name: o.localizedName ?? urn });
    } catch {
      orgs.push({ urn, name: urn });
    }
  }
  return orgs;
}

/**
 * Completes OAuth and saves the token.
 * page: if the member admins several pages, the first is selected and the others offered.
 * person: posts go out as the member who signed in.
 */
export async function completeAuth(code: string, mode: LinkedInMode = defaultMode()): Promise<{ orgs: Org[] }> {
  const t = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri() });
  if (mode === "person") {
    const res = await check(await fetch(USERINFO_URL(), { headers: { Authorization: `Bearer ${t.access_token}` } }), "read profile");
    const me = (await res.json()) as { sub?: string; name?: string; given_name?: string; family_name?: string };
    if (!me.sub) throw new Error("LinkedIn did not return the member id. Add the 'Sign In with LinkedIn using OpenID Connect' product to the app.");
    await saveAccount({
      platform: "linkedin",
      accountId: `urn:li:person:${me.sub}`,
      accountName: me.name ?? ([me.given_name, me.family_name].filter(Boolean).join(" ") || "Your profile"),
      accessToken: t.access_token,
      refreshToken: t.refresh_token ?? null,
      expiresAt: secondsFromNow(t.expires_in),
      refreshExpiresAt: secondsFromNow(t.refresh_token_expires_in),
      meta: { mode: "person" },
    });
    return { orgs: [] };
  }
  const orgs = await adminOrganizations(t.access_token);
  if (!orgs.length) throw new Error("This LinkedIn member is not an admin of any company page.");
  const org = orgs[0];
  await saveAccount({
    platform: "linkedin",
    accountId: org.urn,
    accountName: org.name,
    accessToken: t.access_token,
    refreshToken: t.refresh_token ?? null,
    expiresAt: secondsFromNow(t.expires_in),
    refreshExpiresAt: secondsFromNow(t.refresh_token_expires_in),
    meta: { mode: "page", orgs },
  });
  return { orgs };
}

export async function selectOrganization(urn: string): Promise<void> {
  const a = await getAccount("linkedin");
  if (!a) throw new Error("LinkedIn is not connected.");
  const orgs = (a.meta.orgs as Org[] | undefined) ?? [];
  const org = orgs.find((o) => o.urn === urn);
  if (!org) throw new Error("That page is not in the list of pages you administer.");
  await saveAccount({ ...a, accountId: org.urn, accountName: org.name });
}

/** Refreshes the access token when LinkedIn issued a refresh token. Returns false if it cannot. */
export async function refreshIfNeeded(a: Account, withinDays = 7): Promise<"ok" | "refreshed" | "needs-reconnect"> {
  if (!a.expiresAt || a.expiresAt.getTime() - Date.now() > withinDays * 86_400_000) return "ok";
  if (!a.refreshToken) return "needs-reconnect";
  const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: a.refreshToken });
  await saveAccount({
    ...a,
    accessToken: t.access_token,
    refreshToken: t.refresh_token ?? a.refreshToken,
    expiresAt: secondsFromNow(t.expires_in),
    refreshExpiresAt: secondsFromNow(t.refresh_token_expires_in) ?? a.refreshExpiresAt,
  });
  return "refreshed";
}

/**
 * LinkedIn's post text is "little text": reserved characters must be escaped or the post is cut off.
 * Hashtags become {hashtag|\#|tag} so they stay clickable.
 */
export function toLittleText(text: string): string {
  const tags: string[] = [];
  const marked = text.replace(/(^|\s)#([\p{L}\p{N}_]+)/gu, (_m, pre: string, tag: string) => {
    tags.push(tag);
    return `${pre}\u0000${tags.length - 1}\u0000`;
  });
  const escaped = marked.replace(/[\\|{}@\[\]()<>#*_~]/g, (ch) => `\\${ch}`);
  return escaped.replace(/\u0000(\d+)\u0000/g, (_m, i: string) => `{hashtag|\\#|${tags[Number(i)]}}`);
}

async function uploadImage(token: string, owner: string, jpeg: Buffer): Promise<string> {
  const init = await check(
    await fetch(`${API_BASE()}/images?action=initializeUpload`, {
      method: "POST",
      headers: headers(token),
      body: JSON.stringify({ initializeUploadRequest: { owner } }),
    }),
    "image upload start",
  );
  const { value } = (await init.json()) as { value: { uploadUrl: string; image: string } };
  await check(
    await fetch(value.uploadUrl, { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "image/jpeg" }, body: new Uint8Array(jpeg) }),
    "image upload",
  );
  return value.image;
}

export type Outgoing = { text: string; kind: Kind; images: Buffer[]; /** A finished PDF to post as it is */ pdf?: Buffer; alt: string; title: string; poll: { question: string; options: string[] } | null };

/** Uploads a PDF and waits until LinkedIn has prepared its pages; a post made earlier would show nothing. */
async function uploadDocument(token: string, owner: string, pdf: Buffer): Promise<string> {
  const init = await check(
    await fetch(`${API_BASE()}/documents?action=initializeUpload`, { method: "POST", headers: headers(token), body: JSON.stringify({ initializeUploadRequest: { owner } }) }),
    "document upload start",
  );
  const { value } = (await init.json()) as { value: { uploadUrl: string; document: string } };
  await check(await fetch(value.uploadUrl, { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/pdf" }, body: new Uint8Array(pdf) }), "document upload");
  for (let i = 0; i < 30; i++) {
    const r = await fetch(`${API_BASE()}/documents/${encodeURIComponent(value.document)}`, { headers: headers(token, false) });
    const { status } = r.ok ? ((await r.json()) as { status?: string }) : { status: undefined };
    if (status === "AVAILABLE") return value.document;
    if (status === "PROCESSING_FAILED") throw new Error("LinkedIn could not process the document.");
    await new Promise((res) => setTimeout(res, 2000));
  }
  throw new Error("LinkedIn is still processing the document. Kite tries again soon.");
}

async function contentFor(a: Account, o: Outgoing): Promise<Record<string, unknown> | null> {
  if (o.kind === "poll" && o.poll)
    return { poll: { question: o.poll.question.slice(0, 140), options: o.poll.options.slice(0, 4).map((text) => ({ text: text.slice(0, 30) })), settings: { duration: "SEVEN_DAYS" } } };
  if (o.pdf) return { media: { id: await uploadDocument(a.accessToken, a.accountId, o.pdf), title: o.title.slice(0, 100) } };
  if (!o.images.length) return null;
  const altText = o.alt.slice(0, 4000);
  if (o.kind === "document" && o.images.length > 1) return { media: { id: await uploadDocument(a.accessToken, a.accountId, pdfFromJpegs(o.images, 1080, 1350)), title: o.title.slice(0, 100) } };
  if (o.kind === "carousel" && o.images.length > 1) {
    const images = [];
    for (const [i, jpeg] of o.images.entries()) images.push({ id: await uploadImage(a.accessToken, a.accountId, jpeg), altText: i ? `Page ${i + 1} of ${o.images.length}` : altText });
    return { multiImage: { images } };
  }
  return { media: { id: await uploadImage(a.accessToken, a.accountId, o.images[0]), altText } };
}

export async function publish(a: Account, o: Outgoing): Promise<{ id: string; url: string }> {
  const content = await contentFor(a, o);
  const res = await check(
    await fetch(`${API_BASE()}/posts`, {
      method: "POST",
      headers: headers(a.accessToken),
      body: JSON.stringify({
        author: a.accountId,
        commentary: toLittleText(o.text),
        visibility: "PUBLIC",
        distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
        ...(content ? { content } : {}),
        lifecycleState: "PUBLISHED",
        isReshareDisabledByAuthor: false,
      }),
    }),
    "create post",
  );
  const id = res.headers.get("x-restli-id") ?? res.headers.get("x-linkedin-id") ?? "";
  if (!id) throw new Error("LinkedIn accepted the post but returned no post id.");
  return { id, url: `https://www.linkedin.com/feed/update/${encodeURIComponent(id)}/` };
}

/** Deletes a published post from LinkedIn. A post that is already gone counts as deleted. */
export async function deletePublished(a: Account, postUrn: string): Promise<void> {
  const res = await fetch(`${API_BASE()}/posts/${encodeURIComponent(postUrn)}`, { method: "DELETE", headers: headers(a.accessToken, false) });
  if (res.status === 404 || res.status === 410) return;
  await check(res, "delete post");
}

/** Impressions, clicks and reactions for one post on the page. LinkedIn does not offer these for personal posts. */
export async function postMetrics(a: Account, postUrn: string): Promise<Record<string, number> | null> {
  if (isPersonal(a)) return null;
  const param = postUrn.includes(":ugcPost:") ? "ugcPosts" : "shares";
  const url =
    `${API_BASE()}/organizationalEntityShareStatistics?q=organizationalEntity&organizationalEntity=${encodeURIComponent(a.accountId)}` +
    `&${param}=List(${encodeURIComponent(postUrn)})`;
  const res = await fetch(url, { headers: headers(a.accessToken, false) });
  if (!res.ok) return null;
  const data = (await res.json()) as { elements?: { totalShareStatistics?: Record<string, number> }[] };
  const s = data.elements?.[0]?.totalShareStatistics;
  if (!s) return null;
  return {
    impressions: s.impressionCount ?? 0,
    likes: s.likeCount ?? 0,
    comments: s.commentCount ?? 0,
    shares: s.shareCount ?? 0,
    clicks: s.clickCount ?? 0,
  };
}

