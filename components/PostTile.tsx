import Link from "next/link";
import { fmtTime, metricsLine } from "@/lib/format";
import { KINDS } from "@/lib/pricing";
import type { PostRow } from "@/lib/types";
import { PlatformIcon } from "./icons";
import { Paper } from "./Paper";

export const STATUS = { draft: "Draft", scheduled: "Scheduled", publishing: "Publishing", published: "Published", failed: "Did not go out", skipped: "Skipped" } as const;

export default function PostTile({ p, timeZone }: { p: PostRow; timeZone: string }) {
  const numbers = p.status === "published" && p.metrics ? metricsLine(p.metrics) : "";
  return (
    <Link href={`/posts/${p.id}`} className="tile">
      <Paper p={p} />
      <span className={`status ${p.status}`}>{STATUS[p.status]}</span>
      <span className="tile-title">{p.topic.title}</span>
      <span className="tile-meta"><PlatformIcon platform={p.platform} size={14} /> {numbers && numbers !== "-" ? numbers : `${KINDS[p.kind].name}, ${fmtTime(p.status === "draft" ? p.created_at : (p.published_at ?? p.scheduled_at), timeZone)}`}</span>
    </Link>
  );
}
