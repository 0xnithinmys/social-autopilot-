"use client";

import { useActionState, useState } from "react";
import { ColorFields, CompanyFields, LogoField, OfferFields, VoiceFields } from "@/components/BrandFields";
import { LayoutSettings } from "@/components/LayoutPicker";
import Form from "@/components/Form";
import { Say } from "@/components/Say";
import type { Brand } from "@/lib/brand";
import { type ActionState, saveBrandSettings } from "../../actions";

const Section = ({ title, about, children }: { title: string; about: string; children: React.ReactNode }) => (
  <section>
    <div>
      <h2>{title}</h2>
      <p>{about}</p>
    </div>
    <div className="stack">{children}</div>
  </section>
);

export default function BrandForm({ brand }: { brand: Brand }) {
  const [c, setC] = useState(brand.colors);
  const [touched, setTouched] = useState(false);
  const [state, action, pending] = useActionState(async (prev: ActionState, form: FormData) => {
    const said = await saveBrandSettings(prev, form);
    if (said?.ok) setTouched(false);
    return said;
  }, null);
  return (
    <Form action={action} onChange={() => setTouched(true)} className="settings">
      <Section title="Business" about="Used in the last line of posts and on the images.">
        <CompanyFields brand={brand} />
      </Section>
      <Section title="Services and facts" about="Kite takes turns between your services, and claims nothing that is not in your facts.">
        <OfferFields brand={brand} />
      </Section>
      <Section title="Voice" about="How posts sound, and rules they always follow.">
        <VoiceFields brand={brand} />
      </Section>
      <Section title="Look" about="Your logo and colours, used on every image.">
        <div className="swatch-card" style={{ background: c.background, color: c.text }} aria-hidden="true">
          <b>
            Your next post, <span style={{ color: c.accent }}>in your colours</span>
          </b>
          <small style={{ color: c.accent2 }}>{brand.companyName}</small>
          <i style={{ background: c.accent }} />
        </div>
        <ColorFields brand={brand} onChange={(k, v) => setC((o) => ({ ...o, [k]: v }))} />
        <LogoField key={`${brand.logoOnLight}${brand.logoOnDark}`} brand={brand} />
      </Section>
      <Section title="Designs" about="Let Kite choose for each post, or tick the ones you like.">
        <LayoutSettings chosen={brand.layouts ?? []} />
      </Section>
      <div className={`dock${touched || pending || state?.error ? "" : " rest"}`}>
        <p>{touched ? "You have changes that are not saved." : "Everything is saved."}</p>
        <button className="btn ink big" disabled={pending}>
          {pending ? "Saving..." : "Save changes"}
        </button>
        <Say state={state} />
      </div>
    </Form>
  );
}
