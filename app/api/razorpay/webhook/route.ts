import { onWebhook, webhookOk } from "@/lib/billing";
import { errMsg } from "@/lib/log";

// Razorpay tells us here about payments and cancelled approvals. Signed with RAZORPAY_WEBHOOK_SECRET.
// An error answer makes Razorpay send the message again, and handling one twice changes nothing.
export async function POST(request: Request) {
  const raw = await request.text();
  if (!process.env.RAZORPAY_WEBHOOK_SECRET?.trim()) return new Response("Not set up", { status: 503 });
  if (!webhookOk(raw, request.headers.get("x-razorpay-signature") ?? "")) return new Response("Bad signature", { status: 400 });
  try {
    await onWebhook(JSON.parse(raw));
    return Response.json({ ok: true });
  } catch (e) {
    console.error("[razorpay webhook]", errMsg(e));
    return new Response("Try again", { status: 500 });
  }
}
