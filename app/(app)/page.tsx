import Link from "next/link";
import ActionButton from "@/components/ActionButton";
import { LinkedInChoice } from "@/components/LinkedInChoice";
import { Poke } from "@/components/Live";
import PostTile from "@/components/PostTile";
import { phaseOf, Roofs } from "@/components/Roofs";
import Sky from "@/components/Sky";
import { TopUpButton } from "@/components/TopUp";
import WashingLine from "@/components/WashingLine";
import { listConnections } from "@/lib/accounts";
import { withUser } from "@/lib/auth";
import { getSettings } from "@/lib/brand";
import { q, q1 } from "@/lib/db";
import { platformConfigured } from "@/lib/env";
import { todos } from "@/lib/notices";
import { describePlan, runway } from "@/lib/plan";
import { localParts } from "@/lib/schedule";
import { wid } from "@/lib/tenant";
import type { PostRow } from "@/lib/types";
import { upcoming } from "@/lib/upcoming";
import { togglePause, writeNextPost } from "../actions";

export const metadata = { title: "Home" };

const num = (n: number) => n.toLocaleString("en-IN");

export default async function Home({ searchParams }: { searchParams: Promise<{ started?: string }> }) {
  const { started } = await searchParams;
  return withUser(async (u) => {
    const { brand, plan, paused } = await getSettings();
    const { day: today, hour } = localParts(new Date(), brand.timeZone);
    const conns = await listConnections();
    const platforms = Math.max(1, conns.length);
    const [todo, slots, drafts, recent, c] = await Promise.all([
      todos(), upcoming(brand, plan, u.credits, platforms),
      q<PostRow>("SELECT * FROM posts WHERE workspace_id = $1 AND status = 'draft' ORDER BY created_at DESC LIMIT 5", [wid()]),
      q<PostRow>("SELECT * FROM posts WHERE workspace_id = $1 AND status = 'published' ORDER BY published_at DESC LIMIT 5", [wid()]),
      q1<{ month: number; views: number; reactions: number; measured: number }>(
        `SELECT count(*)::int AS month, COALESCE(sum((metrics->>'impressions')::numeric), 0)::int AS views, count(metrics)::int AS measured,
                COALESCE(sum(COALESCE((metrics->>'likes')::numeric, 0) + COALESCE((metrics->>'comments')::numeric, 0) + COALESCE((metrics->>'shares')::numeric, 0)), 0)::int AS reactions
           FROM posts WHERE workspace_id = $1 AND status = 'published' AND published_at > now() - interval '30 days'`, [wid()],
      ),
    ]);
    const { posts, days } = runway(u.credits, plan, platforms);
    // Drafts have their own place on this page, and the sky already speaks about credits.
    const first = todo.find((t) => t.id !== "drafts" && t.id !== "low" && t.id !== "empty");
    const connect = first?.id === "connect-linkedin";
    return (
      <>
        {started && <Poke />}
        <section className={`sky ${phaseOf(hour)}`}>
          <div className="sky-in">
            <div className="sky-text">
              <h1>{paused ? "Posting is paused" : !posts ? "Your credits have run out" : days < 1 ? "One more post is covered" : `Your posts are covered for ${num(days)} ${days === 1 ? "day" : "days"}`}</h1>
              <p>
                {posts ? `${num(u.credits)} credits make about ${num(posts)} ${posts === 1 ? "post" : "posts"}. ` : "Kite has stopped writing. "}
                {paused ? "Nothing is written or posted until you switch it on." : <>Your plan is {describePlan(plan)}. <Link href="/plan">Change it</Link></>}
              </p>
              <div className="sky-do">
                <TopUpButton className="btn credit big">{posts ? "Add credits" : "Recharge"}</TopUpButton>
                <Link href="/create" className="btn sky-btn big">
                  Create a post
                </Link>
              </div>
              <form action={togglePause.bind(null, !paused)} className="sky-switch">
                <button role="switch" aria-checked={!paused}>
                  <i aria-hidden="true" />
                  {paused ? "Switch posting on" : "Posting is on"}
                </button>
              </form>
            </div>
          </div>
          <Roofs />
          <Sky height={paused ? 0.12 : posts ? Math.min(1, 0.16 + days / 36) : 0} />
        </section>

        {connect ? (
          <section className="band">
            <div>
              <h2>Connect LinkedIn and Kite starts posting</h2>
              <p>Until then your posts wait as drafts.</p>
            </div>
            <LinkedInChoice ready={platformConfigured("linkedin")} />
          </section>
        ) : first ? (
          <section className={`band ${first.tone}`}>
            <div>
              <h2>{first.title}</h2>
              <p>{first.text}</p>
            </div>
            <Link className="btn ink" href={first.href}>
              {first.label}
            </Link>
          </section>
        ) : null}

        <section className="block">
          <div className="block-head">
            <h2>Coming up</h2>
            {posts > 0 && !paused && <ActionButton action={writeNextPost} label="Write the next one now" busy="Starting..." className="btn sm" />}
          </div>
          <WashingLine slots={slots} today={today} />
        </section>

        {drafts.length > 0 && (
          <section className="block">
            <div className="block-head">
              <h2>Waiting for your yes</h2>
              <Link href="/posts?show=draft">All drafts</Link>
            </div>
            <div className="tiles">
              {drafts.map((p) => (
                <PostTile key={p.id} p={p} timeZone={brand.timeZone} />
              ))}
            </div>
          </section>
        )}

        {recent.length > 0 && (
          <section className="block">
            <div className="block-head">
              <h2>Published</h2>
              <Link href="/posts?show=published">All published</Link>
            </div>
            <p className="tally">
              <b>{c?.month ?? 0}</b> {c?.month === 1 ? "post" : "posts"} in the last 30 days
              {c?.measured ? (
                <>
                  , seen <b>{num(c.views)}</b> times with <b>{num(c.reactions)}</b> likes, comments and shares
                </>
              ) : null}
              .
            </p>
            <div className="tiles">
              {recent.map((p) => (
                <PostTile key={p.id} p={p} timeZone={brand.timeZone} />
              ))}
            </div>
          </section>
        )}
      </>
    );
  });
}
