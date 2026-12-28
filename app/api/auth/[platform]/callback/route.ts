import { consumeOAuthState } from "@/lib/accounts";
import { withUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { activePlatforms, appUrl } from "@/lib/env";
import { PLATFORM_LABEL } from "@/lib/format";
import { errMsg, log } from "@/lib/log";
import * as instagram from "@/lib/platforms/instagram";
import * as linkedin from "@/lib/platforms/linkedin";
import * as threads from "@/lib/platforms/threads";
import * as x from "@/lib/platforms/x";
import { wid } from "@/lib/tenant";

// Where a platform sends the customer back. Only completes a sign-in that this customer started here (state check).
export async function GET(request: Request, ctx: RouteContext<"/api/auth/[platform]/callback">) {
  const { platform } = await ctx.params;
  const url = new URL(request.url);
  return withUser(async (u) => {
    const p = activePlatforms().find((x) => x === platform);
    if (!p) return new Response("Unknown platform", { status: 404 });
    const back = (error: string) => Response.redirect(`${appUrl()}${u.onboarded ? `/settings?on=${p}&` : "/onboarding?step=5&"}error=${encodeURIComponent(error)}`);
    const flow = await consumeOAuthState(p, url.searchParams.get("state"));
    if (!flow) return back("The sign-in took too long or was not started here. Try again.");
    const denied = url.searchParams.get("error");
    if (denied) return back(/cancel|denied/i.test(denied) ? `You cancelled the ${PLATFORM_LABEL[p]} sign-in.` : `${PLATFORM_LABEL[p]}: ${(url.searchParams.get("error_description") ?? denied).slice(0, 200)}`);
    const code = url.searchParams.get("code");
    if (!code) return back("The sign-in was not completed. Try again.");
    try {
      if (p === "linkedin") await linkedin.completeAuth(code, linkedin.parseMode(flow.mode) ?? linkedin.defaultMode());
      else if (p === "x") await x.completeAuth(code, flow.mode);
      else if (p === "threads") await threads.completeAuth(code);
      else await instagram.completeAuth(code);
      await log("info", `Connected ${PLATFORM_LABEL[p]}`);
      if (u.onboarded) return Response.redirect(`${appUrl()}/settings?ok=${p}`);
      await q("UPDATE workspaces SET step = GREATEST(step, 6) WHERE id = $1", [wid()]);
      // With more than one platform on offer they can connect the next one straight away.
      return Response.redirect(`${appUrl()}/onboarding?step=${activePlatforms().length > 1 ? 5 : 6}&ok=${p}`);
    } catch (e) {
      await log("error", `Could not connect ${PLATFORM_LABEL[p]}`, { error: errMsg(e) });
      return back(errMsg(e).slice(0, 300));
    }
  }, "verified");
}
