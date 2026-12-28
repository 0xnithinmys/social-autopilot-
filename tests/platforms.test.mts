// Instagram, Threads and X: the right words, pictures and access for each.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { after, beforeEach, test } from "node:test";
import sharp from "sharp";
import { calls, close, credits, inWorkspace, posts, q, type Shop, shop, soon, THREADS_TEXT, world, X_TEXT } from "./helpers/world.mjs";
process.env.PLATFORMS = "linkedin,instagram,threads,x";
const P = await import("../lib/pipeline");
const { getAccount, saveAccount, saveXHandle } = await import("../lib/accounts");
const X = await import("../lib/platforms/x");
const I = await import("../lib/platforms/instagram");
const T = await import("../lib/platforms/threads");
const { fitThreads, fitX, hasLink, pollAsText, shareOnX, threadsLength, xLength } = await import("../lib/xtext");

after(close);
beforeEach(() => { calls.length = 0; world.xAccess = "ok"; world.xText = ""; world.threadsText = ""; world.igAccounts = []; });
const once = (kind: string) => ({ kinds: [kind], times: [soon(50)] });
const due = (s: Shop) => q("UPDATE posts SET scheduled_at = now() - interval '1 minute' WHERE workspace_id = $1 AND status = 'scheduled'", [s.ws]);
const sent = (host: string, path: RegExp) => calls.filter((c) => c.host === host && c.method === "POST" && path.test(c.path));
const of = async (s: Shop) => Object.fromEntries((await posts(s)).map((p) => [p.platform, p]));
async function all(name: string, kind: string, tokenUntil = Date.now() + 3_600_000) {
  const s = await shop(name, { plan: once(kind) });
  await inWorkspace(s.ws, async () => {
    await saveAccount({ platform: "instagram", accountId: "55", accountName: "@sampleco", accessToken: "ig-token", refreshToken: null, expiresAt: new Date(Date.now() + 50 * 86_400_000), refreshExpiresAt: null, meta: {} });
    await saveAccount({ platform: "x", accountId: "77", accountName: "@sampleco", accessToken: "x-token", refreshToken: "x-refresh", expiresAt: null, refreshExpiresAt: null, meta: { tokenUntil } });
  });
  return s;
}

test("a document goes out on all three, each in its own form, for twice the credits", async () => {
  const s = await all("mira", "document");
  await P.tick(s.ws);
  assert.equal(await credits(s), 60);
  await due(s);
  await P.publishDueAll();
  const p = await of(s);
  assert.deepEqual(Object.values(p).map((x: any) => x.status), ["published", "published", "published"], JSON.stringify(Object.values(p).map((x: any) => x.last_error)));
  const ig = sent("ig.test", /\/media(\?|$)/).map((c) => c.body);
  assert.equal(ig.filter((b) => b.is_carousel_item === "true" && /^https:\/\/kite\.test\/media\/[0-9a-f-]{36}\.jpg$/.test(b.image_url)).length, 7);
  const parent = ig.find((b) => b.media_type === "CAROUSEL")!;
  assert.equal(parent.children.split(",").length, 7);
  assert.equal(parent.caption, p.instagram.body);
  assert.equal(sent("ig.test", /media_publish/).length, 1);
  assert.equal(sent("x.test", /media\/upload/).length, 7);
  assert.ok(sent("x.test", /media\/upload/).every((c) => c.body.media_category === "tweet_image" && c.body.media.length > 1000));
  const [post] = sent("x.test", /\/2\/tweets$/);
  assert.equal(post.auth, "Bearer x-token");
  assert.equal(post.body.text, X_TEXT);
  assert.equal(post.body.media.media_ids.length, 7);
  assert.match(p.x.external_url, /^https:\/\/x\.com\/sampleco\/status\/\d+$/);
});

test("a poll is a poll on LinkedIn and X, and a picture on Instagram", async () => {
  const s = await all("nila", "poll");
  await P.tick(s.ws);
  const p = await of(s);
  assert.ok(p.linkedin.poll && p.x.poll && !p.instagram.poll);
  assert.ok(p.instagram.image_id && !p.linkedin.image_id && !p.x.image_id);
  await due(s);
  await P.publishDueAll();
  const x = sent("x.test", /\/2\/tweets$/)[0].body;
  assert.ok(x.poll.options.length >= 2 && x.poll.options.every((o: string) => o.length <= 25) && !x.media);
  assert.equal(x.poll.duration_minutes, 10080);
  assert.equal(sent("ig.test", /\/media(\?|$)/).length, 1);
});

test("X access is renewed once, also when two posts need it together, and the new key is kept", async () => {
  const s = await all("omar", "text", Date.now() - 1000);
  await inWorkspace(s.ws, async () => {
    const a = (await getAccount("x"))!;
    await Promise.all([1, 2].map(() => X.publish(a, { text: "Hello there", images: [], alt: "", poll: null })));
    const now = (await getAccount("x"))!;
    assert.match(now.refreshToken!, /^next/);
    assert.ok(sent("x.test", /tweets$/).every((c) => c.auth === `Bearer ${now.accessToken}`));
  });
  const renewals = sent("x.test", /oauth2\/token/);
  assert.equal(renewals.length, 1);
  assert.equal(renewals[0].body.refresh_token, "x-refresh");
});

test("when X took the access away the customer is asked to sign in, and the other platforms still go out", async () => {
  const s = await all("pia", "text", Date.now() - 1000);
  await P.tick(s.ws);
  await due(s);
  world.xAccess = "gone";
  await P.publishDueAll();
  const p = await of(s);
  assert.deepEqual([p.linkedin.status, p.instagram.status, p.x.status], ["published", "published", "scheduled"]);
  assert.match(p.x.last_error, /new sign-in/);
  assert.ok((await inWorkspace(s.ws, () => getAccount("x")))!.expiresAt! < new Date());
  assert.equal(sent("x.test", /tweets$/).length, 0);
});

test("the X sign-in keeps its secret and stores the account", async () => {
  const verifier = X.newVerifier();
  const u = new URL(X.authorizeUrl("st", verifier));
  assert.equal(u.searchParams.get("code_challenge_method"), "S256");
  assert.ok(!u.href.includes(verifier));
  const s = await shop("ravi", { connected: false });
  await inWorkspace(s.ws, async () => {
    await assert.rejects(X.completeAuth("code", null), /not started here/);
    await X.completeAuth("code", verifier);
    const a = (await getAccount("x"))!;
    assert.deepEqual([a.accountId, a.accountName, a.expiresAt], ["77", "@sampleco", null]);
  });
  assert.equal(sent("x.test", /oauth2\/token/)[0].body.code_verifier, verifier);
});

test("before anything is connected a draft is written and charged for one platform", async () => {
  const s = await shop("sara", { connected: false });
  assert.ok("ids" in (await P.writeDraft(s.ws, { kind: "text", about: "We open on Sundays" })));
  assert.equal((await posts(s)).length, 1);
  assert.equal(await credits(s), 95);
});

test("a published X post can be deleted there", async () => {
  const s = await all("tara", "text");
  await P.tick(s.ws);
  await due(s);
  await P.publishDueAll();
  const p = await of(s);
  assert.deepEqual(await inWorkspace(s.ws, () => P.deletePost(p.x.id)), { ok: true });
  assert.ok(calls.some((c) => c.host === "x.test" && c.method === "DELETE" && c.path === `/2/tweets/${p.x.external_id}`));
});

test("a tall photo gets a border for Instagram instead of being refused", async () => {
  const s = await all("uma", "single");
  await P.tick(s.ws);
  const p = await of(s);
  const tall = await sharp({ create: { width: 600, height: 1200, channels: 3, background: "#336699" } }).jpeg().toBuffer();
  await q("UPDATE images SET data = $2 WHERE id = $1 AND workspace_id = $3", [p.instagram.image_id, tall, s.ws]);
  await due(s);
  await P.publishDueAll();
  const url: string = sent("ig.test", /\/media(\?|$)/)[0].body.image_url;
  const [row] = await q<{ data: Buffer }>("SELECT data FROM images WHERE id = $1 AND workspace_id = $2", [url.match(/media\/(.+)\.jpg/)![1], s.ws]);
  const m = await sharp(row.data).metadata();
  assert.deepEqual([m.width, m.height], [960, 1200]);
});

test("an X post that breaks the rules is put right before it is saved", async () => {
  world.xText = `${"Keep every equipment invoice in one folder and note the GST amount beside it. ".repeat(4)}See sampleandco.in for more. #GST`;
  const s = await all("vani", "text");
  await P.tick(s.ws);
  const { x } = await of(s);
  assert.ok(xLength(x.body) <= 280 && !hasLink(x.body) && x.body.endsWith("beside it."), x.body);
});

test("X by username: the post waits for the customer, costs no X request, and the other platforms run as planned", async () => {
  const s = await shop("wafa", { plan: once("poll") });
  await inWorkspace(s.ws, () => saveXHandle("SampleCo"));
  await P.tick(s.ws);
  let p = await of(s);
  assert.deepEqual([p.linkedin.status, p.x.status, p.x.poll], ["scheduled", "draft", null]);
  assert.match(p.x.body, /\n1\. /);
  assert.ok("ids" in (await P.rewrite(s.ws, p.x.id)));
  p = await of(s);
  assert.deepEqual([p.linkedin.status, p.x.status], ["scheduled", "draft"], "writing it again keeps LinkedIn on its time");
  await due(s);
  await P.tick(s.ws);
  p = await of(s);
  assert.deepEqual([p.linkedin.status, p.x.status], ["published", "draft"]);
  const other = await shop("xena");
  assert.equal(await inWorkspace(other.ws, () => P.markPosted(p.x.id)), false);
  assert.equal(await inWorkspace(s.ws, () => P.markPosted(p.x.id)), true);
  assert.equal((await of(s)).x.status, "published");
  assert.equal((await inWorkspace(s.ws, () => getAccount("x")))!.expiresAt, null, "it never asks for a sign-in");
  assert.equal(calls.filter((c) => c.host === "x.test").length, 0);
  assert.equal(new URL(shareOnX("50% off & more #GST")).searchParams.get("text"), "50% off & more #GST");
  assert.equal(pollAsText("q".repeat(275), ["Yes", "No"]), "q".repeat(275));
});

test("X counts links as 23, emoji and rupee signs as 2, Hindi as 1", () => {
  assert.equal(xLength("Hello, world! 👋"), 16);
  assert.equal(xLength("👨‍👩‍👧"), 2);
  assert.equal(xLength("₹50"), 4);
  assert.equal(xLength("नमस्ते"), 6);
  assert.equal(xLength("see https://a.example/very/long/address/that/goes/on/and/on now"), 31);
  assert.ok(hasLink("visit shop.in today") && !hasLink("write to hello@shop.in") && !hasLink("It works. In two days, e.g. Monday."));
  assert.equal(fitX("Short and fine. #GST"), "Short and fine. #GST");
  assert.equal(fitX("Do this today. More at shop.in. Then rest."), "Do this today. Then rest.");
});

test("a platform that is not opened is only announced", async () => {
  const { activePlatforms, upcomingPlatforms } = await import("../lib/env");
  assert.deepEqual(upcomingPlatforms(), []);
  process.env.PLATFORMS = "linkedin";
  assert.deepEqual([activePlatforms(), upcomingPlatforms()], [["linkedin"], ["instagram", "threads", "x"]]);
  process.env.PLATFORMS = "linkedin,instagram,threads,x";
});

const USER = "17841405793187218";
async function onThreads(name: string, kind: string, days = 50) {
  const s = await shop(name, { plan: once(kind) });
  await inWorkspace(s.ws, () => saveAccount({ platform: "threads", accountId: USER, accountName: "@sampleco", accessToken: "th-token", refreshToken: null, expiresAt: new Date(Date.now() + days * 86_400_000), refreshExpiresAt: null, meta: {} }));
  return s;
}
const signed = (o: string, secret = "thsecret") => { const p = Buffer.from(o).toString("base64url"); return `${createHmac("sha256", secret).update(p).digest("base64url")}.${p}`; };

test("Instagram sign-in goes through Meta's unified login and keeps the chosen account", async () => {
  const u = new URL(I.authorizeUrl("st"));
  assert.deepEqual(["client_id", "config_id", "redirect_uri", "response_type", "state", "scope"].map((k) => u.searchParams.get(k)), ["metaid", "conf", "https://kite.test/api/auth/instagram/callback", "code", "st", null]);
  const s = await shop("yara", { connected: false });
  await inWorkspace(s.ws, async () => {
    await assert.rejects(I.completeAuth("code"), /No Instagram account was shared/);
    assert.equal(await getAccount("instagram"), null);
    world.igAccounts = [{ id: "55", username: "sampleco" }, { id: "56", username: "samplecakes" }];
    await I.completeAuth("code");
    let a = (await getAccount("instagram"))!;
    assert.deepEqual([a.accountId, a.accountName, a.accessToken, a.expiresAt, a.meta.businessId], ["55", "@sampleco", "ig-business", null, "900"]);
    await I.selectAccount("999");
    assert.equal((await getAccount("instagram"))!.accountId, "55", "an account that was not shared cannot be chosen");
    await I.selectAccount("56");
    await I.completeAuth("code");
    a = (await getAccount("instagram"))!;
    assert.equal(a.accountName, "@samplecakes", "connecting again keeps the choice");
    assert.equal(await I.refreshIfNeeded(a), "ok");
    assert.equal(await I.refreshIfNeeded({ ...a, expiresAt: new Date(Date.now() + 86_400_000) }), "needs-reconnect");
  });
});

test("Threads sign-in stores the exact user ID, and access is renewed in time", async () => {
  assert.match(new URL(T.authorizeUrl("st")).searchParams.get("scope")!, /threads_basic,threads_content_publish/);
  const s = await shop("zane", { connected: false });
  await inWorkspace(s.ws, async () => {
    await T.completeAuth("code#_");
    const a = (await getAccount("threads"))!;
    assert.deepEqual([a.accountId, a.accountName], [USER, "@sampleco"]);
    assert.equal(await T.refreshIfNeeded(a), "ok");
    assert.equal(await T.refreshIfNeeded({ ...a, expiresAt: new Date(Date.now() + 5 * 86_400_000) }), "refreshed");
    assert.notEqual((await getAccount("threads"))!.accessToken, a.accessToken);
  });
  assert.equal(sent("th.test", /oauth\/access_token/)[0].body.code, "code");
});

test("Threads: pages to swipe, words, numbers and deleting", async () => {
  const s = await onThreads("abel", "document");
  await P.tick(s.ws);
  assert.equal(await credits(s), 70);
  await due(s);
  await P.publishDueAll();
  let p = (await of(s)).threads;
  assert.equal(p.status, "published", p.last_error);
  assert.equal(p.body, THREADS_TEXT);
  assert.equal(p.external_url, "https://www.threads.com/@sampleco/post/abc");
  const made = sent("th.test", /\/threads$/).map((c) => c.body);
  assert.equal(made.filter((b) => b.media_type === "IMAGE" && b.is_carousel_item === "true" && /^https:\/\/kite\.test\/media\//.test(b.image_url)).length, 7);
  assert.deepEqual([made.at(-1).media_type, made.at(-1).text, made.at(-1).children.split(",").length], ["CAROUSEL", THREADS_TEXT, 7]);
  assert.equal(sent("th.test", /threads_publish/).length, 1);
  await inWorkspace(s.ws, async () => assert.deepEqual(await T.postMetrics((await getAccount("threads"))!, p.external_id), { impressions: 200, likes: 9, comments: 4, shares: 6 }));
  assert.deepEqual(await inWorkspace(s.ws, () => P.deletePost(p.id)), { ok: true });
  assert.ok(calls.some((c) => c.host === "th.test" && c.method === "DELETE" && c.path.startsWith(`/v1.0/${p.external_id}?`)));
});

test("Threads: a poll is a poll, and a text that is too long is shortened", async () => {
  world.threadsText = `${"Keep every equipment invoice in one folder and note the GST amount beside it. ".repeat(8)}#GST`;
  const s = await onThreads("bela", "poll");
  await P.tick(s.ws);
  const p = (await of(s)).threads;
  assert.ok(p.poll && !p.image_id && threadsLength(p.body) <= 500 && p.body.endsWith("beside it."), p.body);
  await due(s);
  await P.publishDueAll();
  const [b] = sent("th.test", /\/threads$/).map((c) => c.body);
  const answers = Object.values(JSON.parse(b.poll_attachment)) as string[];
  assert.ok(b.media_type === "TEXT" && answers.length >= 2 && answers.every((a) => a.length <= 25));
  assert.equal(threadsLength("Hi 👋"), 7);
  assert.equal(fitThreads("Short. #GST"), "Short. #GST");
});

test("Threads: only a message signed by Meta removes a connection, and only that person's", async () => {
  const s = await onThreads("cara", "text");
  const other = await shop("dian");
  await inWorkspace(other.ws, () => saveAccount({ platform: "threads", accountId: "42", accountName: "@other", accessToken: "t", refreshToken: null, expiresAt: null, refreshExpiresAt: null, meta: {} }));
  const has = (w: Shop) => inWorkspace(w.ws, async () => !!(await getAccount("threads")));
  assert.equal(T.signedUser(signed(`{"user_id":${USER}}`, "wrong")), null);
  assert.equal(T.signedUser("nonsense"), null);
  assert.equal(T.signedUser(""), null);
  assert.equal(T.signedUser(signed(`{"user_id":${USER}}`)), USER, "a long number keeps all its digits");
  const { POST } = await import("../app/api/meta/threads/[what]/route");
  const call = (what: string, body: string) => POST(new Request("https://kite.test/", { method: "POST", body: new URLSearchParams({ signed_request: body }) }), { params: Promise.resolve({ what }) } as never);
  assert.equal((await call("delete", signed(`{"user_id":"${USER}"}`, "wrong"))).status, 400);
  assert.deepEqual([await has(s), await has(other)], [true, true]);
  const r = await call("delete", signed(`{"user_id":"${USER}"}`));
  const answer = (await r.json()) as { url: string; confirmation_code: string };
  assert.ok(r.status === 200 && answer.url.startsWith("https://kite.test/api/meta/threads/delete?code=") && /^[0-9a-f]{16}$/.test(answer.confirmation_code));
  assert.deepEqual([await has(s), await has(other)], [false, true]);
});
