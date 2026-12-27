"use client";

import { useActionState, useState } from "react";
import { changePostLayout } from "@/app/actions";
import Form from "./Form";
import { type PhotoItem, PhotoPicker } from "./Photos";
import { Say } from "./Say";
import { CATALOG, LAYOUT_IDS, type LayoutId } from "@/lib/studio/catalog";

const Tile = ({ id, children }: { id: LayoutId; children: React.ReactNode }) => (
  <label className="lay" title={`Best for ${CATALOG[id].best}`}>
    {children}
    <img src={`/layouts/${id}.jpg`} alt="" width={216} height={270} loading="lazy" />
    <span>{CATALOG[id].name}</span>
  </label>
);

/** Brand settings: let the agent choose from everything, or only from the layouts ticked here. */
export function LayoutSettings({ chosen }: { chosen: string[] }) {
  const [mine, setMine] = useState(chosen.length > 0);
  const [picked, setPicked] = useState<string[]>(chosen);
  return (
    <div>
      <div className="tabs" role="radiogroup" aria-label="How designs are chosen">
        <label><input type="radio" name="layoutMode" value="auto" checked={!mine} onChange={() => setMine(false)} /><span>Kite picks the best one</span></label>
        <label><input type="radio" name="layoutMode" value="mine" checked={mine} onChange={() => setMine(true)} /><span>Only the ones I tick</span></label>
      </div>
      {mine && (
        <>
          <div className="lays">
            {LAYOUT_IDS.map((id) => (
              <Tile key={id} id={id}>
                <input type="checkbox" name="layouts" value={id} checked={picked.includes(id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, id] : p.filter((x) => x !== id)))} />
              </Tile>
            ))}
          </div>
          <p className="quiet" aria-live="polite">{picked.length ? `${picked.length} chosen. Tick 4 or more to keep the feed varied.` : "Nothing ticked yet, so Kite still picks from all of them."}</p>
        </>
      )}
    </div>
  );
}

/** Create page: Auto, or one layout for this post. */
export function LayoutChoice({ photoOnly = false }: { photoOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className="tabs" role="radiogroup" aria-label="Design">
        <label><input type="radio" name="layoutMode" checked={!open} onChange={() => setOpen(false)} /><span>Kite picks</span></label>
        <label><input type="radio" name="layoutMode" checked={open} onChange={() => setOpen(true)} /><span>I choose</span></label>
      </div>
      {open && (
        <div className="lays">
          {LAYOUT_IDS.filter((id) => !photoOnly || CATALOG[id].picture).map((id, i) => (
            <Tile key={id} id={id}>
              <input type="radio" name="layout" value={id} defaultChecked={!i} />
            </Tile>
          ))}
        </div>
      )}
    </div>
  );
}

/** Post page: redraw this post in another layout. */
export function ChangeLayout({ postId, current, hasPicture, photos }: { postId: string; current?: string; hasPicture: boolean; photos: PhotoItem[] }) {
  const [state, action, pending] = useActionState(changePostLayout.bind(null, postId), null);
  const [mine, setMine] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const list = LAYOUT_IDS.filter((id) => !mine || CATALOG[id].picture);
  return (
    <Form action={action} className="stack">
      <div className="tabs" role="radiogroup" aria-label="Photo">
        <label><input type="radio" name="photos" checked={!mine} onChange={() => (setMine(false), setPicked([]))} /><span>Keep the photo</span></label>
        <label><input type="radio" name="photos" checked={mine} onChange={() => setMine(true)} /><span>Use my photo</span></label>
      </div>
      {mine && <PhotoPicker photos={photos} max={1} picked={picked} onPick={setPicked} />}
      <div className="lays small" key={mine ? "photo" : "all"}>
        {list.map((id, i) => (
          <Tile key={id} id={id}>
            <input type="radio" name="layout" value={id} defaultChecked={list.includes(current as LayoutId) ? id === current : !i} />
          </Tile>
        ))}
      </div>
      <p className="quiet">{hasPicture || mine ? "Changing the design uses no credits." : "Changing the design uses no credits. Bento, Poster, Split, Magazine and Arch need a new picture, so they take longer."}</p>
      <button className="btn ink" disabled={pending || (mine && !picked.length)}>{pending ? "Redrawing..." : "Use this design"}</button>
      <Say state={state} />
    </Form>
  );
}
