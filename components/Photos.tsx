"use client";

import { useRef, useState } from "react";
import { deletePhoto, uploadPhoto } from "@/app/actions";
import ActionButton from "./ActionButton";
import { IconPlus, IconTrash } from "./icons";
import { toast } from "./Toaster";

export type PhotoItem = { id: string; thumb: string; about: string };

/** Makes a phone photo small enough to send quickly, the right way up. */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, 1800 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  [c.width, c.height] = [Math.round(img.width * k), Math.round(img.height * k)];
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), "image/jpeg", 0.88));
}

/** The dashed tile that takes one or many photos, chosen or dropped on it. */
function AddPhotos({ onAdded }: { onAdded?: (id: string) => void }) {
  const [at, setAt] = useState<[number, number] | null>(null);
  const [over, setOver] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const add = async (files: File[]) => {
    if (!files.length || at) return;
    let done = 0;
    let problem = "";
    for (const [i, f] of files.entries()) {
      setAt([i + 1, files.length]);
      try {
        const form = new FormData();
        form.set("file", await shrink(f), "photo.jpg");
        const r = await uploadPhoto(form);
        if ("error" in r) problem = r.error;
        else {
          done++;
          onAdded?.(r.photo.id);
        }
      } catch {
        problem = `${f.name} could not be read. Use a JPG, PNG or WebP.`;
      }
    }
    setAt(null);
    if (box.current) box.current.value = "";
    if (done) toast({ text: done === 1 ? "Photo added." : `${done} photos added.` });
    if (problem) toast({ text: problem, tone: "bad" });
  };
  return (
    <label
      className={`photo-add${over ? " over" : ""}`}
      onDragOver={(e) => (e.preventDefault(), setOver(true))}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => (e.preventDefault(), setOver(false), void add([...e.dataTransfer.files].filter((f) => f.type.startsWith("image/"))))}
    >
      <input ref={box} type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={!!at} onChange={(e) => void add([...(e.target.files ?? [])])} />
      <IconPlus size={20} />
      <span aria-live="polite">{at ? (at[1] > 1 ? `Adding ${at[0]} of ${at[1]}` : "Adding...") : "Add photos"}</span>
    </label>
  );
}

/** Brand page: every photo Kite may use. */
export function PhotoLibrary({ photos }: { photos: PhotoItem[] }) {
  return (
    <div className="photos">
      <AddPhotos />
      {photos.map((p) => (
        <figure key={p.id} className="photo">
          <img src={`/media/${p.thumb}.jpg`} alt={p.about || "Your photo"} title={p.about} width={320} height={320} loading="lazy" />
          <ActionButton
            action={deletePhoto.bind(null, p.id)} label={<span className="hide">Remove this photo</span>} busy="" className="icon-btn photo-x" icon={<IconTrash size={15} />}
            ask={{ title: "Remove this photo?", text: "Kite stops using it. Posts already made keep their picture.", yes: "Remove", danger: true }}
          />
        </figure>
      ))}
    </div>
  );
}

/** Choose photos for one post. The number shows the order; the first one goes on the front. */
export function PhotoPicker({ photos, max, picked, onPick }: { photos: PhotoItem[]; max: number; picked: string[]; onPick: (change: (old: string[]) => string[]) => void }) {
  const toggle = (id: string) => onPick((old) => (old.includes(id) ? old.filter((x) => x !== id) : max === 1 ? [id] : old.length < max ? [...old, id] : old));
  const full = max > 1 && picked.length >= max;
  return (
    <>
      <div className="photos small">
        <AddPhotos onAdded={(id) => onPick((old) => (max === 1 ? [id] : old.length < max ? [...old, id] : old))} />
        {photos.map((p, i) => {
          const n = picked.indexOf(p.id);
          return (
            <label key={p.id} className={`photo${full && n < 0 ? " off" : ""}`}>
              <input type="checkbox" checked={n >= 0} disabled={full && n < 0} onChange={() => toggle(p.id)} aria-label={p.about || `Photo ${i + 1}`} />
              <img src={`/media/${p.thumb}.jpg`} alt="" title={p.about} width={320} height={320} loading="lazy" />
              {n >= 0 && <b>{max > 1 ? n + 1 : "✓"}</b>}
            </label>
          );
        })}
      </div>
      {picked.map((id) => (
        <input key={id} type="hidden" name="photoIds" value={id} />
      ))}
    </>
  );
}
