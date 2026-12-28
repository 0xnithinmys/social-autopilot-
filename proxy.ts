import { NextResponse, type NextRequest } from "next/server";
import { readSession, SESSION_COOKIE } from "./lib/session";

// A quick first check: visitors without a signed session cookie go to the sign-in page. Every page and Server Function
// checks the session itself against the database (lib/auth.ts). Open to everyone:
// - the sign-in pages
// - /media/*, /layouts/*, /brand/*   pictures
// - /api/cron/*, /api/razorpay/webhook, /api/meta/*   check their own secrets
const PUBLIC = [/^\/(login|signup|forgot)$/, /^\/(media|layouts|brand)\//, /^\/api\/cron\//, /^\/api\/health$/, /^\/api\/razorpay\/webhook$/, /^\/api\/meta\/threads\/(uninstall|delete)$/, /^\/icon\.svg$/];

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (PUBLIC.some((r) => r.test(pathname))) return NextResponse.next();
  if (await readSession(request.cookies.get(SESSION_COOKIE)?.value).catch(() => null)) return NextResponse.next();
  if (pathname.startsWith("/api/") && !pathname.startsWith("/api/auth/")) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const url = new URL("/login", request.url);
  if (pathname !== "/") url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
