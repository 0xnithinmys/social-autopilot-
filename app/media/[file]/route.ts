import { q1 } from "@/lib/db";

// Public post images. Instagram fetches the image from this URL when publishing, so it must not need a login.
// Uploaded PDFs are not served. Ids are random UUIDs, so images cannot be listed or guessed.
export async function GET(_request: Request, ctx: RouteContext<"/media/[file]">) {
  const { file } = await ctx.params;
  const id = file.replace(/\.(jpe?g|png)$/i, "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const img = await q1<{ mime: string; data: Buffer }>("SELECT mime, data FROM images WHERE id = $1 AND mime LIKE 'image/%'", [id]);
  if (!img) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(img.data), {
    headers: {
      "Content-Type": img.mime,
      "Content-Length": String(img.data.length),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
