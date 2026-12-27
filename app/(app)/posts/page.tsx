import Link from "next/link";
import PostTile from "@/components/PostTile";
import { PageHead } from "@/components/PageHead";
import { withUser } from "@/lib/auth";
import { getBrand } from "@/lib/brand";
import { q } from "@/lib/db";
import { KINDS } from "@/lib/pricing";
import { engagementScore } from "@/lib/schedule";
import { wid } from "@/lib/tenant";
import type { PostRow, PostStatus } from "@/lib/types";

export const metadata = { title: "Posts" };

const SHOW: [string, string, PostStatus[]][] = [
  ["all", "All", ["draft", "scheduled", "publishing", "published", "failed"]],
  ["draft", "Drafts", ["draft"]],
  ["scheduled", "Scheduled", ["scheduled", "publishing"]],
  ["published", "Published", ["published"]],
  ["failed", "Did not go out", ["failed", "skipped"]],
];

export default async function PostsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  return withUser(async () => {
    const brand = await getBrand();
    const all = await q<PostRow>("SELECT * FROM posts WHERE workspace_id = $1 ORDER BY day DESC, slot DESC, extra DESC, platform LIMIT 200", [wid()]);
    const [on, , wanted] = SHOW.find(([id]) => id === show) ?? SHOW[0];
    const posts = all.filter((p) => wanted.includes(p.status));
    const count = (s: PostStatus[]) => all.filter((p) => s.includes(p.status)).length;

    // What this audience responds to, once there is something to compare.
    const scored = all.flatMap((p) => {
      const s = p.status === "published" ? engagementScore(p.metrics) : null;
      return s === null ? [] : [{ kind: p.kind, hour: p.slot_hour, s }];
    });
    const best = <K extends string | number>(key: (x: (typeof scored)[number]) => K) => {
      const m = new Map<K, number[]>();
      for (const x of scored) m.set(key(x), [...(m.get(key(x)) ?? []), x.s]);
      return [...m].map(([k, v]) => ({ k, avg: v.reduce((a, b) => a + b, 0) / v.length })).sort((a, b) => b.avg - a.avg);
    };
    const kinds = best((x) => x.kind);
    const hours = best((x) => x.hour);

    return (
      <>
        <PageHead title="Posts">
          <nav className="tabs" aria-label="Show">
            {SHOW.filter(([id, , s]) => id === "all" || id === on || count(s)).map(([id, name, s]) => (
              <Link key={id} href={id === "all" ? "/posts" : `/posts?show=${id}`} aria-current={id === on ? "page" : undefined}>
                {name} <small>{count(s)}</small>
              </Link>
            ))}
          </nav>
        </PageHead>
        {scored.length >= 5 && kinds.length > 1 && (
          <p className="tally">
            Your audience responds best to <b>{KINDS[kinds[0].k].name.toLowerCase()}</b> posts and to posts at <b>{String(hours[0].k).padStart(2, "0")}:00</b>. Kite uses both more often.
          </p>
        )}
        {posts.length ? (
          <div className="tiles">
            {posts.map((p) => (
              <PostTile key={p.id} p={p} timeZone={brand.timeZone} />
            ))}
          </div>
        ) : (
          <div className="empty">
            <h2>No posts here yet</h2>
            <p>Kite writes the first one in about a minute.</p>
            <Link href="/create" className="btn ink">
              Create a post
            </Link>
          </div>
        )}
      </>
    );
  });
}
