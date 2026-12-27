import ActionButton from "@/components/ActionButton";
import { LinkedInChoice } from "@/components/LinkedInChoice";
import { PageHead } from "@/components/PageHead";
import { PlatformIcon } from "@/components/icons";
import { listConnections } from "@/lib/accounts";
import { withUser } from "@/lib/auth";
import { activePlatforms, linkedInPagesOpen, platformConfigured } from "@/lib/env";
import { daysUntil, PLATFORM_LABEL } from "@/lib/format";
import type { Org } from "@/lib/platforms/linkedin";
import { chooseLinkedInPage, disconnect } from "../../actions";
import { CloseForm, PasswordForm } from "./forms";

export const metadata = { title: "Settings" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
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
            const personal = p === "linkedin" && !!c?.account_id.startsWith("urn:li:person:");
            const ended = left !== null && left < 0;
            return (
              <section key={p}>
                <h2>
                  <PlatformIcon platform={p} size={20} /> {PLATFORM_LABEL[p]}
                </h2>
                <div className="stack">
                  {ok === p && <p className="msg ok">Connected. Kite now posts on your plan.</p>}
                  {error && <p className="msg bad">{error}</p>}
                  {c ? (
                    <>
                      <p>
                        Posting as <b>{c.account_name}</b>
                        {p === "linkedin" && (personal ? ", your own profile" : ", a company page")}.{" "}
                        {ended ? <b className="red">The access has ended. Connect again.</b> : left === null || c.has_refresh || p === "instagram" ? "The access renews by itself." : `The access lasts ${left} more days, then you sign in once more.`}
                      </p>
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
                      <div className="row">
                        {p === "linkedin" && (!personal || linkedInPagesOpen()) && (
                          <a className="btn" href={`/api/auth/linkedin/start?as=${personal ? "page" : "person"}`}>
                            {personal ? "Post as a company page" : "Post as myself"}
                          </a>
                        )}
                        <a className={`btn${ended ? " ink" : ""}`} href={`/api/auth/${p}/start${p === "linkedin" ? `?as=${personal || !linkedInPagesOpen() ? "person" : "page"}` : ""}`}>
                          Connect again
                        </a>
                        <ActionButton action={disconnect.bind(null, p)} label="Disconnect" busy="Disconnecting..." className="btn plain red" ask={{ title: `Disconnect ${PLATFORM_LABEL[p]}?`, text: "Kite stops posting. Posts that are already out stay there.", yes: "Disconnect", danger: true }} />
                      </div>
                    </>
                  ) : p === "linkedin" ? (
                    <LinkedInChoice ready={platformConfigured(p)} />
                  ) : platformConfigured(p) ? (
                    <a className="btn ink" href={`/api/auth/${p}/start`}>
                      Connect {PLATFORM_LABEL[p]}
                    </a>
                  ) : (
                    <p className="msg">Opens soon.</p>
                  )}
                </div>
              </section>
            );
          })}
          <section>
            <h2>Password</h2>
            <PasswordForm email={u.email} />
          </section>
          <section>
            <h2>Delete account</h2>
            <details className="fold">
              <summary>Delete everything for good</summary>
              <p>
                Your topics, drafts, plan, saved payment method and {u.credits.toLocaleString("en-IN")} credits are deleted. Posts already on LinkedIn stay there. We keep only the payment records that tax law asks for.
              </p>
              <CloseForm />
            </details>
          </section>
        </div>
      </>
    );
  });
}
