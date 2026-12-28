import Link from "next/link";
import { notFound } from "next/navigation";
import ActionButton from "@/components/ActionButton";
import { ChangeLayout } from "@/components/LayoutPicker";
import PostPreview from "@/components/PostPreview";
import { STATUS } from "@/components/PostTile";
import { IconExternal, IconRefresh, IconSend, IconSkip, IconTrash } from "@/components/icons";
import { byHand, listConnections } from "@/lib/accounts";
import { isAdmin, withUser } from "@/lib/auth";
import { getBrand } from "@/lib/brand";
import { q1 } from "@/lib/db";
import { fmtTime, metricsLine, PLATFORM_LABEL } from "@/lib/format";
import { listPhotos } from "@/lib/photos";
import { creditsFor, KINDS } from "@/lib/pricing";
import { localParts } from "@/lib/schedule";
import { wid } from "@/lib/tenant";
import type { PostRow } from "@/lib/types";
import { shareOnX } from "@/lib/xtext";
import { postedOnX, publishPostNow, removePost, rewritePost, skip } from "../../../actions";
import { EditText, PlanTime } from "./forms";

export const metadata = { title: "Post" };

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return withUser(async (u) => {
    const p = await q1<PostRow>("SELECT * FROM posts WHERE id = $1 AND workspace_id = $2", [id, wid()]);
    if (!p) notFound();
    const brand = await getBrand();
    const acc = (await listConnections()).find((c) => c.platform === p.platform);
    const open = p.status === "draft" || p.status === "scheduled" || p.status === "failed";
    const soon = localParts(new Date(Math.max(Date.now() + 3_600_000, p.status === "scheduled" ? +new Date(p.scheduled_at) : 0)), brand.timeZone);
    const place = PLATFORM_LABEL[p.platform];
    const hand = p.platform === "x" && byHand(acc);
    const pictures = p.slide_ids.length ? p.slide_ids : p.image_id ? [p.image_id] : [];
    const when = fmtTime(p.published_at ?? p.scheduled_at, brand.timeZone);
    const numbers = metricsLine(p.metrics);
    const why = [p.topic.whyNow, p.agent_trace?.editor?.angle].filter((x, i, a): x is string => !!x && a.indexOf(x) === i);
    const credits = p.agent_trace?.design?.credits ?? [];
    // Writing it again replaces the post on every platform it was made for.
    const shared = await q1<{ n: number }>("SELECT count(*)::int AS n FROM posts WHERE workspace_id = $1 AND day = $2 AND slot = $3 AND extra = $4 AND status IN ('draft', 'scheduled', 'failed', 'skipped')", [wid(), p.day, p.slot, p.extra]);
    return (
      <>
        <div className="post">
          <div className="post-left">
            <PostPreview post={p} accountName={acc?.account_name ?? brand.companyName} personal={!!acc?.account_id.startsWith("urn:li:person:")} />
          </div>
          <div className="post-right">
            <header>
              <span className={`status ${p.status}`}>{STATUS[p.status]}</span>
              <h1>{p.topic.title}</h1>
              <p>
                {KINDS[p.kind].name}
                {hand && open ? ". Ready for you to post on X." : p.status === "draft" ? ". Read it, then publish or schedule it." : p.status === "scheduled" ? `, goes out ${when}. ${p.topic.slotReason ? `${p.topic.slotReason}.` : ""}` : p.status === "published" ? `, ${when}.` : "."}
                {numbers !== "-" ? ` ${numbers}.` : ""}
              </p>
            </header>
            {p.last_error && (
              <p className="msg bad">
                {p.attempts ? <b>Try {p.attempts} of 6 did not work. </b> : null}
                {p.last_error}
              </p>
            )}
            {open && hand && (
              <>
                {pictures.length > 0 && (
                  <div className="stack">
                    <p>1. Save {pictures.length === 1 ? "the picture" : "the pictures"}, then add {pictures.length === 1 ? "it" : "them"} on X.</p>
                    <div className="row">
                      {pictures.map((id, i) => (
                        <a key={id} className="btn sm" href={`/media/${id}.jpg`} download={`post-${i + 1}.jpg`}>
                          {pictures.length === 1 ? "Save the picture" : `Picture ${i + 1}`}
                        </a>
                      ))}
                    </div>
                    <p>2. Open X. The words are already there.</p>
                  </div>
                )}
                <a className="btn ink big wide" href={shareOnX(p.body)} target="_blank" rel="noopener noreferrer">
                  Post on X <IconExternal size={16} />
                </a>
                <ActionButton action={postedOnX.bind(null, p.id)} label="I posted it" busy="Saving..." className="btn wide" />
              </>
            )}
            {open && !hand && (
              <>
                <ActionButton
                  action={publishPostNow.bind(null, p.id)} label={`Publish on ${place} now`} busy="Publishing..." className="btn ink big wide" icon={<IconSend size={17} />}
                  ask={{ title: `Publish on ${place} now?`, text: acc ? `It appears as ${acc.account_name} straight away.` : `Connect ${place} in Settings first.`, yes: "Publish" }}
                />
                <PlanTime id={p.id} at={`${soon.day}T${String(soon.hour).padStart(2, "0")}:00`} timeZone={brand.timeZone} label={p.status === "scheduled" ? "Move" : "Schedule"} />
              </>
            )}
            {p.external_url && (
              <a className="btn ink big wide" href={p.external_url} target="_blank" rel="noopener noreferrer">
                View on {place} <IconExternal size={16} />
              </a>
            )}
            {open && (
              <details className="fold" open={p.status === "draft"}>
                <summary>Change the text</summary>
                <EditText id={p.id} body={p.body} platform={p.platform} />
              </details>
            )}
            {open && p.agent_trace?.studio && (
              <details className="fold">
                <summary>Change the design</summary>
                <ChangeLayout postId={p.id} current={p.agent_trace.design?.layout} hasPicture={!!p.agent_trace.studio.pictureId} photos={await listPhotos()} />
              </details>
            )}
            {(why.length > 0 || !!p.topic.sources?.length) && (
              <details className="fold">
                <summary>Why Kite wrote this</summary>
                {why.map((x) => (
                  <p key={x}>{x}</p>
                ))}
                {!!p.topic.sources?.length && (
                  <ul className="sources">
                    {p.topic.sources.map((s) => (
                      <li key={s.url}>
                        <a href={s.url} target="_blank" rel="noopener noreferrer">
                          {s.title || host(s.url)}
                        </a>{" "}
                        <small>{host(s.url)}</small>
                      </li>
                    ))}
                  </ul>
                )}
                {credits.length > 0 && <p className="quiet">Picture: {credits.join("; ")}</p>}
                {isAdmin(u) && p.agent_trace?.cost && <p className="quiet">Cost to make: ₹{p.agent_trace.cost.totalInr}</p>}
              </details>
            )}
            <div className="post-more">
              {p.status !== "published" && p.status !== "publishing" && (
                <ActionButton
                  action={rewritePost.bind(null, p.id)} label="Write a new one" busy="Starting..." className="btn plain" icon={<IconRefresh size={16} />}
                  ask={{ title: "Write a different post in its place?", text: `${(shared?.n ?? 1) > 1 ? `It is written again for all ${shared!.n} platforms. ` : ""}This uses ${creditsFor(p.kind, shared?.n)} credits.`, yes: "Write a new one" }}
                />
              )}
              {open && p.status !== "draft" && (
                <form action={skip.bind(null, p.id)}>
                  <button className="btn plain">
                    <IconSkip size={16} /> Skip it
                  </button>
                </form>
              )}
              {p.status !== "publishing" && (
                <ActionButton
                  action={removePost.bind(null, p.id)} label="Delete" busy="Deleting..." className="btn plain red" icon={<IconTrash size={16} />}
                  ask={{ title: "Delete this post?", text: p.status === "published" ? (p.external_id ? `It is removed from ${place} and from Kite.` : `It is removed from Kite. Delete it on ${place} yourself.`) : "It has not been published. Its credits stay used.", yes: "Delete", danger: true }}
                />
              )}
            </div>
            <Link href="/posts" className="back">
              All posts
            </Link>
          </div>
        </div>
      </>
    );
  });
}
