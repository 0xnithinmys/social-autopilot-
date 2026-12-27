"use client";

import { useState } from "react";
import { uploadPdf } from "@/app/actions";
import { IconAlert, IconPlus } from "./icons";

type Pdf = { id: string; name: string; pages: number; cover: string };

/** Takes one finished PDF, chosen or dropped, and shows its first page. */
export default function PdfUpload({ pdf, onPdf }: { pdf: Pdf | null; onPdf: (p: Pdf) => void }) {
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState("");
  const add = async (f: File | undefined) => {
    if (!f || busy) return;
    setProblem("");
    if (f.size > 10_000_000) return setProblem("That PDF is too large. Use one under 10 MB.");
    setBusy(true);
    try {
      const form = new FormData();
      form.set("file", f);
      const r = await uploadPdf(form);
      if ("error" in r) setProblem(r.error);
      else onPdf(r.pdf);
    } catch {
      setProblem("The upload did not finish. Check your connection and try again.");
    }
    setBusy(false);
  };
  return (
    <div className="stack">
      <label
        className={`pdf-add${over ? " over" : ""}${busy ? " busy" : ""}`}
        onDragOver={(e) => (e.preventDefault(), setOver(true))}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => (e.preventDefault(), setOver(false), void add(e.dataTransfer.files[0]))}
      >
        <input type="file" accept="application/pdf,.pdf" disabled={busy} onChange={(e) => (void add(e.target.files?.[0]), (e.target.value = ""))} />
        {pdf ? <img src={`/media/${pdf.cover}.jpg`} alt="First page" /> : <i><IconPlus size={22} /></i>}
        <span aria-live="polite">
          <b>{busy ? "Reading your PDF..." : pdf ? pdf.name : "Add your PDF"}</b>
          <small>{pdf && !busy ? `${pdf.pages} ${pdf.pages === 1 ? "page" : "pages"}. Choose another file to replace it.` : "A brochure, price list or guide. Up to 10 MB and 100 pages."}</small>
        </span>
      </label>
      {problem && (
        <p className="msg bad" role="alert">
          <IconAlert size={15} /> {problem}
        </p>
      )}
      {pdf && <input type="hidden" name="pdfId" value={pdf.id} />}
    </div>
  );
}
