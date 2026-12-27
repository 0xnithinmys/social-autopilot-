import { q1 } from "@/lib/db";

export async function GET() {
  try {
    await q1("SELECT 1");
    return Response.json({ ok: true, db: "ok" });
  } catch {
    return Response.json({ ok: false, db: "unreachable" }, { status: 503 });
  }
}
