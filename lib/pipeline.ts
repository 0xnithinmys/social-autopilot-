import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { byHand, getAccount } from "./accounts";
import { explainAiError } from "./ai/openai";
import { checkOpenPayments, keepToppedUp } from "./billing";
import { type Brand, getSettings } from "./brand";
import { balance, giveBack, refundLost, reserve, settle } from "./credits";
import { eachLimit, q, q1, withLock } from "./db";
import { getPdf } from "./documents";
import { makePost, pages, restyle } from "./engine";
import type { Look } from "./engine/picture";
import { activePlatforms, appUrl } from "./env";
import { fmtTime, PLATFORM_LABEL } from "./format";
import { saveImage } from "./image/render";
import { errMsg, log } from "./log";
import { makeTopics } from "./onboard";
import { describePhotos, listPhotos, photoData } from "./photos";
import { addDays, isPostingDay, nextKind, type Plan, weekdayOf } from "./plan";
import * as instagram from "./platforms/instagram";
import * as linkedin from "./platforms/linkedin";
import * as threads from "./platforms/threads";
import * as x from "./platforms/x";
import { creditsFor, type Kind, KINDS, maxPhotos } from "./pricing";
import { chooseSlot, engagementScore, hash, localParts, writeAt, zonedToUtc } from "./schedule";
import { Run } from "./status";
import { CATALOG, type LayoutId, photoNames } from "./studio/catalog";
import { inWorkspace, wid } from "./tenant";
import type { AgentTrace, Platform, PostRow, Topic } from "./types";
import { pollAsText } from "./xtext";

const MAX_ATTEMPTS = 6;
/** Waits before each retry, so a platform outage of a few hours does not cost the post. */
const RETRY_MINUTES = [10, 30, 60, 120, 240];
const RETRY_GENERATION_MINUTES = 15;
/** Whatever a plan says, one customer never gets more than this many posts made in a day. */
export const MAX_MADE_PER_DAY = 8;
/** New topics are added when fewer than this many are unused. */
const TOPICS_LOW = 6;

export type TickResult = { skipped?: string; generated: number; published: number; failed: number; notes: string[] };
const nothing = (skipped?: string): TickResult => ({ ...(skipped ? { skipped } : {}), generated: 0, published: 0, failed: 0, notes: [] });

// ---------- the clock: all customers ----------

/** Every 10 minutes: whatever is due for every customer, a few customers at a time. One customer's trouble never stops another's posts. */
export async function tickAll(): Promise<void> {
  await withLock("tick-all", async () => {
    await refundLost().catch((e) => console.error("[tick] refunds", errMsg(e)));
    await checkOpenPayments().catch((e) => console.error("[tick] payments", errMsg(e)));
    const due = await q<{ id: string }>(
      `SELECT w.id FROM workspaces w WHERE w.onboarded_at IS NOT NULL AND EXISTS (SELECT 1 FROM accounts a WHERE a.workspace_id = w.id)
        ORDER BY w.last_tick_at NULLS FIRST`,
    );
    await eachLimit(due, Number(process.env.TICK_CONCURRENCY) || 3, async ({ id }) => {
      await q("UPDATE workspaces SET last_tick_at = now() WHERE id = $1", [id]);
      await tick(id);
    });
    await cleanUp().catch((e) => console.error("[tick] clean-up", errMsg(e)));
  });
}

async function cleanUp() {
  // Pictures no post uses any more.
  await q(`DELETE FROM images i WHERE NOT i.keep AND i.created_at < now() - interval '1 day' AND NOT EXISTS (
    SELECT 1 FROM posts p WHERE p.workspace_id = i.workspace_id AND (p.image_id = i.id OR p.pdf_id = i.id OR i.id = ANY (p.slide_ids) OR p.agent_trace->'studio'->>'pictureId' = i.id::text))`);
  await q("DELETE FROM job_log WHERE at < now() - interval '90 days'");
  await q("DELETE FROM rate_limits WHERE window_start < now() - interval '2 days'");
}

/** True when a scheduled post's time has come. Cheap, so the clock can ask every minute. */
export const postDueNow = async () =>
  !!(await q1("SELECT 1 FROM posts p JOIN workspaces w ON w.id = p.workspace_id WHERE p.status = 'scheduled' AND p.scheduled_at <= now() AND NOT w.paused LIMIT 1"));

/** Publishes what is due for all customers, on the minute, also while the agents are busy writing. */
export async function publishDueAll(): Promise<void> {
  const ws = await q<{ workspace_id: string }>(
    `SELECT DISTINCT p.workspace_id FROM posts p JOIN workspaces w ON w.id = p.workspace_id
      WHERE p.status = 'scheduled' AND p.scheduled_at <= now() AND NOT w.paused`,
  );
  await eachLimit(ws, 5, ({ workspace_id }) => inWorkspace(workspace_id, () => publishDue()));
}

// ---------- one customer ----------

export const connectedPlatforms = async (): Promise<Platform[]> =>
  (await q<{ platform: Platform }>("SELECT platform FROM accounts WHERE workspace_id = $1", [wid()])).map((r) => r.platform).filter((p) => activePlatforms().includes(p));

const runLock = () => `run:${wid()}`;

/** One step for one customer. Safe to call any number of times: each part only does work that is due. */
export function tick(workspaceId: string): Promise<TickResult> {
  return inWorkspace(workspaceId, async () => (await withLock(runLock(), steps)) ?? nothing("another run is in progress"));
}

async function steps(): Promise<TickResult> {
  const res = nothing();
  const { brand, plan, paused } = await getSettings();
  const on = await connectedPlatforms();
  await refreshTokens();
  await markStuck();
  if (paused || !on.length) return res;
  const now = new Date();
  const today = localParts(now, brand.timeZone).day;
  await keepToppedUp(plan, today, on.length, paused);
  // Tomorrow is looked at too: a post for 2 am has to be written the evening before.
  for (const day of [today, addDays(today, 1)]) {
    if (!isPostingDay(plan, day)) continue;
    for (let slot = 0; slot < plan.perDay; slot++) {
      if (now < writeAt(day, slot, plan, brand.timeZone)) continue;
      const have = await q<{ platform: Platform }>("SELECT platform FROM posts WHERE workspace_id = $1 AND day = $2 AND slot = $3 AND extra = 0", [wid(), day, slot]);
      const missing = on.filter((p) => !have.some((h) => h.platform === p));
      if (!missing.length) continue;
      const at = await timesFor(missing, day, slot, plan, brand);
      // Its time is long gone (new customer, or the plan changed today): wait for the next one instead of posting at an odd hour.
      if (Math.max(...at.map((t) => t.at.getTime())) < now.getTime() - 60 * 60_000) continue;
      const failed = await q1("SELECT 1 FROM job_log WHERE workspace_id = $1 AND message LIKE 'Could not write%' AND at > now() - make_interval(mins => $2)", [wid(), RETRY_GENERATION_MINUTES]);
      if (failed) continue;
      const r = await write({ brand, plan, day, slot, extra: 0, targets: at, status: "scheduled", trigger: "scheduled" });
      if ("error" in r) res.notes.push(r.error);
      else res.generated += r.ids.length;
    }
  }
  const pub = await publishDue();
  await collectMetrics();
  return { ...res, ...pub };
}

type Target = { platform: Platform; at: Date; hour: number; reason: string };
const timesFor = (platforms: Platform[], day: string, slot: number, plan: Plan, brand: Brand): Promise<Target[]> =>
  Promise.all(
    platforms.map(async (platform) => {
      const s = await chooseSlot(platform, day, weekdayOf(day), plan, slot);
      return { platform, at: zonedToUtc(day, s.hour, s.minute, brand.timeZone), hour: s.hour, reason: s.reason };
    }),
  );

// ---------- writing a post ----------

type Job = {
  brand: Brand; plan: Plan; day: string; slot: number; extra: number; targets: Target[]; status: "scheduled" | "draft"; trigger: "manual" | "scheduled";
  kind?: Kind; about?: string; topicId?: string; layout?: LayoutId; photoIds?: string[]; plain?: boolean; pdfId?: string;
};
type Written = { ids: string[] } | { error: string };
type PastRow = { service: string; format: string; kind: Kind; topic: Topic; body: string; status: string; metrics: Record<string, number> | null; design: AgentTrace["design"] | null };

/** Says once a day why nothing was written, however often the clock asks. */
async function stop(error: string): Promise<{ error: string }> {
  const told = await q1("SELECT 1 FROM job_log WHERE workspace_id = $1 AND left(message, 20) = left($2, 20) AND at > now() - interval '20 hours'", [wid(), error]);
  if (!told) await log("warn", error);
  return { error };
}

/** Holds the credits, makes the post, saves it. If anything fails the credits go back. */
async function write(job: Job): Promise<Written> {
  const { brand, plan, day, targets } = job;
  const platforms = targets.map((t) => t.platform);
  const made = await q1<{ n: number }>("SELECT count(*)::int AS n FROM credit_ledger WHERE workspace_id = $1 AND reason = 'post' AND created_at > now() - interval '24 hours'", [wid()]);
  if ((made?.n ?? 0) >= MAX_MADE_PER_DAY) return stop(`That is ${MAX_MADE_PER_DAY} posts in 24 hours, the most Kite makes for one account. LinkedIn shows more posts than that to fewer people.`);

  // The last 90 days, one row per post, newest first.
  const history = await q<PastRow>(
    `SELECT * FROM (SELECT DISTINCT ON (day, slot, extra) day, slot, extra, created_at, service, format, kind, topic, body, status, metrics, agent_trace->'design' AS design
       FROM posts WHERE workspace_id = $1 AND day > ($2::date - 90) ORDER BY day, slot, extra, platform) d ORDER BY created_at DESC`,
    [wid(), day],
  );
  const credits = await balance();
  const cost = (k: Kind) => creditsFor(k, platforms.length);
  const kind = job.kind ?? nextKind(plan.kinds, history.map((h) => ({ kind: h.kind, score: engagementScore(h.metrics) })), (k) => cost(k) <= credits, hash(`${wid()}:${day}:${job.slot}:kind`));
  const short = `Not enough credits: you have ${credits}. Recharge to keep posting.`;
  if (!kind || cost(kind) > credits) return stop(short);
  const ref = randomUUID();
  if (!(await reserve(cost(kind), ref, `${KINDS[kind].name} post`))) return { error: short };

  const run = await Run.start(job.trigger);
  try {
    const pdf = job.pdfId ? await getPdf(job.pdfId) : null;
    if (job.pdfId && !pdf) throw new Error("The PDF is no longer there.");
    const { own: ownTopics, list: topics } = job.about || pdf ? { own: true, list: [] } : await freeTopics(brand, job.topicId);
    const events: AgentTrace["events"] = [];
    const AGENT = { research: "Editor", write: "Writer", design: "Designer" } as const;
    const account = platforms.includes("linkedin") ? await getAccount("linkedin") : null;
    // What worked: the posts with the best engagement, once there are enough numbers to tell.
    const scored = history.map((h) => ({ title: h.body.split("\n")[0].slice(0, 110), v: engagementScore(h.metrics) })).filter((x) => x.v !== null);
    const best = scored.length >= 6 ? scored.sort((a, b) => (b.v ?? 0) - (a.v ?? 0)).slice(0, 3).map((x) => x.title) : [];
    const picked = job.topicId ? topics[0]?.title : undefined;
    const withPhoto = !pdf && kind !== "poll" && kind !== "text";
    if (withPhoto) await describePhotos(job.photoIds);
    const photos = withPhoto ? await listPhotos() : [];
    const must = (job.photoIds ?? []).filter((id) => photos.some((p) => p.id === id)).slice(0, maxPhotos(kind, !!job.plain));
    const post = await makePost({
      own: { list: photos, must, plain: job.plain }, pdf: pdf ?? undefined,
      brand, today: day, kind, platforms, topics, ownTopics, best, layout: job.layout, only: job.about || picked,
      // A profile is the likely choice of someone who has not connected yet.
      linkedinPersonal: account ? linkedin.isPersonal(account) : linkedin.defaultMode() === "person",
      past: history.map((h) => ({ service: h.service, format: h.format, title: h.topic?.title ?? "", opening: h.body.split("\n")[0], sourceUrls: (h.topic?.sources ?? []).map((x) => x.url) })),
      designs: history.filter((h) => h.design).map((h) => ({ layout: h.design?.layout, look: h.design?.look, photo: h.design?.photo })),
      onStep: async (step, text) => {
        events.push({ agent: AGENT[step], kind: "tool", text, at: new Date().toISOString() });
        await run.step(step, text);
      },
    });
    const { pick, content, design } = post;
    const plain: string[] = [];
    for (const x of post.plain) plain.push(await saveImage(x));
    const imageId = design ? await saveImage(design.jpeg) : (plain[0] ?? pdf?.preview_ids[0] ?? null);
    const pictureId = design?.pic ? await saveImage(Buffer.from(design.pic.split(",")[1], "base64")) : null;
    const slideIds: string[] = pdf ? (pdf.preview_ids.length > 1 ? [...pdf.preview_ids] : []) : plain.length > 1 ? plain : imageId && post.slides.length ? [imageId] : [];
    for (const s of post.slides) slideIds.push(await saveImage(s));
    const topic: Topic = { title: post.doc?.title ?? pick.story?.title ?? pick.topic?.title ?? (job.about || picked || pick.angle).slice(0, 160), angle: pick.angle, whyNow: pick.why, sources: content.sources };
    const trace: AgentTrace = {
      events,
      editor: { angle: pick.angle, why: pick.why },
      ...(design
        ? {
            design: { layout: design.layout, description: `${content.card.headline} (${CATALOG[design.layout].name} layout)`, reason: pick.angle, look: design.look, picture: design.picture, photo: design.photo, ...(must.length ? { photos: must } : {}) },
            studio: { card: content.card, picture: content.picture, photoSearches: content.photoSearches, look: design.look, pictureId, slides: content.slides, closing: content.closing },
          }
        : pdf ? { design: { layout: "pdf", reason: pick.angle, pages: pdf.pages } }
        : plain.length ? { design: { layout: "photos", reason: pick.angle, picture: "own", photo: `own:${must[0]}`, photos: must, plain: true } } : {}),
      cost: post.cost,
    };
    await run.step("schedule");
    const xByHand = platforms.includes("x") && byHand(await getAccount("x"));
    const ids: string[] = [];
    for (const t of targets) {
      const hand = t.platform === "x" && xByHand;
      // Only Instagram shows a picture with a poll or a text post: it takes no post without one.
      const bare = (kind === "poll" || kind === "text") && t.platform !== "instagram";
      const row = await q1<{ id: string }>(
        `INSERT INTO posts (workspace_id, day, slot, extra, platform, kind, status, service, format, topic, body, poll, image_id, slide_ids, image_alt, scheduled_at, slot_hour, agent_trace, pdf_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) ON CONFLICT (workspace_id, day, platform, slot, extra) DO NOTHING RETURNING id`,
        [
          wid(), day, job.slot, job.extra, t.platform, kind, hand ? "draft" : job.status, pick.service, pick.format.name, JSON.stringify({ ...topic, slotReason: t.reason }),
          hand && content.poll ? pollAsText(content.x, content.poll.options) : content[t.platform], content.poll && t.platform !== "instagram" && !hand ? JSON.stringify(content.poll) : null, bare ? null : imageId, bare ? [] : slideIds, bare ? null : (pdf ? `First page of ${post.doc?.title ?? pdf.name}` : plain.length ? photos.find((p) => p.id === must[0])?.about || `A photo from ${brand.companyName}` : design?.picture === "own" ? `${content.card.headline}. Photo: ${design.about || brand.companyName}` : content.imageAlt) || null, t.at, t.hour, JSON.stringify(bare ? { ...trace, studio: undefined } : trace), pdf?.id ?? null,
        ],
      );
      if (row) ids.push(row.id);
    }
    if (!ids.length) throw new Error("This post already exists.");
    await settle(ref);
    const used = pick.topic?.id ?? job.topicId;
    if (used) await q("UPDATE topics SET used_at = now() WHERE id = $1 AND workspace_id = $2", [used, wid()]);
    await log("info", job.status === "draft" ? `${KINDS[kind].name} post written as a draft` : `${KINDS[kind].name} post written for ${fmtTime(targets[0].at, brand.timeZone)}`, { topic: topic.title, service: pick.service, format: pick.format.name, credits: cost(kind) });
    await run.finish("ok", job.status === "draft" ? "Your draft is ready" : `Post written for ${fmtTime(targets[0].at, brand.timeZone)}`);
    return { ids };
  } catch (e) {
    await giveBack(ref, "The post could not be made");
    console.error("[write]", wid(), e);
    // Customers see a plain sentence; keys, models and quotas are the operator's business.
    await log("warn", "Could not write the post. Your credits were returned and Kite tries again.");
    await q("INSERT INTO job_log (workspace_id, level, message, detail) VALUES (NULL, 'error', 'Writing failed', $1)", [JSON.stringify({ workspace: wid(), error: errMsg(e).slice(0, 800), explanation: explainAiError(e) })]);
    const error = "The post could not be written. Your credits were returned. Please try again in a few minutes.";
    await run.finish("error", error);
    return { error };
  }
}

/** The customer's own unused topics first, then suggested ones, then used ones that have rested longest. Refills the list when it runs low. */
async function freeTopics(brand: Brand, only?: string) {
  if (only) return { own: true, list: await q<{ id: string; title: string; service: string }>("SELECT id, title, service FROM topics WHERE id = $1 AND workspace_id = $2", [only, wid()]) };
  const left = await q1<{ n: number }>("SELECT count(*)::int AS n FROM topics WHERE workspace_id = $1 AND active AND used_at IS NULL", [wid()]);
  if ((left?.n ?? 0) < TOPICS_LOW && brand.services.length) {
    const n = await makeTopics(brand, 15).catch((e) => (console.error("[topics]", errMsg(e)), 0));
    if (n) await log("info", `${n} new topics added to your list`);
  }
  const own = await q<{ id: string; title: string; service: string }>("SELECT id, title, service FROM topics WHERE workspace_id = $1 AND active AND used_at IS NULL AND source = 'user' ORDER BY created_at LIMIT 14", [wid()]);
  if (own.length) return { own: true, list: own };
  const list = await q<{ id: string; title: string; service: string }>(
    "SELECT id, title, service FROM topics WHERE workspace_id = $1 AND active AND (used_at IS NULL OR used_at < now() - interval '120 days') ORDER BY used_at NULLS FIRST, created_at LIMIT 14",
    [wid()],
  );
  return { own: false, list };
}

/** Writes the next planned post right now, for its normal time. Also used straight after onboarding, before an account is connected. */
export async function writeNext(workspaceId: string): Promise<Written> {
  return inWorkspace(workspaceId, async () => {
    const r = await withLock(runLock(), async (): Promise<Written> => {
      const { brand, plan } = await getSettings();
      const on = await connectedPlatforms();
      // Before anything is connected a post is written, and charged, for one platform only.
      const want = on.length ? on : activePlatforms().slice(0, 1);
      const today = localParts(new Date(), brand.timeZone).day;
      for (let i = 0; i <= 31; i++) {
        const day = addDays(today, i);
        if (!isPostingDay(plan, day)) continue;
        for (let slot = 0; slot < plan.perDay; slot++) {
          const have = await q("SELECT 1 FROM posts WHERE workspace_id = $1 AND day = $2 AND slot = $3 AND extra = 0", [wid(), day, slot]);
          if (have.length) continue;
          const targets = await timesFor(want, day, slot, plan, brand);
          if (targets.some((t) => t.at.getTime() < Date.now() + 30 * 60_000)) continue;
          return write({ brand, plan, day, slot, extra: 0, targets, status: "scheduled", trigger: "manual" });
        }
      }
      return { error: "The next month is already written." };
    });
    return r ?? { error: "Kite is already writing. Try again in a minute." };
  });
}

/** A post the customer asked for on the Create page. It waits as a draft until they publish or schedule it. */
export async function writeDraft(workspaceId: string, o: { kind?: Kind; about?: string; topicId?: string; layout?: LayoutId; photoIds?: string[]; plain?: boolean; pdfId?: string }): Promise<Written> {
  return inWorkspace(workspaceId, async () => {
    const r = await withLock(runLock(), async () => {
      const { brand, plan } = await getSettings();
      const on = await connectedPlatforms();
      const now = new Date();
      const { day, hour } = localParts(now, brand.timeZone);
      const n = await q1<{ n: number }>("SELECT COALESCE(max(extra), 0)::int + 1 AS n FROM posts WHERE workspace_id = $1 AND day = $2", [wid(), day]);
      const targets = (on.length ? on : activePlatforms().slice(0, 1)).map((platform) => ({ platform, at: now, hour, reason: "Made by you" }));
      return write({ brand, plan, day, slot: 0, extra: n?.n ?? 1, targets, status: "draft", trigger: "manual", ...o });
    });
    return r ?? { error: "Kite is already writing. Try again in a minute." };
  });
}

// ---------- publishing ----------

/** A restart in the middle of publishing leaves a post stuck. It is not retried blindly: LinkedIn may already have it. */
async function markStuck() {
  const stuck = await q<{ id: string; platform: Platform }>(
    `UPDATE posts SET status = 'failed', last_error = 'Interrupted while publishing. Check your account: if the post is not there, press Publish now.'
      WHERE workspace_id = $1 AND status = 'publishing' AND scheduled_at < now() - interval '30 minutes' RETURNING id, platform`,
    [wid()],
  );
  for (const s of stuck) await log("error", `${PLATFORM_LABEL[s.platform]} post was interrupted while publishing`, { id: s.id });
}

/** After the plan changes: waiting posts move to the new times, or go when their day is no longer a posting day. */
export async function replan(brand: Brand, plan: Plan): Promise<number> {
  const rows = await q<{ id: string; day: string; slot: number; platform: Platform }>(
    "SELECT id, to_char(day, 'YYYY-MM-DD') AS day, slot, platform FROM posts WHERE workspace_id = $1 AND status = 'scheduled' AND attempts = 0 AND extra = 0", [wid()],
  );
  let moved = 0;
  for (const r of rows) {
    // A post that is already written is kept even if its day was dropped from the plan: it has been paid for.
    if (!isPostingDay(plan, r.day) || r.slot >= plan.perDay) continue;
    const [t] = await timesFor([r.platform], r.day, r.slot, plan, brand);
    if (t.at.getTime() <= Date.now() + 60_000) continue;
    moved += (await q("UPDATE posts SET scheduled_at = $3, slot_hour = $4 WHERE id = $1 AND workspace_id = $2 AND status = 'scheduled' AND attempts = 0 AND scheduled_at <> $3 RETURNING id", [r.id, wid(), t.at, t.hour])).length;
  }
  return moved;
}

async function publishDue(only?: string): Promise<{ published: number; failed: number }> {
  const on = await connectedPlatforms();
  const stale = await q("UPDATE posts SET status = 'skipped', last_error = 'Missed its posting time by more than 12 hours' WHERE workspace_id = $1 AND status = 'scheduled' AND scheduled_at < now() - interval '12 hours' RETURNING id", [wid()]);
  if (stale.length) await log("warn", `${stale.length === 1 ? "1 post was" : `${stale.length} posts were`} over 12 hours late and not published`);
  // Without a connected account a post simply waits.
  const due = await q<PostRow>(
    "SELECT * FROM posts WHERE workspace_id = $1 AND status = 'scheduled' AND scheduled_at <= now() AND attempts < $2 AND platform = ANY ($3) AND ($4::uuid IS NULL OR id = $4) ORDER BY scheduled_at LIMIT 4",
    [wid(), MAX_ATTEMPTS, on, only ?? null],
  );
  let published = 0, failed = 0;
  for (const p of due) {
    // Claim the row, so two runs can never publish it twice.
    if (!(await q1("UPDATE posts SET status = 'publishing', attempts = attempts + 1 WHERE id = $1 AND workspace_id = $2 AND status = 'scheduled' RETURNING id", [p.id, wid()]))) continue;
    try {
      const r = await publishOne(p);
      await q("UPDATE posts SET status = 'published', published_at = now(), external_id = $3, external_url = $4, last_error = NULL WHERE id = $1 AND workspace_id = $2", [p.id, wid(), r.id, r.url]);
      await log("info", `Published on ${PLATFORM_LABEL[p.platform]}`, { url: r.url });
      published++;
    } catch (e) {
      const attempts = p.attempts + 1;
      const final = attempts >= MAX_ATTEMPTS;
      const wait = RETRY_MINUTES[Math.min(attempts - 1, RETRY_MINUTES.length - 1)];
      await q(
        `UPDATE posts SET status = $3, last_error = $4, scheduled_at = CASE WHEN $3 = 'scheduled' THEN now() + make_interval(mins => $5) ELSE scheduled_at END WHERE id = $1 AND workspace_id = $2`,
        [p.id, wid(), final ? "failed" : "scheduled", errMsg(e).slice(0, 2000), wait],
      );
      await log(final ? "error" : "warn", `${PLATFORM_LABEL[p.platform]} did not accept the post (try ${attempts} of ${MAX_ATTEMPTS})${final ? "" : `; trying again in ${wait < 60 ? `${wait} minutes` : `${wait / 60} hours`}`}`, { error: errMsg(e).slice(0, 500) });
      failed++;
    }
  }
  return { published, failed };
}

/** Instagram refuses pictures taller than 4:5 or wider than 1.91:1. Those get a white border instead of being cut. */
async function instagramShape(id: string, data: Buffer): Promise<string> {
  const { width = 1, height = 1 } = await sharp(data).metadata();
  const ratio = width / height;
  if (ratio >= 0.8 && ratio <= 1.91) return id;
  const [w, h] = ratio < 0.8 ? [Math.ceil(height * 0.8), height] : [width, Math.ceil(width / 1.9)];
  return saveImage(await sharp(data).resize(w, h, { fit: "contain", background: "#ffffff" }).jpeg({ quality: 90 }).toBuffer());
}

async function publishOne(p: PostRow): Promise<{ id: string; url: string }> {
  const account = await getAccount(p.platform);
  if (!account) throw new Error(`${PLATFORM_LABEL[p.platform]} is not connected.`);
  const ids = (p.kind === "poll" || p.kind === "text") && p.platform !== "instagram" ? [] : p.slide_ids.length ? p.slide_ids : p.image_id ? [p.image_id] : [];
  const rows = await q<{ id: string; data: Buffer }>("SELECT id, data FROM images WHERE workspace_id = $1 AND id = ANY ($2)", [wid(), ids]);
  const images = ids.map((id) => rows.find((r) => r.id === id)?.data).filter((x): x is Buffer => !!x);
  if (images.length !== ids.length) throw new Error("An image of this post is missing. Write the post again.");
  if (p.platform === "instagram") {
    const urls: string[] = [];
    for (const [i, data] of images.slice(0, instagram.MAX_IMAGES).entries()) urls.push(`${appUrl()}/media/${await instagramShape(ids[i], data)}.jpg`);
    return instagram.publish(account, p.body, urls, p.image_alt ?? "");
  }
  if (p.platform === "threads") return threads.publish(account, { text: p.body, imageUrls: ids.map((id) => `${appUrl()}/media/${id}.jpg`), alt: p.image_alt ?? "", poll: p.poll });
  if (p.platform === "x") return x.publish(account, { text: p.body, images, alt: p.image_alt ?? "", poll: p.poll });
  const pdf = p.pdf_id ? (await q1<{ data: Buffer }>("SELECT data FROM images WHERE id = $1 AND workspace_id = $2", [p.pdf_id, wid()]))?.data : undefined;
  if (p.agent_trace?.design?.layout === "pdf" && !pdf) throw new Error("The PDF of this post is missing. Upload it again in a new post.");
  return linkedin.publish(account, { text: p.body, kind: p.kind, images, pdf, alt: p.image_alt ?? "", title: p.agent_trace?.studio?.card.headline ?? p.topic.title, poll: p.poll });
}

// ---------- access and engagement ----------

async function refreshTokens(): Promise<void> {
  for (const platform of await connectedPlatforms()) {
    try {
      const a = await getAccount(platform);
      if (!a) continue;
      const r = await { linkedin, instagram, threads, x }[platform].refreshIfNeeded(a);
      if (r !== "needs-reconnect") continue;
      const days = a.expiresAt ? Math.max(0, Math.round((a.expiresAt.getTime() - Date.now()) / 86_400_000)) : 0;
      const told = await q1("SELECT 1 FROM job_log WHERE workspace_id = $1 AND message LIKE $2 AND at > now() - interval '1 day'", [wid(), `Reconnect ${PLATFORM_LABEL[platform]}%`]);
      if (!told) await log("warn", `Reconnect ${PLATFORM_LABEL[platform]} within ${days} days so your posts keep going out`);
    } catch (e) {
      await log("error", `Could not renew ${PLATFORM_LABEL[platform]} access. Please reconnect it.`, { error: errMsg(e).slice(0, 300) });
    }
  }
}

async function collectMetrics(): Promise<void> {
  const rows = await q<PostRow>(
    // X charges for every look at a post, so its numbers are not collected.
    `SELECT * FROM posts WHERE workspace_id = $1 AND status = 'published' AND external_id IS NOT NULL AND platform <> 'x'
       AND published_at > now() - interval '14 days' AND published_at < now() - interval '6 hours'
       AND (metrics_at IS NULL OR metrics_at < now() - interval '12 hours') ORDER BY metrics_at NULLS FIRST LIMIT 6`,
    [wid()],
  );
  for (const p of rows) {
    const a = await getAccount(p.platform);
    if (!a || !p.external_id) continue;
    const m = await (p.platform === "linkedin" ? linkedin : p.platform === "threads" ? threads : instagram).postMetrics(a, p.external_id).catch(() => null);
    await q("UPDATE posts SET metrics = COALESCE($3, metrics), metrics_at = now() WHERE id = $1 AND workspace_id = $2", [p.id, wid(), m ? JSON.stringify(m) : null]);
  }
}

// ---------- buttons ----------

/** Publishes one post immediately, even while posting is paused: it is an explicit choice. */
export async function publishNow(id: string): Promise<{ published: number; failed: number }> {
  await q("UPDATE posts SET scheduled_at = now(), status = 'scheduled', attempts = LEAST(attempts, $3 - 1) WHERE id = $1 AND workspace_id = $2 AND status IN ('draft', 'scheduled', 'failed')", [id, wid(), MAX_ATTEMPTS]);
  return publishDue(id);
}

/** Gives a draft or waiting post a time of the customer's choice. */
export async function schedulePost(id: string, at: Date, hour: number): Promise<boolean> {
  return !!(await q1(`UPDATE posts SET scheduled_at = $3, slot_hour = $4, status = 'scheduled', attempts = 0, last_error = NULL, topic = topic || '{"slotReason":"The time you chose"}'::jsonb WHERE id = $1 AND workspace_id = $2 AND status IN ('draft', 'scheduled', 'failed', 'skipped') RETURNING id`, [id, wid(), at, hour]));
}

/** The customer's own words replace the written ones. */
export async function editPost(id: string, body: string): Promise<boolean> {
  return !!(await q1("UPDATE posts SET body = $3 WHERE id = $1 AND workspace_id = $2 AND status IN ('draft', 'scheduled', 'failed') RETURNING id", [id, wid(), body]));
}

/** Deletes a post. A published post is deleted on LinkedIn, Threads or X first. */
export async function deletePost(id: string): Promise<{ ok: true } | { error: string }> {
  const post = await q1<{ platform: Platform; status: string; external_id: string | null }>("SELECT platform, status, external_id FROM posts WHERE id = $1 AND workspace_id = $2", [id, wid()]);
  if (!post) return { error: "That post no longer exists." };
  if (post.status === "publishing") return { error: "This post is being published right now. Try again in a minute." };
  if (post.status === "published" && post.external_id) {
    if (post.platform === "instagram") return { error: "Instagram does not let apps delete posts. Delete it in the Instagram app." };
    const name = PLATFORM_LABEL[post.platform];
    const account = await getAccount(post.platform);
    if (!account) return { error: `${name} is not connected, so the post cannot be deleted there. Delete it on ${name}.` };
    try {
      await (post.platform === "x" ? x : post.platform === "threads" ? threads : linkedin).deletePublished(account, post.external_id);
    } catch (e) {
      return { error: `${name} would not delete it: ${errMsg(e).slice(0, 200)}` };
    }
  }
  // A planned slot stays taken, or the next run would write (and charge for) a new post in its place.
  if (post.status === "scheduled" || post.status === "failed") await q("UPDATE posts SET status = 'skipped', last_error = NULL WHERE id = $1 AND workspace_id = $2 AND extra = 0", [id, wid()]);
  await q("DELETE FROM posts WHERE id = $1 AND workspace_id = $2 AND (extra > 0 OR status <> 'skipped' OR scheduled_at < now())", [id, wid()]);
  await log("info", `${PLATFORM_LABEL[post.platform]} post deleted${post.status === "published" && post.external_id ? ` (also on ${PLATFORM_LABEL[post.platform]})` : ""}`);
  return { ok: true };
}

/** The customer published it on X themselves. */
export async function markPosted(id: string): Promise<boolean> {
  if (!byHand(await getAccount("x"))) return false;
  return !!(await q1("UPDATE posts SET status = 'published', published_at = now(), last_error = NULL WHERE id = $1 AND workspace_id = $2 AND platform = 'x' AND status IN ('draft', 'scheduled', 'failed') RETURNING id", [id, wid()]));
}

export async function skipPost(id: string): Promise<void> {
  await q("UPDATE posts SET status = 'skipped' WHERE id = $1 AND workspace_id = $2 AND status IN ('scheduled', 'failed')", [id, wid()]);
}

/** Writes a different post for the same slot and time. The old one goes only after the new one exists. */
export async function rewrite(workspaceId: string, id: string): Promise<Written> {
  return inWorkspace(workspaceId, async () => {
    const r = await withLock(runLock(), async (): Promise<Written> => {
      const p = await q1<PostRow>("SELECT * FROM posts WHERE id = $1 AND workspace_id = $2", [id, wid()]);
      if (!p || !["draft", "scheduled", "failed", "skipped"].includes(p.status)) return { error: "Only a post that has not gone out can be rewritten." };
      const { brand, plan } = await getSettings();
      const group = await q<PostRow>("SELECT * FROM posts WHERE workspace_id = $1 AND day = $2 AND slot = $3 AND extra = $4 AND status IN ('draft', 'scheduled', 'failed', 'skipped')", [wid(), p.day, p.slot, p.extra]);
      const n = await q1<{ n: number }>("SELECT COALESCE(max(extra), 0)::int + 1 AS n FROM posts WHERE workspace_id = $1 AND day = $2", [wid(), p.day]);
      const late = new Date(Date.now() + 30 * 60_000);
      // An X post that is published by hand is always a draft, also when the others have a time.
      const draft = group.every((g) => g.status === "draft");
      const targets = group.map((g) => ({ platform: g.platform, at: new Date(g.scheduled_at) > late || draft ? new Date(g.scheduled_at) : late, hour: g.slot_hour, reason: g.topic.slotReason ?? "" }));
      const w = await write({ brand, plan, day: p.day, slot: p.slot, extra: n?.n ?? 1, targets, status: draft ? "draft" : "scheduled", trigger: "manual", kind: p.kind, photoIds: p.agent_trace?.design?.photos, plain: p.agent_trace?.design?.plain, pdfId: p.pdf_id ?? undefined });
      if ("error" in w) return w;
      await q("DELETE FROM posts WHERE workspace_id = $1 AND id = ANY ($2)", [wid(), group.map((g) => g.id)]);
      await q("UPDATE posts SET extra = $3 WHERE workspace_id = $1 AND id = ANY ($2)", [wid(), w.ids, p.extra]);
      return w;
    });
    return r ?? { error: "Kite is already writing. Try again in a minute." };
  });
}

/** Redraws a waiting post in another layout or with one of the customer's photos, with its pages, for every platform that shares it. */
export async function changeLayout(id: string, layout: LayoutId, photoId?: string): Promise<{ inr: number } | { error: string }> {
  const p = await q1<PostRow>("SELECT * FROM posts WHERE id = $1 AND workspace_id = $2", [id, wid()]);
  if (!p) return { error: "This post no longer exists." };
  if (!["draft", "scheduled", "failed"].includes(p.status)) return { error: "Only a post that is still waiting can change its layout." };
  const st = p.agent_trace?.studio;
  if (!st) return { error: "This post has no image." };
  const { brand } = await getSettings();
  const mine = photoId ? await photoData(photoId) : null;
  if (photoId && !mine) return { error: "That photo is no longer there. Choose another one." };
  if (mine && !CATALOG[layout].picture) return { error: `The ${CATALOG[layout].name} design has no photo. Choose ${photoNames()}.` };
  const row = st.pictureId && !mine ? await q1<{ data: Buffer }>("SELECT data FROM images WHERE id = $1 AND workspace_id = $2", [st.pictureId, wid()]) : null;
  const old = mine ?? (row ? `data:image/jpeg;base64,${Buffer.from(row.data).toString("base64")}` : "");
  const { design, cost } = await restyle(brand, st, layout, st.look as Look, old, { list: old || !CATALOG[layout].picture ? [] : await listPhotos() });
  if (design.layout !== layout) return { error: `No good picture was found for the ${CATALOG[layout].name} layout. Try another one.` };
  const imageId = await saveImage(design.jpeg);
  const slideIds: string[] = [];
  if (p.slide_ids.length) {
    slideIds.push(imageId);
    for (const s of await pages(brand, layout, { slides: st.slides, closing: st.closing })) slideIds.push(await saveImage(s));
  }
  const pictureId = design.pic && !row ? await saveImage(Buffer.from(design.pic.split(",")[1], "base64")) : st.pictureId;
  const before = p.agent_trace?.cost;
  const patch = {
    design: { ...p.agent_trace?.design, layout, photo: photoId ? `own:${photoId}` : (design.photo ?? p.agent_trace?.design?.photo), description: `${st.card.headline} (${CATALOG[layout].name} layout)` },
    studio: { ...st, pictureId },
    cost: { totalInr: Number(((before?.totalInr ?? 0) + cost.totalInr).toFixed(2)), lines: [...(before?.lines ?? []), ...cost.lines] },
  };
  await q("UPDATE posts SET image_id = $3, slide_ids = $4, agent_trace = agent_trace || $5::jsonb WHERE workspace_id = $1 AND image_id = $2 AND status IN ('draft', 'scheduled', 'failed')", [wid(), p.image_id, imageId, slideIds, JSON.stringify(patch)]);
  return { inr: cost.totalInr };
}
