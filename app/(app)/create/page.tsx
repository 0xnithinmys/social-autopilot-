import { PageHead } from "@/components/PageHead";
import { withUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { listPhotos } from "@/lib/photos";
import { wid } from "@/lib/tenant";
import CreateForm from "./CreateForm";

export const metadata = { title: "Create a post" };

export default async function CreatePage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const { topic } = await searchParams;
  return withUser(async (u) => {
    const [topics, on, photos] = await Promise.all([
      q<{ id: string; title: string }>("SELECT id, title FROM topics WHERE workspace_id = $1 AND active AND used_at IS NULL ORDER BY (source = 'user') DESC, created_at LIMIT 100", [wid()]),
      q("SELECT 1 FROM accounts WHERE workspace_id = $1", [wid()]),
      listPhotos(),
    ]);
    return (
      <>
        <PageHead title="Create a post" about="Ready in about a minute, as a draft. Nothing goes out until you say so." />
        <CreateForm photos={photos} topics={topics} chosen={topics.some((t) => t.id === topic) ? topic! : ""} credits={u.credits} platforms={Math.max(1, on.length)} />
      </>
    );
  });
}
