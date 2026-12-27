import { ViewTransition } from "react";
import { KINDS } from "@/lib/pricing";
import type { PostRow } from "@/lib/types";

/** The face of a post: its picture, or its words when it has none. The picture grows into the post page when it is opened. */
export function Paper({ p }: { p: PostRow }) {
  return (
    <ViewTransition name={`post-${p.id}`} share="grow" default="none">
      <span className={`paper${p.image_id ? "" : p.poll ? " poll" : " words"}`}>
        {p.image_id ? (
          <img src={`/media/${p.image_id}.jpg`} alt={KINDS[p.kind].name} loading="lazy" />
        ) : p.poll ? (
          <>
            <b>{p.poll.question}</b>
            {p.poll.options.slice(0, 4).map((o) => (
              <i key={o}>{o}</i>
            ))}
          </>
        ) : (
          <b>{p.body.split("\n").find((l) => l.trim())}</b>
        )}
        {p.slide_ids.length > 1 && <em>{p.agent_trace?.design?.pages ?? p.slide_ids.length} {p.kind === "document" ? "pages" : "images"}</em>}
      </span>
    </ViewTransition>
  );
}
