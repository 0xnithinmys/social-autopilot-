import { after } from "next/server";
import { env } from "@/lib/env";
import { errMsg } from "@/lib/log";
import { postDueNow, publishDueAll, tickAll } from "@/lib/pipeline";
import { safeEqual } from "@/lib/session";

// The clock for all customers: curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://<app>/api/cron/tick
// Every 10 minutes for the full run; every minute with ?due=1, which only publishes posts whose time has come.
// Answers at once and works afterwards, because writing takes longer than a request may.
export async function POST(request: Request) {
  if (!safeEqual(request.headers.get("authorization") ?? "", `Bearer ${env("CRON_SECRET")}`)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const due = new URL(request.url).searchParams.get("due") === "1";
  if (due && !(await postDueNow())) return Response.json({ ok: true, started: false });
  after(() => (due ? publishDueAll() : tickAll()).catch((e) => console.error("[tick]", errMsg(e))));
  return Response.json({ ok: true, started: true });
}
