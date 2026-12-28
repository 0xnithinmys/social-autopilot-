"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { deleteAccount } from "@/lib/accounts";
import { addPdf, getPdf, type Pdf } from "@/lib/documents";
import { changePassword, endSession, isAdmin, passwordProblem, requireUser, withUser } from "@/lib/auth";
import { forgetMethod } from "@/lib/billing";
import { type Brand, getSettings, saveBrand, savePlan, setPaused } from "@/lib/brand";
import { addCredits, balance } from "@/lib/credits";
import { q, q1 } from "@/lib/db";
import { fmtTime, PLATFORM_LABEL } from "@/lib/format";
import { allow } from "@/lib/limits";
import { errMsg, log } from "@/lib/log";
import { markSeen, type News, news, type Todo, todos } from "@/lib/notices";
import { addTopics, cleanUrl, makeTopics, saveLogo, tidyLogo } from "@/lib/onboard";
import { changeLayout, connectedPlatforms, deletePost, editPost, publishNow, replan, rewrite, schedulePost, skipPost, writeDraft, writeNext } from "@/lib/pipeline";
import { addPhoto, describePhotos, type Photo, removePhoto } from "@/lib/photos";
import { cleanPlan, describePlan, type Plan } from "@/lib/plan";
import { selectAccount as selectInstagram } from "@/lib/platforms/instagram";
import { selectOrganization } from "@/lib/platforms/linkedin";
import { creditsFor, isKind, type Kind, maxPhotos } from "@/lib/pricing";
import { localParts, zonedToUtc } from "@/lib/schedule";
import { isLayout } from "@/lib/studio/catalog";
import { inWorkspace, wid } from "@/lib/tenant";
import { type Platform, PLATFORMS } from "@/lib/types";
import { BODY_MAX, bodyLength, hasLink } from "@/lib/xtext";
import { byHand, getAccount, saveXHandle } from "@/lib/accounts";
import { activePlatforms, platformConfigured } from "@/lib/env";
import { markPosted } from "@/lib/pipeline";

export type ActionState = { ok?: string; error?: string } | null;
const isId = (x: unknown): x is string => typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x);
const SLOW: ActionState = { error: "That is a lot in a short time. Wait a while and try again." };

export async function togglePause(paused: boolean) {
  await withUser(async () => {
    await setPaused(paused);
    await log("info", paused ? "Posting paused" : "Posting switched on");
  });
  revalidatePath("/", "layout");
}

/** What the bell shows. Opening it marks everything as seen. */
export async function readNews(): Promise<{ todos: Todo[]; news: News[] }> {
  return withUser(async () => {
    const [t, n] = await Promise.all([todos(), news()]);
    await markSeen();
    return { todos: t, news: n };
  });
}

// ---------- making posts ----------

/** Why a post cannot be started right now, or null. Said here at once, because the writing itself runs in the background. */
async function cannotWrite(kind: Kind | null): Promise<ActionState> {
  if (!(await allow(`write:${wid()}`, 15, 60))) return SLOW;
  if (await q1("SELECT 1 FROM leases WHERE key = $1 AND until > now()", [`run:${wid()}`])) return { error: "Kite is already writing a post. Try again in a minute." };
  const { plan } = await getSettings();
  const n = Math.max(1, (await connectedPlatforms()).length);
  const need = kind ? creditsFor(kind, n) : Math.min(...plan.kinds.map((k) => creditsFor(k, n)));
  const have = await balance();
  return have < need ? { error: `This needs ${need} credits and you have ${have}.` } : null;
}

/** Writing takes a minute, longer than a request should, so it runs after the answer. The Overview page shows it live. */
function inBackground(work: () => Promise<unknown>) {
  after(() => work().catch((e) => console.error("[background]", errMsg(e))));
}

export async function writeNextPost(_prev: ActionState): Promise<ActionState> {
  return withUser(async (u) => {
    const no = await cannotWrite(null);
    if (no) return no;
    inBackground(async () => ((await hasAccount(u.workspaceId)) ? writeNext(u.workspaceId) : writeDraft(u.workspaceId, {})));
    return { ok: "Started. You can watch it here." };
  });
}
const hasAccount = async (ws: string) => !!(await q1("SELECT 1 FROM accounts WHERE workspace_id = $1", [ws]));

export async function createPost(_prev: ActionState, form: FormData): Promise<ActionState> {
  const r = await withUser(async (u): Promise<ActionState> => {
    const kind = form.get("kind");
    if (!isKind(kind)) return { error: "Choose a type of post." };
    const about = String(form.get("about") ?? "").replace(/\s+/g, " ").trim().slice(0, 400);
    const topicId = form.get("topicId");
    const layout = form.get("layout");
    const plain = form.get("plain") === "1" && kind !== "document";
    const photoIds = [...new Set(form.getAll("photoIds").filter(isId))].slice(0, maxPhotos(kind, plain));
    if (form.get("photos") === "mine" && !photoIds.length && maxPhotos(kind, plain)) return { error: "Choose at least one photo, or let Kite find one." };
    if (plain && kind === "carousel" && photoIds.length === 1) return { error: "Choose two or more photos, or make a Single image post." };
    const pdfId = form.get("pdfId");
    const ownPdf = kind === "document" && form.get("maker") === "me";
    if (ownPdf && !(isId(pdfId) && (await getPdf(pdfId)))) return { error: "Add your PDF first." };
    const no = await cannotWrite(kind);
    if (no) return no;
    inBackground(() => writeDraft(u.workspaceId, { kind, pdfId: ownPdf ? String(pdfId) : undefined, about: about || undefined, topicId: !about && isId(topicId) ? topicId : undefined, layout: isLayout(layout) ? layout : undefined, photoIds, plain }));
    return null;
  });
  if (r) return r;
  redirect("/?started=1");
}

export async function rewritePost(id: string, _prev: ActionState): Promise<ActionState> {
  const r = await withUser(async (u): Promise<ActionState> => {
    const p = isId(id) ? await q1<{ kind: Kind }>("SELECT kind FROM posts WHERE id = $1 AND workspace_id = $2", [id, wid()]) : null;
    if (!p) return { error: "That post no longer exists." };
    const no = await cannotWrite(p.kind);
    if (no) return no;
    inBackground(() => rewrite(u.workspaceId, id));
    return null;
  });
  if (r) return r;
  redirect("/?started=1");
}

export async function changePostLayout(id: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  return withUser(async () => {
    const layout = form.get("layout");
    if (!isLayout(layout) || !isId(id)) return { error: "Choose a layout first." };
    // A new picture costs money to make, so this has its own limit.
    if (!(await allow(`layout:${wid()}`, 20, 24 * 60))) return { error: "That is the most layout changes for one day." };
    try {
      const photoId = form.get("photoIds");
      const r = await changeLayout(id, layout, isId(photoId) ? photoId : undefined);
      if ("error" in r) return { error: r.error };
      revalidatePath("/", "layout");
      return { ok: "Done." };
    } catch (e) {
      console.error("[layout]", errMsg(e));
      return { error: "This layout could not be drawn. Try another one." };
    }
  });
}

// ---------- the customer's own photos ----------

/** One photo at a time, already made smaller by the browser. What it shows is noted after the answer, so nobody waits for it. */
export async function uploadPhoto(form: FormData): Promise<{ photo: Photo } | { error: string }> {
  return withUser(async (u) => {
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) return { error: "Choose a photo first." };
    if (!(await allow(`photo:${wid()}`, 100, 24 * 60))) return { error: "That is the most photos for one day." };
    const r = await addPhoto(Buffer.from(await file.arrayBuffer()));
    if ("photo" in r) {
      inBackground(() => inWorkspace(u.workspaceId, () => describePhotos([r.photo.id])));
      revalidatePath("/", "layout");
    }
    return r;
  });
}

export async function uploadPdf(form: FormData): Promise<{ pdf: Pdf } | { error: string }> {
  return withUser(async () => {
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) return { error: "Choose a PDF first." };
    if (!(await allow(`pdf:${wid()}`, 20, 24 * 60))) return { error: "That is the most PDFs for one day." };
    return addPdf(Buffer.from(await file.arrayBuffer()), file.name);
  });
}

export async function deletePhoto(id: string, _prev: ActionState): Promise<ActionState> {
  const ok = await withUser(async () => isId(id) && removePhoto(id));
  revalidatePath("/", "layout");
  return ok ? { ok: "Photo removed." } : { error: "That photo is already gone." };
}

// ---------- one post ----------

export async function publishPostNow(id: string, _prev: ActionState): Promise<ActionState> {
  return withUser(async () => {
    const p = isId(id) ? await q1<{ platform: Platform }>("SELECT platform FROM posts WHERE id = $1 AND workspace_id = $2", [id, wid()]) : null;
    if (!p) return { error: "That post no longer exists." };
    if (!(await connectedPlatforms()).includes(p.platform)) return { error: `Connect ${PLATFORM_LABEL[p.platform]} first, in Settings.` };
    if (p.platform === "x" && byHand(await getAccount("x"))) return { error: "Press Post on X to publish this one yourself." };
    try {
      const r = await publishNow(id);
      revalidatePath("/", "layout");
      return r.published ? { ok: "Published." } : { error: "Not published. The reason is shown on this post." };
    } catch (e) {
      return { error: errMsg(e) };
    }
  });
}

export async function savePost(id: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  return withUser(async () => {
    const body = String(form.get("body") ?? "").replace(/\r\n/g, "\n").trim();
    if (!isId(id) || body.length < 10) return { error: "The post needs some text." };
    const p = await q1<{ platform: Platform }>("SELECT platform FROM posts WHERE id = $1 AND workspace_id = $2", [id, wid()]);
    if (!p) return { error: "That post no longer exists." };
    const [n, max] = [bodyLength(p.platform, body), BODY_MAX[p.platform]];
    if (n > max) return { error: `${PLATFORM_LABEL[p.platform]} allows ${max.toLocaleString("en-IN")} characters. This has ${n.toLocaleString("en-IN")}.` };
    if (p.platform === "x" && hasLink(body) && process.env.X_LINKS?.trim() !== "1" && !byHand(await getAccount("x"))) return { error: "Links in X posts are not available yet. Take the web address out." };
    const ok = await editPost(id, body);
    revalidatePath("/", "layout");
    return ok ? { ok: "Saved." } : { error: "This post can no longer be changed." };
  });
}

export async function planPost(id: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  return withUser(async () => {
    const m = String(form.get("at") ?? "").match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
    if (!m || !isId(id)) return { error: "Choose a day and a time." };
    const { brand } = await getSettings();
    const at = zonedToUtc(m[1], Number(m[2]), Number(m[3]), brand.timeZone);
    if (at.getTime() < Date.now() + 60_000) return { error: "That time has passed. Choose a later one, or press Publish now." };
    if (at.getTime() > Date.now() + 90 * 86_400_000) return { error: "Choose a time in the next 90 days." };
    const p = await q1<{ platform: Platform }>("SELECT platform FROM posts WHERE id = $1 AND workspace_id = $2", [id, wid()]);
    if (p?.platform === "x" && byHand(await getAccount("x"))) return { error: "Kite cannot post on X by itself. Press Post on X when you are ready." };
    const ok = await schedulePost(id, at, Number(m[2]));
    revalidatePath("/", "layout");
    return ok ? { ok: `Scheduled for ${fmtTime(at, brand.timeZone)}.` } : { error: "This post can no longer be scheduled." };
  });
}

export async function removePost(id: string, _prev: ActionState): Promise<ActionState> {
  const r = await withUser(async () => (isId(id) ? deletePost(id) : { error: "That post no longer exists." }));
  if ("error" in r) return { error: r.error };
  revalidatePath("/", "layout");
  redirect("/posts");
}

export async function skip(id: string) {
  await withUser(async () => {
    if (isId(id)) await skipPost(id);
  });
  revalidatePath("/", "layout");
}

// ---------- topics ----------

export async function addMyTopics(_prev: ActionState, form: FormData): Promise<ActionState> {
  return withUser(async () => {
    const rows = lines(form.get("topics")).slice(0, 50);
    if (!rows.length) return { error: "Write at least one topic." };
    const n = await addTopics(rows.map((title) => ({ title, service: "", source: "user" as const })));
    revalidatePath("/topics");
    return n ? { ok: `${n} ${n === 1 ? "topic" : "topics"} added. Yours are used first.` } : { error: "Those topics are already on your list." };
  }, "verified");
}

export async function suggestTopics(_prev: ActionState): Promise<ActionState> {
  return withUser(async () => {
    if (!(await allow(`topics:${wid()}`, 5, 24 * 60))) return { error: "That is the most suggestions for one day." };
    const { brand } = await getSettings();
    if (!brand.services.length) return { error: "Add your services on the Brand page first." };
    try {
      const n = await makeTopics(brand, 15);
      revalidatePath("/topics");
      revalidatePath("/onboarding");
      return { ok: `${n} new topics added.` };
    } catch (e) {
      console.error("[topics]", errMsg(e));
      return { error: "No suggestions right now. Try again in a minute." };
    }
  }, "verified");
}

export async function removeTopic(id: string) {
  await withUser(async () => {
    if (isId(id)) await q("DELETE FROM topics WHERE id = $1 AND workspace_id = $2", [id, wid()]);
  });
  revalidatePath("/topics");
}

// ---------- plan ----------

const zoneOk = (tz: string) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

/** Saves how often, what and when to post. Used by the Plan page and by onboarding. */
export async function storePlan(form: FormData): Promise<{ error: string } | { plan: Plan; moved: number }> {
  return withUser(async () => {
    const { brand, plan: old } = await getSettings();
    let raw: Partial<Plan>;
    try {
      raw = JSON.parse(String(form.get("plan") ?? "{}"));
    } catch {
      return { error: "Something went wrong. Reload the page and try again." };
    }
    if (!raw.kinds?.length) return { error: "Choose at least one type of post." };
    if (raw.mode === "weekdays" && !raw.weekdays?.length) return { error: "Choose at least one day." };
    const timeZone = String(form.get("timeZone") ?? brand.timeZone);
    if (!zoneOk(timeZone)) return { error: "Choose a time zone from the list." };
    // "Every 4 days" counts from the day it was switched on.
    const same = old.mode === "every" && raw.mode === "every" && old.every === Number(raw.every);
    const plan = cleanPlan({ ...raw, anchor: same ? old.anchor : localParts(new Date(), timeZone).day });
    const next = { ...brand, timeZone };
    await savePlan(plan);
    if (timeZone !== brand.timeZone) await saveBrand(next);
    return { plan, moved: await replan(next, plan) };
  }, "verified");
}

export async function savePlanForm(_prev: ActionState, form: FormData): Promise<ActionState> {
  const r = await storePlan(form);
  if ("error" in r) return r;
  await withUser(() => log("info", `Plan saved: ${describePlan(r.plan)}`));
  revalidatePath("/", "layout");
  return { ok: `Saved: ${describePlan(r.plan)}.${r.moved ? ` ${r.moved} waiting ${r.moved === 1 ? "post was" : "posts were"} moved to the new time.` : ""}` };
}

/** The customer pressed "I posted it" on an X post. */
export async function postedOnX(id: string, _prev: ActionState): Promise<ActionState> {
  const ok = isId(id) && (await withUser(() => markPosted(id)));
  revalidatePath("/", "layout");
  return ok ? { ok: "Marked as published." } : { error: "This post can no longer be changed." };
}

// ---------- accounts ----------

/** X without the paid API: the customer only tells us their username. No password, no sign-in. */
export async function connectXHandle(_prev: ActionState, form: FormData): Promise<ActionState> {
  const name = String(form.get("handle") ?? "").trim().replace(/^(?:https?:\/\/)?(?:www\.)?(?:x|twitter)\.com\//i, "").replace(/^@/, "").replace(/[/?].*$/, "");
  if (!/^[A-Za-z0-9_]{1,15}$/.test(name)) return { error: "Enter your X username, for example @yourbusiness" };
  const ok = await withUser(async () => {
    if (!activePlatforms().includes("x") || platformConfigured("x")) return false;
    await saveXHandle(name);
    await log("info", `Added X as @${name}`);
    return true;
  }, "verified");
  revalidatePath("/", "layout");
  return ok ? { ok: `Added @${name}.` } : { error: "X is not open yet." };
}

export async function disconnect(platform: Platform, _prev: ActionState): Promise<ActionState> {
  await withUser(async () => {
    if (!PLATFORMS.includes(platform)) return;
    await deleteAccount(platform);
    await log("info", `Disconnected ${PLATFORM_LABEL[platform]}`);
  });
  revalidatePath("/", "layout");
  return { ok: `${PLATFORM_LABEL[platform]} is disconnected.` };
}

export async function chooseInstagramAccount(form: FormData) {
  await withUser(() => selectInstagram(String(form.get("id") ?? "")));
  revalidatePath("/settings");
}

export async function chooseLinkedInPage(form: FormData) {
  await withUser(() => selectOrganization(String(form.get("urn") ?? "")));
  revalidatePath("/settings");
}

// ---------- brand ----------

function lines(v: FormDataEntryValue | null) {
  return String(v ?? "").split("\n").map((s) => s.replace(/^\s*[-*•]\s+/, "").trim()).filter(Boolean);
}
const hex = (v: FormDataEntryValue | null, fallback: string) => (/^#[0-9a-f]{6}$/i.test(String(v ?? "").trim()) ? String(v).trim() : fallback);

/** Reads the brand fields a form contains; anything it does not contain stays as it is. Also takes a new logo. */
export async function storeBrand(form: FormData): Promise<{ error: string } | { brand: Brand }> {
  return withUser(async () => {
    const { brand: cur } = await getSettings();
    const text = (k: string, old: string, max = 300) => (form.has(k) ? String(form.get(k)).trim().slice(0, max) : old);
    const list = (k: string, old: string[], n: number, max = 240) => (form.has(k) ? [...new Set(lines(form.get(k)).map((x) => x.slice(0, max)))].slice(0, n) : old);
    const site = text("website", cur.website);
    const website = site ? cleanUrl(site) : "";
    if (website === null) return { error: "That website address does not look right." };
    const brand: Brand = {
      ...cur,
      companyName: text("companyName", cur.companyName, 80), website,
      supportEmail: text("supportEmail", cur.supportEmail, 120), phone: text("phone", cur.phone, 40), tagline: text("tagline", cur.tagline, 60),
      audience: text("audience", cur.audience, 400), regions: text("regions", cur.regions), voice: text("voice", cur.voice, 800),
      services: list("services", cur.services, 20, 90), facts: list("facts", cur.facts, 30), feedback: list("feedback", cur.feedback, 20), bannedPhrases: list("bannedPhrases", cur.bannedPhrases, 60, 60),
      hashtags: list("hashtags", cur.hashtags, 5, 40).map((h) => h.replace(/[^\p{L}\p{N}_]/gu, "")).filter(Boolean),
      colors: {
        ...cur.colors,
        background: hex(form.get("colorBackground"), cur.colors.background), surface: hex(form.get("colorSurface"), cur.colors.surface), text: hex(form.get("colorText"), cur.colors.text),
        accent: hex(form.get("colorAccent"), cur.colors.accent), accent2: hex(form.get("colorAccent2"), cur.colors.accent2),
        ...(form.has("colorAccent3") ? { accent3: hex(form.get("colorAccent3"), cur.colors.accent3 ?? "") || undefined, light: hex(form.get("colorLight"), cur.colors.light ?? "") || undefined } : {}),
      },
      layouts: form.has("layoutMode") ? (form.get("layoutMode") === "mine" ? form.getAll("layouts").map(String).filter(isLayout) : []) : cur.layouts,
    };
    if (!brand.companyName) return { error: "Enter your business name." };
    if (!brand.services.length) return { error: "Add at least one service or product." };
    const file = form.get("logo");
    if (form.get("removeLogo")) Object.assign(brand, { logoOnDark: "", logoOnLight: "" });
    else if (file instanceof File && file.size) {
      if (file.size > 3_000_000) return { error: "The logo file is too large. Use one under 3 MB." };
      if (!(await allow(`logo:${wid()}`, 20, 24 * 60))) return { error: "That is the most logo changes for one day." };
      try {
        Object.assign(brand, await saveLogo(await tidyLogo(Buffer.from(await file.arrayBuffer())), brand.colors.background));
      } catch (e) {
        return { error: errMsg(e).startsWith("The logo") ? errMsg(e) : "That logo file could not be read. Use a PNG, JPG or WebP." };
      }
    }
    await saveBrand(brand);
    return { brand };
  }, "verified");
}

export async function saveBrandSettings(_prev: ActionState, form: FormData): Promise<ActionState> {
  const r = await storeBrand(form);
  if ("error" in r) return r;
  revalidatePath("/", "layout");
  return { ok: "Saved. The next post uses these settings." };
}

// ---------- your account ----------

export async function savePassword(_prev: ActionState, form: FormData): Promise<ActionState> {
  const u = await requireUser("session");
  if (!(await allow(`password:${u.id}`, 8, 60))) return SLOW;
  const next = String(form.get("next") ?? "");
  const bad = passwordProblem(next);
  if (bad) return { error: bad };
  return (await changePassword(u, String(form.get("current") ?? "").slice(0, 200), next)) ? { ok: "Password changed. Other devices were signed out." } : { error: "Your current password is not right." };
}

export async function closeAccount(_prev: ActionState, form: FormData): Promise<ActionState> {
  const r = await withUser(async (u): Promise<ActionState> => {
    if (String(form.get("email") ?? "").trim().toLowerCase() !== u.email) return { error: "Type your email address to confirm." };
    // First stop anything that could still take money.
    await forgetMethod();
    await endSession();
    await q("DELETE FROM users WHERE id = $1", [u.id]);
    return null;
  }, "session");
  if (r) return r;
  redirect("/signup");
}

// ---------- the owner of Kite ----------

export async function giftCredits(_prev: ActionState, form: FormData): Promise<ActionState> {
  const u = await requireUser("verified");
  if (!isAdmin(u)) return { error: "Not allowed." };
  const ws = form.get("workspace");
  const n = Math.round(Number(form.get("credits")));
  if (!isId(ws) || !(n >= 1 && n <= 5000)) return { error: "Enter 1 to 5,000 credits." };
  await addCredits(ws, n, "gift", crypto.randomUUID(), String(form.get("note") ?? "").trim().slice(0, 120) || "Gift from Guava Kite");
  revalidatePath("/admin");
  return { ok: `${n} credits added.` };
}
