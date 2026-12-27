"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import type { Brand } from "@/lib/brand";
import { suggestTopics } from "@/app/actions";
import { Back } from "@/components/Back";
import { CompanyFields, LogoField, OfferFields } from "@/components/BrandFields";
import ColorFields from "@/components/Colors";
import Form from "@/components/Form";
import { Say } from "@/components/Say";
import { keepTopics, readBusiness, reviewBusiness } from "./actions";

/** `done`: the business was read before, so the customer can go on without reading it again, which would replace their changes. */
export function BusinessForm({ website, done }: { website: string; done: boolean }) {
  const [state, action, pending] = useActionState(readBusiness, null);
  const [how, setHow] = useState<"site" | "about">(done && !website ? "about" : "site");
  return (
    <Form action={action} className="stack">
      <div className="tabs" role="radiogroup" aria-label="How Kite learns about you">
        {([["site", "Read my website"], ["about", "I describe it"]] as const).map(([id, n]) => (
          <label key={id}>
            <input type="radio" name="how" value={id} checked={how === id} onChange={() => setHow(id)} />
            <span>{n}</span>
          </label>
        ))}
      </div>
      {how === "site" ? (
        <div className="field">
          <label htmlFor="website">Website address</label>
          <input id="website" name="website" type="text" inputMode="url" autoComplete="url" placeholder="www.yourbusiness.in" defaultValue={website} required />
        </div>
      ) : (
        <div className="field">
          <label htmlFor="about">
            What do you do, and who buys from you? <small>add your business name, city and contact details</small>
          </label>
          <textarea id="about" name="about" rows={6} minLength={30} maxLength={6000} required placeholder="We are Anand Bakery in Coimbatore. We bake birthday and wedding cakes to order..." />
        </div>
      )}
      <div className="field">
        <label htmlFor="topics">
          Topics you want to post about <small>optional, one per line. Kite suggests more</small>
        </label>
        <textarea id="topics" name="topics" rows={3} />
      </div>
      <div className="row">
        <button className="btn ink big" disabled={pending}>
          {pending ? "Reading, about 15 seconds..." : done ? "Read it again" : "Continue"}
        </button>
        {done && !pending && (
          <Link className="btn big" href="/onboarding?step=2">
            Keep my details, next
          </Link>
        )}
        <Say state={state} />
      </div>
    </Form>
  );
}

export function ReviewForm({ brand }: { brand: Brand }) {
  const [state, action, pending] = useActionState(reviewBusiness, null);
  return (
    <Form action={action} className="stack">
      <CompanyFields brand={brand} />
      <OfferFields brand={brand} />
      <LogoField brand={brand} />
      <div>
        <span className="label">Your colours</span>
        <ColorFields brand={brand} />
      </div>
      <div className="row">
        <button className="btn ink big" disabled={pending}>
          {pending ? "Making your topic list, about 15 seconds..." : "This is right, continue"}
        </button>
        <Back disabled={pending} />
        <Say state={state} />
      </div>
    </Form>
  );
}

export function TopicsForm({ topics }: { topics: { id: string; title: string; service: string; source: string }[] }) {
  const [state, action, pending] = useActionState(keepTopics, null);
  const [more, suggest, thinking] = useActionState(suggestTopics, null);
  return (
    <Form action={action} className="stack">
      <div className="field">
        <label htmlFor="topics">
          Your own topics <small>one per line. These are used first</small>
        </label>
        <textarea id="topics" name="topics" rows={3} />
      </div>
      <div className="topic-pick">
        {topics.map((t) => (
          <label key={t.id} className="tick">
            <input type="hidden" name="shown" value={t.id} />
            <input type="checkbox" name="keep" value={t.id} defaultChecked />
            <span>
              {t.title} {t.source === "user" ? <small>yours</small> : t.service ? <small>{t.service}</small> : null}
            </span>
          </label>
        ))}
        {!topics.length && <p className="quiet">No suggestions yet. Write your own above, or ask for some.</p>}
      </div>
      <div className="row">
        <button className="btn ink big" disabled={pending}>
          {pending ? "Saving..." : "Save topics and continue"}
        </button>
        <Back disabled={pending} />
        <button type="button" className="btn big" onClick={() => startTransition(() => suggest())} disabled={thinking}>
          {thinking ? "Thinking..." : "Suggest more"}
        </button>
        <Say state={state ?? more} />
      </div>
    </Form>
  );
}
