// The customer's own PDF: reading it safely, posting it unchanged, and who may use it.
import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import sharp from "sharp";
import { calls, close, credits, inWorkspace, posts, q, q1, shop } from "./helpers/world.mjs";
const P = await import("../lib/pipeline");
const D = await import("../lib/documents");
const { pdfFromJpegs } = await import("../lib/pdf");

after(close);
beforeEach(() => void (calls.length = 0));

/** A small real PDF with text on every page. */
function textPdf(pages: string[], size = "595 842"): Buffer {
  const objs = ["<</Type/Catalog/Pages 2 0 R>>", `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}]>>`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"];
  for (const [i, t] of pages.entries()) {
    const s = `BT /F1 24 Tf 60 700 Td (${t}) Tj ET`;
    objs.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${size}]/Resources<</Font<</F1 3 0 R>>>>/Contents ${5 + i * 2} 0 R>>`, `<</Length ${s.length}>>stream\n${s}\nendstream`);
  }
  let out = "%PDF-1.4\n";
  const at = objs.map((o, i) => { const p = out.length; out += `${i + 1} 0 obj${o}endobj\n`; return p; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}trailer<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, "latin1");
}
const add = async (ws: string, f: Buffer, name = "Price_list 2027.pdf") => {
  const r = await inWorkspace(ws, () => D.addPdf(f, name));
  assert.ok("pdf" in r, JSON.stringify(r));
  return r.pdf;
};
const steps = () => calls.filter((c) => c.host === "ai.test").map((c) => c.body.text.format.name as string);

test("a PDF is read, previewed, written about and posted byte for byte", async () => {
  const a = await shop("hema");
  const file = textPdf(Array.from({ length: 12 }, (_, i) => `Wedding cakes start at Rs 4,500 page ${i + 1}`));
  const pdf = await add(a.ws, file);
  assert.deepEqual([pdf.name, pdf.pages], ["Price list 2027", 12]);
  const row = await inWorkspace(a.ws, () => D.getPdf(pdf.id));
  assert.match(row!.text, /4,500 page 12/);
  assert.deepEqual([row!.preview_ids.length, row!.looks.length], [10, 0]);
  const cover = (await q1<{ data: Buffer }>("SELECT data FROM images WHERE id = $1", [pdf.cover]))!.data;
  const m = await sharp(cover).metadata();
  assert.ok(m.height! >= 1300 && m.width! <= 1080 && (await sharp(cover).stats()).channels[0].min < 60, "the page is drawn with its text");

  const r = await P.writeDraft(a.ws, { kind: "document", pdfId: pdf.id });
  assert.ok("ids" in r, JSON.stringify(r));
  assert.deepEqual(steps(), ["read_document", "pick_story", "write"], "nothing is spent on designing");
  assert.equal(await credits(a), 80);
  const [p] = await posts(a);
  assert.deepEqual([p.kind, p.pdf_id, p.slide_ids.length, p.agent_trace.design.pages, p.topic.title], ["document", pdf.id, 10, 12, "Cake price list 2027"]);
  await inWorkspace(a.ws, () => P.publishNow(p.id));
  assert.equal(calls.find((c) => c.path.startsWith("/up/"))!.size, file.length, "LinkedIn gets the customer's file");
  const media = calls.find((c) => c.path === "/rest/posts")!.body.content.media;
  assert.match(media.id, /^urn:li:document:/);
  assert.equal(media.title, "Cake price list 2027");
});

test("a scan without text is looked at, also with one page; a rewrite keeps the PDF", async () => {
  const a = await shop("indu");
  const page = await sharp({ create: { width: 1080, height: 1350, channels: 3, background: "#aa8866" } }).jpeg().toBuffer();
  const pdf = await add(a.ws, pdfFromJpegs([page], 1080, 1350));
  assert.ok("ids" in (await P.writeDraft(a.ws, { kind: "document", pdfId: pdf.id, about: "New prices from January" })));
  const read = calls.find((c) => c.body?.text?.format.name === "read_document")!;
  assert.equal(read.body.input[0].content.filter((c: any) => c.type === "input_image").length, 1);
  assert.match(JSON.stringify(calls.find((c) => c.body?.text?.format.name === "pick_story")!.body.input), /New prices from January/);
  const [p] = await posts(a);
  assert.ok("ids" in (await P.rewrite(a.ws, p.id)));
  const [x, ...more] = await posts(a);
  assert.equal(more.length, 0);
  assert.notEqual(x.id, p.id);
  assert.equal(x.pdf_id, pdf.id);
  await inWorkspace(a.ws, () => P.publishNow(x.id));
  assert.match(calls.find((c) => c.path === "/rest/posts")!.body.content.media.id, /document/);
});

test("files that are not a good PDF are refused in plain words and nothing is kept", async () => {
  const a = await shop("jothi");
  const bad: [Buffer, RegExp][] = [
    [Buffer.from("<html>hi</html>"), /not a PDF/],
    [Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(5000, 7)]), /could not be opened/],
    [Buffer.alloc(D.MAX_PDF_BYTES + 1), /too large/],
    [textPdf(Array.from({ length: 101 }, () => "x")), /101 pages/],
  ];
  for (const [f, why] of bad) {
    const r = await inWorkspace(a.ws, () => D.addPdf(f, "x.pdf"));
    assert.ok("error" in r && why.test(r.error), JSON.stringify(r));
  }
  assert.equal((await q("SELECT 1 FROM images WHERE workspace_id = $1", [a.ws])).length, 0);
  // Pages of an extreme shape are drawn small enough.
  const odd = await add(a.ws, textPdf(["wide"], "14000 20"));
  assert.ok(odd.cover);
});

test("another customer cannot use the PDF; unused ones are cleaned up, used ones stay", async () => {
  const [a, b] = [await shop("kala"), await shop("latha")];
  const [used, unused] = [await add(a.ws, textPdf(["one", "two"])), await add(a.ws, textPdf(["three"]))];
  assert.equal(await inWorkspace(b.ws, () => D.getPdf(used.id)), null);
  assert.ok("error" in (await P.writeDraft(b.ws, { kind: "document", pdfId: used.id })));
  assert.equal(await credits(b), 100, "the credits came back");
  assert.ok("ids" in (await P.writeDraft(a.ws, { kind: "document", pdfId: used.id })));
  await q("UPDATE images SET created_at = now() - interval '2 days' WHERE workspace_id = $1", [a.ws]);
  await P.tickAll();
  const left = (await q<{ id: string }>("SELECT id FROM documents WHERE workspace_id = $1", [a.ws])).map((d) => d.id);
  assert.deepEqual(left, [used.id]);
  assert.equal((await q("SELECT 1 FROM images WHERE id = ANY ($1)", [[unused.id, unused.cover]])).length, 0);
  const [p] = await posts(a);
  assert.equal((await q("SELECT 1 FROM images WHERE id = ANY ($1)", [[...p.slide_ids, p.pdf_id]])).length, 3);
});
