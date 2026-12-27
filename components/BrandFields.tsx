import type { Brand } from "@/lib/brand";

const Text = ({ brand, name, label, small, max = 300, required }: { brand: Brand; name: "companyName" | "website" | "supportEmail" | "phone" | "tagline" | "audience" | "regions"; label: string; small?: string; max?: number; required?: boolean }) => (
  <div className="field">
    <label htmlFor={name}>
      {label} {small && <small>{small}</small>}
    </label>
    <input id={name} name={name} type="text" defaultValue={brand[name]} maxLength={max} required={required} />
  </div>
);
const Lines = ({ brand, name, label, small, rows = 5 }: { brand: Brand; name: "services" | "facts" | "hashtags" | "bannedPhrases" | "feedback"; label: string; small: string; rows?: number }) => (
  <div className="field">
    <label htmlFor={name}>
      {label} <small>{small}</small>
    </label>
    <textarea id={name} name={name} className="grow" rows={rows} defaultValue={brand[name].join("\n")} />
  </div>
);

// The same fields in onboarding and on the Brand page.
export const CompanyFields = ({ brand }: { brand: Brand }) => (
  <>
    <div className="two">
      <Text brand={brand} name="companyName" label="Business name" max={80} required />
      <Text brand={brand} name="tagline" label="What you are" small="shown on some images" max={60} />
      <Text brand={brand} name="website" label="Website" small="optional" />
      <Text brand={brand} name="supportEmail" label="Contact email" small="shown in posts" max={120} />
      <Text brand={brand} name="phone" label="Phone" small="shown when there is no website" max={40} />
      <Text brand={brand} name="regions" label="Where your customers are" />
    </div>
    <Text brand={brand} name="audience" label="Who buys from you" max={400} />
  </>
);
export const OfferFields = ({ brand }: { brand: Brand }) => (
  <>
    <Lines brand={brand} name="services" label="Services or products" small="one per line" rows={7} />
    <Lines brand={brand} name="facts" label="Facts Kite may state about you" small="one per line. Nothing else is ever claimed" rows={5} />
  </>
);
export const VoiceFields = ({ brand }: { brand: Brand }) => (
  <>
    <div className="field">
      <label htmlFor="voice">How you sound</label>
      <textarea id="voice" name="voice" rows={3} defaultValue={brand.voice} maxLength={800} />
    </div>
    <div className="two">
      <Lines brand={brand} name="hashtags" label="Your hashtags" small="one per line; the first is on every post" rows={3} />
      <Lines brand={brand} name="bannedPhrases" label="Words to avoid" small="one per line" rows={3} />
    </div>
    <Lines brand={brand} name="feedback" label="Your rules" small="one per line, for example: Never mention prices" rows={3} />
  </>
);
export const LogoField = ({ brand }: { brand: Brand }) => {
  const dark = !brand.logoOnLight && !!brand.logoOnDark;
  const logo = brand.logoOnLight || brand.logoOnDark;
  return (
    <div className="logo-field">
      {logo ? <img src={logo} alt="Your logo" className={dark ? "on-dark" : ""} /> : <span className="quiet">No logo yet. Your name is used instead.</span>}
      <div className="field">
        <label htmlFor="logo">
          {logo ? "Change the logo" : "Upload your logo"} <small>PNG with a clear background works best, up to 3 MB</small>
        </label>
        <input id="logo" name="logo" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" />
        {logo && (
          <label className="tick">
            <input type="checkbox" name="removeLogo" value="1" /> Remove the logo
          </label>
        )}
      </div>
    </div>
  );
};
export const ColorFields = ({ brand, onChange }: { brand: Brand; onChange?: (k: keyof Brand["colors"], v: string) => void }) => (
  <div className="colors">
    {([["colorAccent", "accent", "Main colour"], ["colorAccent2", "accent2", "Second colour"], ["colorBackground", "background", "Dark background"]] as const).map(([name, key, label]) => (
      <label className="swatch" key={name}>
        <input name={name} type="color" defaultValue={brand.colors[key]} onChange={(e) => onChange?.(key, e.target.value)} />
        {label}
      </label>
    ))}
  </div>
);
