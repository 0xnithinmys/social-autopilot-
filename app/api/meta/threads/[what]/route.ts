import { randomBytes } from "node:crypto";
import { appUrl } from "@/lib/env";
import { errMsg } from "@/lib/log";
import { forgetUser, signedUser } from "@/lib/platforms/threads";

// Meta calls these when someone removes Kite from their Threads account (uninstall) or asks for their data to be deleted (delete).
// Both messages are signed with the Threads app secret.
export async function POST(request: Request, ctx: RouteContext<"/api/meta/threads/[what]">) {
  const { what } = await ctx.params;
  if (what !== "uninstall" && what !== "delete") return new Response("Not found", { status: 404 });
  if (!process.env.THREADS_APP_SECRET?.trim()) return new Response("Not set up", { status: 503 });
  const user = signedUser(new URLSearchParams(await request.text()).get("signed_request") ?? "");
  if (!user) return new Response("Bad signature", { status: 400 });
  try {
    await forgetUser(user, what === "delete");
  } catch (e) {
    console.error("[threads callback]", errMsg(e));
    return new Response("Try again", { status: 500 });
  }
  if (what === "uninstall") return Response.json({ ok: true });
  const code = randomBytes(8).toString("hex");
  return Response.json({ url: `${appUrl()}/api/meta/threads/delete?code=${code}`, confirmation_code: code });
}

/** The page Meta shows people who asked for their data to be deleted. The deletion is done before they get this address. */
export async function GET(_request: Request, ctx: RouteContext<"/api/meta/threads/[what]">) {
  if ((await ctx.params).what !== "delete") return new Response("Not found", { status: 404 });
  return new Response("Guava Kite deletes the Threads connection and the data Threads shared as soon as a deletion request arrives. If you have a confirmation code, your request is complete.", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
