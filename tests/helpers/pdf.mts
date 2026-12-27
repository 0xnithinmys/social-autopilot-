import assert from "node:assert/strict";
import sharp from "sharp";
import { pdfFromJpegs } from "../../lib/pdf";

/** Reads the PDF back by its own table of contents, the way a reader does. */
export async function PDFJS() {
  const pages = await Promise.all(["#ff0000", "#00ff00", "#0000ff"].map((background) => sharp({ create: { width: 1080, height: 1350, channels: 3, background } }).jpeg().toBuffer()));
  const pdf = pdfFromJpegs(pages, 1080, 1350);
  const s = pdf.toString("latin1");
  assert.ok(s.startsWith("%PDF-1."));
  assert.ok(s.trimEnd().endsWith("%%EOF"));
  const xref = Number(s.match(/startxref\s+(\d+)/)![1]);
  assert.equal(s.slice(xref, xref + 4), "xref");
  const offsets = [...s.slice(xref).matchAll(/^(\d{10}) \d{5} n/gm)].map((m) => Number(m[1]));
  offsets.forEach((o, i) => assert.ok(s.slice(o).startsWith(`${i + 1} 0 obj`), `object ${i + 1}`));
  assert.equal(s.match(/\/Type\s*\/Page\b/g)!.length, 3);
  for (const p of pages) assert.ok(pdf.includes(p));
}
