// Writing and publishing for several customers at once.
import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { calls, close, credits, inWorkspace, ledgerSum, posts, q, shop, soon, world } from "./helpers/world.mjs";
const P = await import("../lib/pipeline");
const { consumeOAuthState, newOAuthState } = await import("../lib/accounts");

after(close);
beforeEach(() => { calls.length = 0; world.aiDown = world.linkedinDown = false; });
const made = () => calls.filter((c) => c.host === "li.test" && c.method === "POST" && c.path === "/rest/posts");
const ai = () => calls.filter((c) => c.host === "ai.test").length;
const due = (ws: string) => q("UPDATE posts SET scheduled_at = now() - interval '1 minute' WHERE workspace_id = $1 AND status = 'scheduled'", [ws]);
const once = (kind: string) => ({ kinds: [kind], times: [soon(50)] });

test("a planned document is written once, charged once and posted once, from the right account", async () => {
  const [a, b] = await Promise.all([shop("anna", { plan: once("document") }), shop("bala", { plan: once("poll") })]);
  await P.tickAll();
  await P.tickAll();
  assert.deepEqual((await posts(a)).map((p) => [p.kind, p.status, p.slide_ids.length]), [["document", "scheduled", 7]]);
  assert.deepEqual((await posts(b)).map((p) => [p.kind, p.status, p.image_id]), [["poll", "scheduled", null]]);
  assert.equal(await credits(a), 80);
  assert.equal(await credits(b), 95);
  assert.equal(await ledgerSum(a), -20);
  assert.equal(made().length, 0, "nothing goes out before its time");
  await Promise.all([due(a.ws), due(b.ws)]);
  assert.ok(await P.postDueNow());
  // The minute check and the full run can overlap.
  await Promise.all([P.publishDueAll(), P.publishDueAll(), P.tickAll()]);
  const sent = made();
  assert.equal(sent.length, 2);
  for (const s of [a, b]) {
    const mine = sent.filter((c) => c.body.author === s.urn);
    assert.equal(mine.length, 1);
    assert.equal(mine[0].auth, `Bearer ${s.token}`);
  }
  const doc = sent.find((c) => c.body.author === a.urn)!.body.content;
  assert.match(doc.media.id, /^urn:li:document:/);
  assert.ok(doc.media.title);
  const poll = sent.find((c) => c.body.author === b.urn)!.body.content.poll;
  assert.ok(poll.question.length <= 140 && poll.options.length >= 2 && poll.options.every((o: any) => o.text.length <= 30));
  assert.ok(calls.some((c) => c.path.startsWith("/up/") && c.size > 100_000), "the PDF was uploaded");
  assert.ok((await posts(a)).every((p) => p.status === "published" && p.external_url));
  const t = await q("SELECT 1 FROM topics WHERE workspace_id = $1 AND used_at IS NOT NULL", [a.ws]);
  assert.equal(t.length, 1, "the topic is marked as used");
});

test("several images and plain text have the right shape", async () => {
  const a = await shop("cara", { plan: once("carousel") });
  const b = await shop("dev", { plan: once("text") });
  await P.tickAll();
  await Promise.all([due(a.ws), due(b.ws)]);
  await P.publishDueAll();
  const multi = made().find((c) => c.body.author === a.urn)!.body.content.multiImage.images;
  assert.equal(multi.length, 7);
  assert.ok(multi.every((i: any) => /^urn:li:image:/.test(i.id) && i.altText));
  assert.equal(made().find((c) => c.body.author === b.urn)!.body.content, undefined);
});

test("when the AI fails, the credits come back and nothing is tried again for a while", async () => {
  const a = await shop("esha", { plan: once("single") });
  world.aiDown = true;
  await P.tick(a.ws);
  assert.equal(await credits(a), 100);
  assert.equal(await ledgerSum(a), 0);
  assert.equal((await posts(a)).length, 0);
  const n = ai();
  await P.tick(a.ws);
  assert.equal(ai(), n);
});

test("without enough credits no AI is used and the customer is told once", async () => {
  const a = await shop("fay", { plan: once("document"), credits: 19 });
  await P.tick(a.ws);
  await P.tick(a.ws);
  assert.equal(ai(), 0);
  assert.equal(await credits(a), 19);
  assert.equal((await q("SELECT 1 FROM job_log WHERE workspace_id = $1 AND message LIKE 'Not enough%'", [a.ws])).length, 1);
});

test("a LinkedIn outage is tried again later and never posts twice", async () => {
  const a = await shop("gita", { plan: once("text") });
  await P.tick(a.ws);
  await due(a.ws);
  world.linkedinDown = true;
  await P.publishDueAll();
  let [p] = await posts(a);
  assert.deepEqual([p.status, p.attempts], ["scheduled", 1]);
  assert.ok(new Date(p.scheduled_at) > new Date());
  world.linkedinDown = false;
  await due(a.ws);
  await P.publishDueAll();
  await P.publishDueAll();
  [p] = await posts(a);
  assert.equal(p.status, "published");
  assert.equal(calls.filter((c) => c.path === "/rest/posts" && c.method === "POST").length, 2);
});

test("drafts wait; days without a plan stay empty; a paused customer gets nothing", async () => {
  const a = await shop("hana", { plan: { mode: "every", every: 4, kinds: ["text"], anchor: new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10), times: [soon(50)] } });
  await P.tick(a.ws);
  assert.equal((await posts(a)).length, 0);
  const d = await P.writeDraft(a.ws, { kind: "single", about: "We open on Sundays" });
  assert.ok("ids" in d);
  assert.equal((await posts(a))[0].status, "draft");
  assert.ok(calls.some((c) => c.host === "ai.test" && JSON.stringify(c.body).includes("We open on Sundays")));
  await due(a.ws);
  await P.publishDueAll();
  assert.equal(made().length, 0);
  const b = await shop("indu", { plan: once("text") });
  await q("UPDATE workspaces SET paused = true WHERE id = $1", [b.ws]);
  await P.tick(b.ws);
  assert.equal((await posts(b)).length, 0);
});

test("a post cannot be read, changed, published or deleted by another customer", async () => {
  const a = await shop("jaya", { plan: once("single") });
  const b = await shop("kim");
  await P.tick(a.ws);
  const [p] = await posts(a);
  await inWorkspace(b.ws, async () => {
    assert.equal(await P.editPost(p.id, "hacked text here"), false);
    assert.equal(await P.schedulePost(p.id, new Date(), 9), false);
    assert.deepEqual(await P.publishNow(p.id), { published: 0, failed: 0 });
    assert.ok("error" in (await P.deletePost(p.id)));
    assert.ok("error" in (await P.changeLayout(p.id, "bill")));
    assert.ok("error" in (await P.rewrite(b.ws, p.id)));
    await P.skipPost(p.id);
  });
  const [now] = await posts(a);
  assert.deepEqual([now.body, now.status, now.image_id], [p.body, p.status, p.image_id]);
  const state = await inWorkspace(a.ws, () => newOAuthState("linkedin"));
  assert.equal(await inWorkspace(b.ws, () => consumeOAuthState("linkedin", state)), null);
  assert.ok(await inWorkspace(a.ws, () => consumeOAuthState("linkedin", state)));
  await assert.rejects(P.publishNow(p.id), /No workspace/);
});

test("rewriting replaces the post in its place; a new layout keeps the words; deleting frees nothing for a second charge", async () => {
  const a = await shop("lila", { plan: once("document") });
  await P.tick(a.ws);
  const [p] = await posts(a);
  const r = await inWorkspace(a.ws, () => P.changeLayout(p.id, "glass"));
  assert.ok("inr" in r);
  let [x] = await posts(a);
  assert.notEqual(x.image_id, p.image_id);
  assert.equal(x.slide_ids.length, 7);
  assert.equal(x.slide_ids[0], x.image_id);
  assert.equal(x.body, p.body);
  assert.ok("ids" in (await P.rewrite(a.ws, p.id)));
  const all = await posts(a);
  assert.equal(all.length, 1);
  assert.deepEqual([all[0].slot, all[0].extra, all[0].status], [0, 0, "scheduled"]);
  assert.equal(await credits(a), 60);
  await inWorkspace(a.ws, () => P.deletePost(all[0].id));
  await P.tick(a.ws);
  assert.equal(await credits(a), 60);
  await P.tickAll();
  assert.ok((await q("SELECT 1 FROM images WHERE workspace_id = $1", [a.ws])).length > 0);
});
