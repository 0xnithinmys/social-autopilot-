"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { type ActionState, storeBrand, storePlan } from "@/app/actions";
import { withUser } from "@/lib/auth";
import { getSettings, saveBrand } from "@/lib/brand";
import { q, q1 } from "@/lib/db";
import { allow } from "@/lib/limits";
import { errMsg, log } from "@/lib/log";
import { addTopics, cleanUrl, colorsFrom, makeTopics, profileFrom, readSite, saveLogo } from "@/lib/onboard";
import { writeDraft, writeNext } from "@/lib/pipeline";
import { wid } from "@/lib/tenant";

const reach = (step: number) => q("UPDATE workspaces SET step = GREATEST(step, $2) WHERE id = $1", [wid(), step]);
const mine = (v: FormDataEntryValue | null) => String(v ?? "").split("\n").map((s) => s.replace(/^\s*[-*•]\s+/, "").trim()).filter(Boolean).slice(0, 50).map((title) => ({ title, service: "", source: "user" as const }));

/** Step 1: a website address or a few sentences become a brand profile. */
export async function readBusiness(_prev: ActionState, form: FormData): Promise<ActionState> {
  const r = await withUser(async (): Promise<ActionState> => {
    if (!(await allow(`read:${wid()}`, 8, 60))) return { error: "That is a lot of tries. Wait an hour, or describe your business instead." };
    const { brand } = await getSettings();
    const about = String(form.get("about") ?? "").trim().slice(0, 6000);
    const usesSite = form.get("how") !== "about";
    const url = usesSite ? cleanUrl(String(form.get("website") ?? "")) : null;
    if (usesSite && !url) return { error: "Enter your website address, for example www.yourbusiness.in" };
    if (!usesSite && about.length < 30) return { error: "Write two or three sentences about what you do and who buys from you." };
    try {
      const site = url ? await readSite(url) : null;
      if (site && site.text.length < 200) return { error: "There is too little text on that website to read. Describe your business instead." };
      const p = await profileFrom(site ? site.text : about);
      if (!p.services.length) return { error: "Kite could not work out what you sell. Describe your business instead." };
      const colors = colorsFrom(site?.colors ?? [], brand.colors);
      const logo = site?.logo ? await saveLogo(site.logo, colors.background).catch(() => null) : null;
      await saveBrand({
        ...brand, ...p, tagline: p.tagline.slice(0, 60), website: url ?? brand.website, colors, ...(logo ?? {}),
        hashtags: [p.companyName.replace(/[^\p{L}\p{N}]/gu, "")].filter(Boolean),
      });
      await addTopics(mine(form.get("topics")));
      await reach(2);
      return null;
    } catch (e) {
      const m = errMsg(e);
      console.error("[onboarding]", m);
      return { error: /^The website/.test(m) ? `${m} Describe your business instead.` : url ? "That website could not be read. Check the address, or describe your business instead." : "Something went wrong. Try again in a minute." };
    }
  }, "verified");
  if (r) return r;
  redirect("/onboarding?step=2");
}

/** Step 2: the customer corrects the profile; the topics are made from the corrected one. */
export async function reviewBusiness(_prev: ActionState, form: FormData): Promise<ActionState> {
  const r = await storeBrand(form);
  // Going back keeps what can be saved, and never stops at a mistake.
  if (form.has("back")) redirect("/onboarding?step=1");
  if ("error" in r) return r;
  const bad = await withUser(async (): Promise<ActionState> => {
    const n = await q1<{ n: number }>("SELECT count(*)::int AS n FROM topics WHERE workspace_id = $1 AND source = 'ai'", [wid()]);
    if ((n?.n ?? 0) < 10) {
      if (!(await allow(`topics:${wid()}`, 8, 24 * 60))) return { error: "Too many tries today. Try again tomorrow." };
      // Without suggestions the customer can still write their own topics in the next step.
      await makeTopics(r.brand, 24).catch((e) => console.error("[topics]", errMsg(e)));
    }
    await reach(3);
    return null;
  }, "verified");
  if (bad) return bad;
  redirect("/onboarding?step=3");
}

/** Step 3: unticked suggestions go, the customer's own topics are added. */
export async function keepTopics(_prev: ActionState, form: FormData): Promise<ActionState> {
  const r = await withUser(async (): Promise<ActionState> => {
    const keep = form.getAll("keep").map(String).filter((x) => /^[0-9a-f-]{36}$/i.test(x));
    const shown = form.getAll("shown").map(String).filter((x) => /^[0-9a-f-]{36}$/i.test(x));
    const own = mine(form.get("topics"));
    if (!keep.length && !own.length) return { error: "Keep or write at least one topic." };
    await q("DELETE FROM topics WHERE workspace_id = $1 AND id = ANY ($2::uuid[]) AND NOT id = ANY ($3::uuid[])", [wid(), shown, keep]);
    await addTopics(own);
    if (!form.has("back")) await reach(4);
    return null;
  }, "verified");
  if (form.has("back")) redirect("/onboarding?step=2");
  if (r) return r;
  redirect("/onboarding?step=4");
}

/** Step 4: how often, what and when. */
export async function choosePlan(_prev: ActionState, form: FormData): Promise<ActionState> {
  const r = await storePlan(form);
  if (form.has("back")) redirect("/onboarding?step=3");
  if ("error" in r) return r;
  await withUser(() => reach(5), "verified");
  redirect("/onboarding?step=5");
}

export async function connectLater() {
  await withUser(() => reach(6), "verified");
  redirect("/onboarding?step=6");
}

/** Step 6: done. The first post is written straight away, so there is something to see within a minute. */
export async function finish() {
  await withUser(async (u) => {
    if (u.step < 5) redirect("/onboarding");
    const first = await q1("UPDATE workspaces SET onboarded_at = now() WHERE id = $1 AND onboarded_at IS NULL RETURNING id", [wid()]);
    if (!first) return;
    await log("info", "Welcome to Guava Kite");
    const on = await q1("SELECT 1 FROM accounts WHERE workspace_id = $1", [wid()]);
    after(() => (on ? writeNext(u.workspaceId) : writeDraft(u.workspaceId, {})).catch((e) => console.error("[first post]", errMsg(e))));
  }, "verified");
  redirect("/?started=1");
}
