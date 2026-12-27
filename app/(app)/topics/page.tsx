import Link from "next/link";
import ActionButton from "@/components/ActionButton";
import { PageHead } from "@/components/PageHead";
import { IconClose } from "@/components/icons";
import { withUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { wid } from "@/lib/tenant";
import { removeTopic, suggestTopics } from "../../actions";
import AddTopics from "./AddTopics";

export const metadata = { title: "Topics" };

export default async function TopicsPage() {
  return withUser(async () => {
    const all = await q<{ id: string; title: string; service: string; source: string; used: boolean }>(
      "SELECT id, title, service, source, used_at IS NOT NULL AS used FROM topics WHERE workspace_id = $1 ORDER BY (source = 'user') DESC, created_at, title", [wid()],
    );
    const open = all.filter((t) => !t.used);
    const used = all.filter((t) => t.used);
    return (
      <>
        <PageHead title="Topics" about="Kite writes from this list, yours first, and from the week's news. It adds more when the list runs low.">
          <ActionButton action={suggestTopics} label="Suggest 15 more" busy="Thinking..." />
        </PageHead>
        <AddTopics />
        <ul className="topics">
          {open.map((t) => (
            <li key={t.id} className={t.source === "user" ? "mine" : ""}>
              <span>
                <b>{t.title}</b>
                <small>{t.source === "user" ? "Yours" : t.service}</small>
              </span>
              <Link className="btn sm" href={`/create?topic=${t.id}`}>
                Write it
              </Link>
              <form action={removeTopic.bind(null, t.id)}>
                <button className="icon-btn" aria-label={`Remove "${t.title}"`}>
                  <IconClose size={16} />
                </button>
              </form>
            </li>
          ))}
        </ul>
        {!open.length && (
          <div className="empty">
            <h2>The list is empty</h2>
            <p>Add a topic above, or let Kite suggest some. Suggestions are free.</p>
          </div>
        )}
        {used.length > 0 && (
          <details className="fold used">
            <summary>Already used ({used.length})</summary>
            <ul>
              {used.map((t) => (
                <li key={t.id}>{t.title}</li>
              ))}
            </ul>
          </details>
        )}
      </>
    );
  });
}
