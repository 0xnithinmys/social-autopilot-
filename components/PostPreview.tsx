import { ViewTransition } from "react";
import { PLATFORM_LABEL } from "@/lib/format";
import type { PostRow } from "@/lib/types";
import { IconBookmark, IconComment, IconGlobe, IconHeart, IconRepost, IconSend, IconThumb } from "./icons";

/** Hashtags in the platform's link colour, like the real feed. */
function Body({ text }: { text: string }) {
  const parts = text.split(/(#[\p{L}\p{N}_]+)/u);
  return <>{parts.map((t, i) => (t.startsWith("#") ? <span key={i} className="sp-hashtag">{t}</span> : t))}</>;
}

const initial = (name: string) => (name.replace(/^@/, "").trim()[0] ?? "K").toUpperCase();

/** How the post will look in the LinkedIn, Instagram, Threads or X feed. */
export default function PostPreview({ post, accountName, personal = false }: { post: PostRow; accountName: string; personal?: boolean }) {
  const pages = post.slide_ids.length ? post.slide_ids : post.image_id ? [post.image_id] : [];
  // Of a long PDF only the first pages are shown here.
  const total = Math.max(pages.length, post.agent_trace?.design?.pages ?? 0);
  const img = post.poll ? (
    <div className="sp-poll">
      <b>{post.poll.question}</b>
      {post.poll.options.map((o) => (
        <span key={o}>{o}</span>
      ))}
      <small>The poll runs for 1 week</small>
    </div>
  ) : pages.length > 1 ? (
    <div className="sp-pages" tabIndex={0} role="group" aria-label={`${total} pages, scroll sideways`}>
      {pages.map((id, i) => (
        <figure key={id}>
          <img src={`/media/${id}.jpg`} alt={i ? `Page ${i + 1}` : (post.image_alt ?? "")} loading={i > 1 ? "lazy" : undefined} />
          <figcaption>
            {i + 1} / {total}
          </figcaption>
        </figure>
      ))}
      {total > pages.length && <p className="sp-more">and {total - pages.length} more {total - pages.length === 1 ? "page" : "pages"}</p>}
    </div>
  ) : pages.length ? (
    <img className="sp-img" src={`/media/${pages[0]}.jpg`} alt={post.image_alt ?? ""} loading="lazy" />
  ) : null;

  const face = img && (
    <ViewTransition name={`post-${post.id}`} share="grow" default="none">
      <div>{img}</div>
    </ViewTransition>
  );

  if (post.platform === "linkedin") {
    return (
      <article className="sp li" aria-label="LinkedIn post preview">
        <div className="sp-head">
          <div className={`sp-av${personal ? "" : " sq"}`}>{initial(accountName)}</div>
          <div>
            <div className="sp-name">{accountName}</div>
            <div className="sp-sub">
              {personal ? "Personal profile" : "Company page"} · now · <IconGlobe size={12} />
            </div>
          </div>
        </div>
        <div className="sp-text">
          <Body text={post.body} />
        </div>
        {face}
        <div className="sp-actions" aria-hidden="true">
          <span><IconThumb size={16} /> Like</span>
          <span><IconComment size={16} /> Comment</span>
          <span><IconRepost size={16} /> Repost</span>
          <span><IconSend size={16} /> Send</span>
        </div>
      </article>
    );
  }

  const handle = accountName.replace(/^@/, "");
  if (post.platform === "x" || post.platform === "threads") {
    return (
      <article className="sp x" aria-label={`${PLATFORM_LABEL[post.platform]} post preview`}>
        <div className="sp-head">
          <div className="sp-av">{initial(handle)}</div>
          <div>
            <div className="sp-name">{handle}</div>
            <div className="sp-sub">{accountName.startsWith("@") ? `${accountName} · now` : "now"}</div>
          </div>
        </div>
        <div className="sp-text">
          <Body text={post.body} />
        </div>
        {post.poll ? (
          <div className="sp-poll">
            {post.poll.options.map((o) => (
              <span key={o}>{o}</span>
            ))}
            {post.platform === "x" && <small>The poll runs for 1 week</small>}
          </div>
        ) : (
          face
        )}
        <div className="sp-actions" aria-hidden="true">
          <span><IconComment size={16} /> Reply</span>
          <span><IconRepost size={16} /> Repost</span>
          <span><IconHeart size={16} /> Like</span>
          <span><IconBookmark size={16} /> Save</span>
        </div>
      </article>
    );
  }
  return (
    <article className="sp ig" aria-label="Instagram post preview">
      <div className="sp-head">
        <div className="sp-av" style={{ width: 32, height: 32, fontSize: 13 }}>{initial(handle)}</div>
        <div className="sp-name" style={{ fontSize: 13.5 }}>{handle}</div>
      </div>
      {face}
      <div className="sp-ig-actions" aria-hidden="true">
        <IconHeart size={22} />
        <IconComment size={22} />
        <IconSend size={22} />
        <span className="end"><IconBookmark size={22} /></span>
      </div>
      <div className="sp-cap">
        <b>{handle}</b>
        <Body text={post.body} />
      </div>
    </article>
  );
}
