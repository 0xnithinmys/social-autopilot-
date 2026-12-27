// Reads one PDF in its own thread: a broken or hostile file can only stop this thread, never the app (lib/documents.ts ends it).
import { parentPort, workerData } from "node:worker_threads";
import { PDFiumLibrary } from "@hyzyla/pdfium";

const { bytes, previews, maxPages, textLimit } = workerData;
try {
  const lib = await PDFiumLibrary.init();
  const doc = await lib.loadDocument(bytes);
  const pages = doc.getPageCount();
  const images = [];
  let text = "";
  if (pages <= maxPages)
    for (let i = 0; i < pages && (i < previews || text.length < textLimit); i++) {
      const page = doc.getPage(i);
      if (text.length < textLimit) text += `${page.getText()}\n`;
      if (i < previews) {
        const { originalWidth: w, originalHeight: h } = page.getOriginalSize();
        const r = await page.render({ scale: Math.min(1080 / w, 1350 / h), render: "bitmap" });
        images.push({ width: r.width, height: r.height, data: new Uint8Array(r.data) });
      }
      page.close();
    }
  parentPort.postMessage({ pages, text: text.slice(0, textLimit), images }, images.map((i) => i.data.buffer));
} catch (e) {
  parentPort.postMessage({ error: e instanceof Error ? e.message : String(e) });
}
