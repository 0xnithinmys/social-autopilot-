// The customer's own photos: uploading, matching, several in one post, and who may see them.
import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import sharp from "sharp";
import { calls, close, credits, inWorkspace, posts, q, q1, shop } from "./helpers/world.mjs";
const P = await import("../lib/pipeline");
const F = await import("../lib/photos");

after(close);
beforeEach(() => void (calls.length = 0));
const file = (w = 1200, h = 900, colour = "#c05030") => sharp({ create: { width: w, height: h, channels: 3, background: colour } }).jpeg().withExif({ IFD3: { GPSLatitude: "12/1 58/1 0/1" } }).toBuffer();
const add = async (ws: string, n: number) => {
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const r = await inWorkspace(ws, async () => F.addPhoto(await file(1200, 900 - i * 40)));
    assert.ok("photo" in r);
    ids.push(r.photo.id);
  }
  return ids;
};
const steps = () => calls.filter((c) => c.host === "ai.test").map((c) => c.body.text.format.name as string);
const input = (step: string) => JSON.stringify(calls.find((c) => c.host === "ai.test" && c.body.text.format.name === step)?.body.input ?? "");

test("a photo is cleaned, described once, and unusable files are refused", async () => {
  const a = await shop("asha");
  const [id] = await add(a.ws, 1);
  const row = (await q1<{ data: Buffer }>("SELECT data FROM images WHERE id = $1", [id]))!;
  assert.equal((await sharp(row.data).metadata()).exif, undefined, "where it was taken is gone");
  await inWorkspace(a.ws, async () => {
    await F.describePhotos();
    await F.describePhotos();
    assert.match((await F.listPhotos())[0].about, /baker/);
    assert.ok("error" in (await F.addPhoto(Buffer.from("<svg onload=alert(1)>"))));
    assert.ok("error" in (await F.addPhoto(await file(300, 300))));
  });
  assert.equal(steps().filter((s) => s === "describe_photo").length, 1);
});

test("a photo cannot be used, read or removed by another customer", async () => {
  const [a, b] = [await shop("bina"), await shop("chitra")];
  const [id] = await add(a.ws, 1);
  await inWorkspace(b.ws, async () => {
    assert.deepEqual(await F.listPhotos(), []);
    assert.equal(await F.photoData(id), null);
    assert.equal(await F.removePhoto(id), false);
  });
  assert.ok("ids" in (await P.writeDraft(b.ws, { kind: "single", photoIds: [id] })));
  assert.equal((await posts(b))[0].agent_trace.design.photos, undefined);
  assert.equal((await inWorkspace(a.ws, () => F.listPhotos())).length, 1);
});

test("several photos in a document: the first on the cover, every other one on a page, in order", async () => {
  const a = await shop("deepa");
  const ids = await add(a.ws, 7);
  const r = await P.writeDraft(a.ws, { kind: "document", photoIds: ids, layout: "bill" });
  assert.ok("ids" in r, JSON.stringify(r));
  const [p] = await posts(a);
  assert.equal(p.agent_trace.design.picture, "own");
  assert.equal(p.agent_trace.design.photo, `own:${ids[0]}`);
  assert.notEqual(p.agent_trace.design.layout, "bill", "that design shows no photo");
  assert.deepEqual(p.agent_trace.studio.slides.map((s: any) => s.photo).filter(Boolean), ids.slice(1));
  assert.equal(p.slide_ids.length, p.agent_trace.studio.slides.length + 2);
  assert.match(input("write"), /Write exactly 6 slides/);
  assert.match(p.image_alt, /Photo: A baker/);
  // Redrawing keeps the photos on the pages, also when one of them was removed in the meantime.
  await inWorkspace(a.ws, () => F.removePhoto(ids[2]));
  assert.ok("inr" in (await inWorkspace(a.ws, () => P.changeLayout(p.id, "magazine"))));
  assert.equal((await posts(a))[0].slide_ids.length, p.slide_ids.length);
});

test("just the photos: posted as they are, in the chosen order, also after a rewrite", async () => {
  const a = await shop("esha");
  const ids = await add(a.ws, 3);
  const order = [ids[2], ids[0], ids[1]];
  assert.ok("ids" in (await P.writeDraft(a.ws, { kind: "carousel", photoIds: order, plain: true })));
  const same = async () => {
    const [p] = await posts(a);
    assert.equal(p.slide_ids.length, 3);
    for (const [i, id] of order.entries()) {
      const [x, y] = await Promise.all([id, p.slide_ids[i]].map((k) => q1<{ data: Buffer }>("SELECT data FROM images WHERE id = $1", [k])));
      assert.ok(x!.data.equals(y!.data), `photo ${i + 1}`);
    }
    return p;
  };
  const p = await same();
  assert.equal(await credits(a), 80);
  assert.ok("ids" in (await P.rewrite(a.ws, p.id)));
  const next = await same();
  assert.notEqual(next.id, p.id);
  calls.length = 0;
  await inWorkspace(a.ws, () => P.publishNow(next.id));
  assert.equal(calls.find((c) => c.path === "/rest/posts")!.body.content.multiImage.images.length, 3);
});

test("Kite uses a fitting photo by itself and lets half of them rest", async () => {
  const a = await shop("farah");
  await q(`UPDATE workspaces SET brand = brand || '{"layouts":["arch","poster"]}' WHERE id = $1`, [a.ws]);
  await add(a.ws, 4);
  for (let i = 0; i < 3; i++) assert.ok("ids" in (await P.writeDraft(a.ws, { kind: "single" })));
  const used = (await posts(a)).map((p) => p.agent_trace.design.photo);
  assert.ok(used.every((u) => /^own:/.test(u)));
  assert.equal(new Set(used).size, 3);
  assert.ok(!steps().includes("check_image") && !steps().includes("choose_photo"), "no stock search and no check to pay for");
});

test("a draft can get the customer's photo; removing a photo or the account leaves nothing behind", async () => {
  const a = await shop("gita");
  assert.ok("ids" in (await P.writeDraft(a.ws, { kind: "single" })));
  const [id] = await add(a.ws, 1);
  const [p] = await posts(a);
  const on = (l: any) => inWorkspace(a.ws, () => P.changeLayout(p.id, l, id));
  assert.ok("error" in (await on("bill")));
  assert.ok("inr" in (await on("split")));
  const [x] = await posts(a);
  assert.deepEqual([x.agent_trace.design.layout, x.agent_trace.design.photo], ["split", `own:${id}`]);
  await inWorkspace(a.ws, () => F.removePhoto(id));
  assert.equal((await q("SELECT 1 FROM photos WHERE workspace_id = $1", [a.ws])).length, 0);
  assert.equal((await q("SELECT 1 FROM images WHERE id = $1", [id])).length, 0);
  assert.ok(await q1("SELECT 1 FROM images WHERE id = $1", [x.agent_trace.studio.pictureId]), "the post keeps its own copy");
  await add(a.ws, 1);
  await q("DELETE FROM users WHERE email = $1", [a.email]);
  assert.equal((await q("SELECT 1 FROM photos WHERE workspace_id = $1", [a.ws])).length, 0);
});
