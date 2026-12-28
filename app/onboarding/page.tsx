import Link from "next/link";
import { redirect } from "next/navigation";
import BuyCredits from "@/components/BuyCredits";
import { ComingSoon } from "@/components/ComingSoon";
import { LinkedInChoice } from "@/components/LinkedInChoice";
import { KiteMark, Logo } from "@/components/Kite";
import PlanForm from "@/components/PlanForm";
import { XHandle } from "@/components/XHandle";
import { PlatformIcon } from "@/components/icons";
import { listConnections } from "@/lib/accounts";
import { withUser } from "@/lib/auth";
import { getBilling, paymentsReady } from "@/lib/billing";
import { getSettings } from "@/lib/brand";
import { q } from "@/lib/db";
import { PLATFORM_LABEL } from "@/lib/format";
import { activePlatforms, gstPercent, platformConfigured } from "@/lib/env";
import { localParts } from "@/lib/schedule";
import { wid } from "@/lib/tenant";
import { logout } from "../(auth)/actions";
import { choosePlan, connectLater, finish } from "./actions";
import { BusinessForm, ReviewForm, TopicsForm } from "./forms";

export const metadata = { title: "Set up" };

const STEPS = [
  ["Your business", "Tell Kite about your business", "It takes about three minutes. You can change everything later."],
  ["Check", "Is this right?", "Kite writes from these details, so correct anything that is off."],
  ["Topics", "What should your posts be about?", "Untick what does not fit. The rest is your topic list, and Kite adds to it when it runs low."],
  ["Plan", "How often do you want to post?", "Posting steadily is what grows your reach. Start with a pace you can keep."],
  ["Connect", "Connect your accounts", "Kite posts for you, only on your plan. You can disconnect at any time."],
  ["Fly", "Ready to fly", "You pay only for posts that are made."],
] as const;

export default async function Onboarding({ searchParams }: { searchParams: Promise<{ step?: string; error?: string; ok?: string }> }) {
  const sp = await searchParams;
  return withUser(async (u) => {
    if (u.onboarded) redirect("/");
    const step = Math.min(Math.max(1, Number(sp.step) || u.step), u.step, 6);
    const [{ brand, plan }, conns, bill] = await Promise.all([getSettings(), listConnections(), getBilling()]);
    const topics = step === 3 ? await q<{ id: string; title: string; service: string; source: string }>("SELECT id, title, service, source FROM topics WHERE workspace_id = $1 ORDER BY (source = 'user') DESC, created_at, title", [wid()]) : [];
    const names = conns.map((c) => `${PLATFORM_LABEL[c.platform]} is connected as ${c.account_name}`);
    const others = activePlatforms().filter((p) => p !== "linkedin" && platformConfigured(p));
    const [, title, about] = STEPS[step - 1];
    const platforms = Math.max(1, conns.length);
    return (
      <div className="setup">
        <header>
          <Logo size={30} />
          <form action={logout}>
            <button className="btn plain sm">Sign out</button>
          </form>
        </header>
        <ol className="setup-line" aria-label="Setup steps" style={{ "--at": `${((step - 0.5) / STEPS.length) * 100}%` } as React.CSSProperties}>
          <i aria-hidden="true">
            <KiteMark size={34} />
          </i>
          {STEPS.map(([name], i) => (
            <li key={name} className={i + 1 === step ? "on" : i + 1 < step ? "done" : ""} aria-current={i + 1 === step ? "step" : undefined}>
              {i + 1 <= u.step && i + 1 !== step ? <Link href={`/onboarding?step=${i + 1}`}>{name}</Link> : <span>{name}</span>}
            </li>
          ))}
        </ol>
        <main className={step === 4 ? "wide" : ""}>
          <h1>{title}</h1>
          <p className="lead">{about}</p>
          {sp.error && <p className="msg bad">{sp.error}</p>}
          {step === 1 && <BusinessForm website={brand.website} done={u.step > 1} />}
          {step === 2 && <ReviewForm brand={brand} />}
          {step === 3 && <TopicsForm topics={topics} />}
          {step === 4 && <PlanForm plan={plan} timeZone={brand.timeZone} platforms={platforms} credits={u.credits} today={localParts(new Date(), brand.timeZone).day} action={choosePlan} submit="Continue" busy="Saving..." back />}
          {step === 5 && (
            <div className="stack">
              {names.map((n) => <p key={n} className="msg ok">{n}.</p>)}
              {activePlatforms().includes("linkedin") && <LinkedInChoice ready={platformConfigured("linkedin")} />}
              {others.length > 0 && (
                <div className="row">
                  {others.map((p) => (
                    <a key={p} className="btn" href={`/api/auth/${p}/start`}>
                      <PlatformIcon platform={p} size={18} /> Connect {PLATFORM_LABEL[p]}
                    </a>
                  ))}
                </div>
              )}
              {activePlatforms().includes("x") && !platformConfigured("x") && !conns.some((c) => c.platform === "x") && <XHandle />}
              <ComingSoon />
              <form action={connectLater} className="row">
                <Link className="btn big" href="/onboarding?step=4">
                  Back
                </Link>
                <button className={names.length ? "btn ink big" : "btn big"}>{names.length ? "Continue" : "Connect later"}</button>
                {!names.length && <span className="quiet">Your posts wait as drafts until an account is connected.</span>}
              </form>
            </div>
          )}
          {step === 6 && (
            <>
              <form action={finish} className="first">
                <div>
                  <h2>Your first post is on us</h2>
                  <p>
                    You have {u.credits} free credits{names.length ? `, and ${names.join(", ")}` : ""}. Kite writes it now, in about a minute.
                  </p>
                </div>
                <div className="row">
                  <Link className="btn big" href="/onboarding?step=5">
                    Back
                  </Link>
                  <button className="btn ink big">Write my first post</button>
                </div>
              </form>
              <h2 className="then">Keep it going for the whole month</h2>
              <BuyCredits open={paymentsReady()} gstPercent={gstPercent()} contact={bill.contact ?? ""} hasAuto={!!bill.token_id} credits={u.credits} plan={plan} platforms={platforms} />
            </>
          )}
        </main>
      </div>
    );
  }, "verified");
}
