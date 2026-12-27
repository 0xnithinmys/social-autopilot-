import "server-only";
import path from "node:path";
import { Worker } from "node:worker_threads";
import sharp from "sharp";
import { q, q1 } from "./db";
import { saveImage } from "./image/render";
import { wid } from "./tenant";

/** A PDF the customer made themselves, such as a brochure or a price list. LinkedIn gets the file unchanged. */
export type Pdf = { id: string; name: string; pages: number; cover: string };
type Row = { id: string; name: string; pages: number; text: string; preview_ids: string[] };
type Read = { pages: number; text: string; images: { width: number; height: number; data: Uint8Array }[] };

export const MAX_PDF_BYTES = 10_000_000;
export const MAX_PDF_PAGES = 100;
const PREVIEWS = 10;
const SECONDS = 25;

function read(file: Buffer): Promise<Read> {
  return new Promise((ok, no) => {
    const script = path.join(process.cwd(), "workers", "read-pdf.mjs");
    const w = new Worker(/* turbopackIgnore: true */ script, { workerData: { bytes: new Uint8Array(file), previews: PREVIEWS, maxPages: MAX_PDF_PAGES, textLimit: 12_000 } });
    const timer = setTimeout(() => (no(new Error("too slow")), void w.terminate()), SECONDS * 1000);
    const end = (f: () => void) => (clearTimeout(timer), f(), void w.terminate());
    w.once("message", (m: Read | { error: string }) => end(() => ("error" in m ? no(new Error(m.error)) : ok(m))));
    w.once("error", (e) => end(() => no(e)));
    w.once("exit", () => end(() => no(new Error("stopped"))));
  });
}

/** Checks a PDF, takes its text and draws its first pages for the preview. Unused ones are cleaned up after a day. */
export async function addPdf(file: Buffer, name: string): Promise<{ pdf: Pdf } | { error: string }> {
  if (file.length > MAX_PDF_BYTES) return { error: "That PDF is too large. Use one under 10 MB." };
  if (!file.subarray(0, 1024).includes("%PDF-")) return { error: "That file is not a PDF." };
  let r: Read;
  try {
    r = await read(file);
  } catch (e) {
    console.warn("[pdf]", e instanceof Error ? e.message : e);
    return { error: /password|security/i.test(String(e)) ? "That PDF is locked with a password. Save a copy without one and try again." : "That PDF could not be opened. Save it again as a PDF and try once more." };
  }
  if (r.pages > MAX_PDF_PAGES) return { error: `That PDF has ${r.pages} pages. Use one with at most ${MAX_PDF_PAGES}.` };
  if (!r.images.length) return { error: "That PDF has no pages." };
  const previews: string[] = [];
  for (const i of r.images) previews.push(await saveImage(await sharp(i.data, { raw: { width: i.width, height: i.height, channels: 4 } }).flatten({ background: "#ffffff" }).jpeg({ quality: 86 }).toBuffer()));
  const id = await saveImage(file, "application/pdf");
  const title = name.replace(/\.pdf$/i, "").replace(/[_\s]+/g, " ").trim().slice(0, 100) || "Document";
  await q("INSERT INTO documents (id, workspace_id, name, pages, text, preview_ids) VALUES ($1, $2, $3, $4, $5, $6)", [id, wid(), title, r.pages, r.text.replace(/\u0000/g, "").trim(), previews]);
  return { pdf: { id, name: title, pages: r.pages, cover: previews[0] } };
}

/** The document with its first pages as pictures, for the AI to look at when there is little text to read. */
export async function getPdf(id: string): Promise<(Row & { looks: string[] }) | null> {
  const d = await q1<Row>("SELECT id, name, pages, text, preview_ids FROM documents WHERE id = $1 AND workspace_id = $2", [id, wid()]);
  if (!d) return null;
  const rows = d.text.length > 300 ? [] : await q<{ id: string; data: Buffer }>("SELECT id, data FROM images WHERE workspace_id = $1 AND id = ANY ($2)", [wid(), d.preview_ids.slice(0, 4)]);
  const looks = await Promise.all(d.preview_ids.map((p) => rows.find((r) => r.id === p)).filter((r) => !!r).map(async (r) => `data:image/jpeg;base64,${(await sharp(r!.data).resize(900, 900, { fit: "inside" }).jpeg({ quality: 78 }).toBuffer()).toString("base64")}`));
  return { ...d, looks };
}
