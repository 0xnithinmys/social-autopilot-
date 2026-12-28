import ActionButton from "@/components/ActionButton";
import { ComingSoon } from "@/components/ComingSoon";
import { LinkedInChoice } from "@/components/LinkedInChoice";
import { PageHead } from "@/components/PageHead";
import { PlatformIcon } from "@/components/icons";
import { XHandle } from "@/components/XHandle";
import { byHand, listConnections } from "@/lib/accounts";
import { withUser } from "@/lib/auth";
import { activePlatforms, linkedInPagesOpen, platformConfigured, upcomingPlatforms } from "@/lib/env";
import { daysUntil, PLATFORM_LABEL } from "@/lib/format";
import type { Choice } from "@/lib/platforms/instagram";
import type { Org } from "@/lib/platforms/linkedin";
import { chooseInstagramAccount, chooseLinkedInPage, disconnect } from "../../actions";
import { CloseForm, PasswordForm } from "./forms";

export const metadata = { title: "Settings" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; on?: string }> }) {
  const { ok, error, on } = await searchParams;
  return withUser(async (u) => {
    const conns = await listConnections();
    return (
      <>
        <PageHead title="Settings" about={`${u.name}, ${u.email}`} />
        <div className="settings">
          {activePlatforms().map((p) => {
            const c = conns.find((x) => x.platform === p);
            const left = daysUntil(c?.expires_at);
            const orgs = p === "linkedin" ? ((c?.meta?.orgs as Org[] | undefined) ?? []) : [];
            const choices = p === "instagram" ? ((c?.meta?.accounts as Choice[] | undefined) ?? []) : [];
            const personal = p === "linkedin" && !!c?.account_id.startsWith("urn:li:person:");
            const hand = byHand(c);
            const ended = left !== null && left < 0;
            return (
              <section key={p}>
                <h2>
                  <PlatformIcon platform={p} size={20} /> {PLATFORM_LABEL[p]}
                </h2>
                <div className="stack">
                  {ok === p && <p className="msg ok">Connected. Kite now posts on your plan.</p>}
                  {error && p === (on ?? "linkedin") && <p className="msg bad">{error}</p>}
                  {c ? (
                    <>
                      {hand ? <p>Kite writes for <b>{c.account_name}</b>. You publish each post on X with one tap.</p> : <p>
                        Posting as <b>{c.account_name}</b>
                        {p === "linkedin" && (personal ? ", your own profile" : ", a company page")}.{" "}
                        {ended ? <b className="red">The access has ended. Connect again.</b> : left === null || c.has_refresh || p !== "linkedin" ? "The access renews by itself." : `The access lasts ${left} more days, then you sign in once more.`}
                      </p>}
                      {p === "x" && !hand && <p className="quiet">X charges for reading views and likes, so Kite does not collect them there.</p>}
                      {personal && <p className="quiet">LinkedIn does not share views and likes of personal posts with apps. {linkedInPagesOpen() ? "As a company page, Kite can see them and learn from them." : "Posting as a company page is coming soon."}</p>}
                      {orgs.length > 1 && (
                        <form action={chooseLinkedInPage} className="join">
                          <select name="urn" defaultValue={c.account_id} aria-label="Company page">
                            {orgs.map((o) => (
                              <option key={o.urn} value={o.urn}>
                                {o.name}
                              </option>
                            ))}
                          </select>
                          <button className="btn">Post as this page</button>
                        </form>
                      )}
                      {choices.length > 1 && (
                        <form action={chooseInstagramAccount} className="join">
                          <select name="id" defaultValue={c.account_id} aria-label="Instagram account">
                            {choices.map((o) => (
                              <option key={o.id} value={o.id}>
                                @{o.username}
                              </option>
                            ))}
                          </select>
                          <button className="btn">Post as this account</button>
                        </form>
                      )}
                      <div className="row">
                        {p === "linkedin" && (!personal || linkedInPagesOpen()) && (
                          <a className="btn" href={`/api/auth/linkedin/start?as=${personal ? "page" : "person"}`}>
                            {personal ? "Post as a company page" : "Post as myself"}
                          </a>
                        )}
                        {(!hand || platformConfigured(p)) && <a className={`btn${ended ? " ink" : ""}`} href={`/api/auth/${p}/start${p === "linkedin" ? `?as=${personal || !linkedInPagesOpen() ? "person" : "page"}` : ""}`}>
                          {hand ? "Let Kite post by itself" : "Connect again"}
                        </a>}
                        <ActionButton action={disconnect.bind(null, p)} label="Disconnect" busy="Disconnecting..." className="btn plain red" ask={{ title: `Disconnect ${PLATFORM_LABEL[p]}?`, text: "Kite stops posting there. Posts that are already out stay there.", yes: "Disconnect", danger: true }} />
                      </div>
                    </>
                  ) : p === "linkedin" ? (
                    <LinkedInChoice ready={platformConfigured(p)} />
                  ) : platformConfigured(p) ? (
                    <>
                      <a className="btn ink" href={`/api/auth/${p}/start`}>
                        Connect {PLATFORM_LABEL[p]}
                      </a>
                      <p className="quiet">{p === "instagram" ? "Sign in with Instagram or Facebook, then choose your business and your Instagram account. It must be a Business or Creator account. " : ""}Each platform after the first adds half the credits of a post.</p>
                    </>
                  ) : p === "x" ? (
                    <XHandle />
                  ) : (
                    <p className="msg">Opens soon.</p>
                  )}
                </div>
              </section>
            );
          })}
          {upcomingPlatforms().length > 0 && (
            <section>
              <h2>More platforms</h2>
              <ComingSoon />
            </section>
          )}
          <section>
            <h2>Password</h2>
            <PasswordForm email={u.email} />
          </section>
          <section>
            <h2>Delete account</h2>
            <details className="fold">
              <summary>Delete everything for good</summary>
              <p>
                Your topics, drafts, plan, saved payment method and {u.credits.toLocaleString("en-IN")} credits are deleted. Posts that are already out stay there. We keep only the payment records that tax law asks for.
              </p>
              <CloseForm />
            </details>
          </section>
        </div>
      </>
    );
  });
}
