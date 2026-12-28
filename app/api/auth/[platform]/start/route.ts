import { newOAuthState } from "@/lib/accounts";
import { withUser } from "@/lib/auth";
import { activePlatforms, appUrl, linkedInPagesOpen, platformConfigured } from "@/lib/env";
import { authorizeUrl } from "@/lib/platforms";
import { defaultMode, parseMode } from "@/lib/platforms/linkedin";
import { newVerifier } from "@/lib/platforms/x";

// Starts a sign-in with a platform. ?as=page|person chooses whether LinkedIn posts go out as a company page or as the member.
export async function GET(request: Request, ctx: RouteContext<"/api/auth/[platform]/start">) {
  const { platform } = await ctx.params;
  return withUser(async (u) => {
    const p = activePlatforms().find((x) => x === platform);
    if (!p) return new Response("Unknown platform", { status: 404 });
    if (!platformConfigured(p)) return Response.redirect(`${appUrl()}${u.onboarded ? `/settings?on=${p}&` : "/onboarding?step=5&"}error=${encodeURIComponent("Connecting is not open yet. Please try again later.")}`);
    const mode = parseMode(new URL(request.url).searchParams.get("as")) ?? defaultMode();
    if (p === "linkedin" && mode === "page" && !linkedInPagesOpen()) return Response.redirect(`${appUrl()}${u.onboarded ? "/settings?" : "/onboarding?step=5&"}error=${encodeURIComponent("Posting as a company page is coming soon. Connect your own profile for now.")}`);
    const kept = p === "linkedin" ? mode : p === "x" ? newVerifier() : null;
    return Response.redirect(authorizeUrl(p, await newOAuthState(p, kept), kept));
  }, "verified");
}
