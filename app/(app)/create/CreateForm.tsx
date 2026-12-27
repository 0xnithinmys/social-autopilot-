"use client";

import { useActionState, useState } from "react";
import { createPost } from "@/app/actions";
import { KindArt } from "@/components/Kite";
import { LayoutChoice } from "@/components/LayoutPicker";
import { useLive } from "@/components/Live";
import Form from "@/components/Form";
import PdfUpload from "@/components/PdfUpload";
import { type PhotoItem, PhotoPicker } from "@/components/Photos";
import { Say } from "@/components/Say";
import { TopUpButton } from "@/components/TopUp";
import { creditsFor, type Kind, KIND_IDS, KINDS, maxPhotos } from "@/lib/pricing";

export default function CreateForm({ topics, chosen, platforms, photos }: { photos: PhotoItem[]; topics: { id: string; title: string }[]; chosen: string; credits: number; platforms: number }) {
  const [state, action, pending] = useActionState(createPost, null);
  const { credits } = useLive();
  const [kind, setKind] = useState<Kind>("document");
  const [from, setFrom] = useState<"auto" | "list" | "own">(chosen ? "list" : "auto");
  const [mine, setMine] = useState(false);
  const [own, setOwn] = useState(false);
  const [pdf, setPdf] = useState<React.ComponentProps<typeof PdfUpload>["pdf"]>(null);
  const ready = own && kind === "document";
  const [plain, setPlain] = useState(false);
  const [all, setPicked] = useState<string[]>([]);
  const asIs = mine && plain && kind !== "document";
  const max = ready ? 0 : maxPhotos(kind, asIs);
  const picked = all.slice(0, max);
  const cost = creditsFor(kind, platforms);
  const short = cost > credits;
  return (
    <Form action={action} className="form">
      <fieldset>
        <legend>What kind of post?</legend>
        <div className="kinds">
          {KIND_IDS.map((k) => (
            <label key={k}>
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
              <KindArt kind={k} />
              <b>{KINDS[k].name}</b>
              <small>{KINDS[k].about}</small>
              <span>{creditsFor(k, platforms)} credits</span>
            </label>
          ))}
        </div>
      </fieldset>
      {kind === "document" && (
        <fieldset>
          <legend>Who makes the document?</legend>
          <div className="tabs" role="radiogroup" aria-label="Who makes the document">
            <label>
              <input type="radio" name="maker" value="kite" checked={!own} onChange={() => setOwn(false)} />
              <span>Kite designs it</span>
            </label>
            <label>
              <input type="radio" name="maker" value="me" checked={own} onChange={() => setOwn(true)} />
              <span>I have a PDF</span>
            </label>
          </div>
          {own && <PdfUpload pdf={pdf} onPdf={setPdf} />}
        </fieldset>
      )}
      {ready ? (
        <fieldset>
          <legend>Anything to mention?</legend>
          <p>Optional. Kite reads the PDF and writes the post. Your file goes out unchanged.</p>
          <textarea name="about" aria-label="What to mention" rows={3} maxLength={400} placeholder="New prices from January. Ask us for a sample." />
        </fieldset>
      ) : (
        <fieldset>
          <legend>What about?</legend>
          <div className="tabs" role="radiogroup" aria-label="Where the subject comes from">
            {([["auto", "Kite decides"], ["list", "From my topics"], ["own", "I say what"]] as const).map(([id, n]) => (
              <label key={id}>
                <input type="radio" name="from" checked={from === id} disabled={id === "list" && !topics.length} onChange={() => setFrom(id)} />
                <span>{n}</span>
              </label>
            ))}
          </div>
          {from === "list" && (
            <select name="topicId" aria-label="Topic" defaultValue={chosen || topics[0]?.id}>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          )}
          {from === "own" && <textarea name="about" aria-label="Subject" rows={3} maxLength={400} required autoFocus placeholder="We now deliver on Sundays. Order before 6 pm." />}
        </fieldset>
      )}
      {max > 0 && (
        <fieldset>
          <legend>Which photos?</legend>
          <div className="tabs" role="radiogroup" aria-label="Where the photos come from">
            <label>
              <input type="radio" name="photos" value="auto" checked={!mine} onChange={() => setMine(false)} />
              <span>Kite finds them</span>
            </label>
            <label>
              <input type="radio" name="photos" value="mine" checked={mine} onChange={() => setMine(true)} />
              <span>I choose mine</span>
            </label>
          </div>
          {mine && (
            <>
              {kind !== "document" && (
                <div className="tabs" role="radiogroup" aria-label="How the photos are shown">
                  <label>
                    <input type="radio" name="plain" value="0" checked={!plain} onChange={() => setPlain(false)} />
                    <span>In a design, with words</span>
                  </label>
                  <label>
                    <input type="radio" name="plain" value="1" checked={plain} onChange={() => setPlain(true)} />
                    <span>{kind === "single" ? "Just the photo" : "Just the photos"}</span>
                  </label>
                </div>
              )}
              <p className="quiet" aria-live="polite">
                {max === 1 ? "Choose one photo." : `${picked.length} of up to ${max} chosen. ${asIs ? "They appear in this order." : "The first goes on the cover, the others on the pages."}`}
              </p>
              <PhotoPicker photos={photos} max={max} picked={picked} onPick={(change) => setPicked((old) => change(old.slice(0, max)))} />
            </>
          )}
        </fieldset>
      )}
      {max > 0 && !asIs && (
        <fieldset>
          <legend>Which design?</legend>
          <LayoutChoice key={mine ? "photo" : "all"} photoOnly={mine} />
        </fieldset>
      )}
      <div className="dock">
        <p>
          <b>{KINDS[kind].name}</b> uses {cost} credits. You have {credits.toLocaleString("en-IN")}.
        </p>
        {short ? (
          <TopUpButton className="btn credit big">Recharge to write this</TopUpButton>
        ) : (
          <button className="btn ink big" disabled={pending}>
            {pending ? "Starting..." : "Write it"}
          </button>
        )}
        <Say state={pdf && state?.error === "Add your PDF first." ? null : state} />
      </div>
    </Form>
  );
}
