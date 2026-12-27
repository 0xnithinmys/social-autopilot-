"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/app/actions";
import { withUser } from "@/lib/auth";
import { type Checkout, confirmCheckout, forgetMethod, paymentsReady, setAuto, startCheckout } from "@/lib/billing";
import { allow } from "@/lib/limits";
import { errMsg, log } from "@/lib/log";
import { isPack } from "@/lib/pricing";
import { wid } from "@/lib/tenant";

// Buying is also possible in the last step of onboarding, so these ask only for a confirmed email address.

export async function beginCheckout(form: { pack: string; save: string; contact: string }): Promise<{ checkout: Checkout } | { error: string }> {
  return withUser(async (u) => {
    if (!paymentsReady()) return { error: "Payments are not open yet. Please try again later." };
    if (!isPack(form.pack)) return { error: "Choose a pack." };
    const save = form.save === "upi" || form.save === "card" ? form.save : null;
    const digits = String(form.contact).replace(/\D/g, "").replace(/^0+/, "");
    const contact = digits.length === 10 ? `+91${digits}` : digits.length > 10 && digits.length <= 15 ? `+${digits}` : "";
    if (!contact) return { error: "Enter your mobile number. The payment service needs it." };
    if (!(await allow(`pay:${wid()}`, 15, 60))) return { error: "Too many tries. Wait a while and try again." };
    try {
      return { checkout: await startCheckout({ pack: form.pack, save, contact, name: u.name, email: u.email }) };
    } catch (e) {
      await log("warn", "The payment could not be started");
      console.error("[billing]", errMsg(e));
      return { error: "The payment could not be started. Try again in a minute." };
    }
  }, "verified");
}

export async function finishCheckout(orderId: string, paymentId: string, signature: string): Promise<{ status: "paid" | "waiting" } | { error: string }> {
  return withUser(async () => {
    try {
      const status = await confirmCheckout(String(orderId), String(paymentId), String(signature));
      revalidatePath("/", "layout");
      return { status };
    } catch (e) {
      console.error("[billing]", errMsg(e));
      return { error: "We could not confirm the payment yet. If money left your account, your credits arrive within the hour." };
    }
  }, "verified");
}

export async function saveAuto(_prev: ActionState, form: FormData): Promise<ActionState> {
  return withUser(async () => {
    const on = form.get("on") === "1";
    const ok = await setAuto(on, Number(form.get("limit")));
    revalidatePath("/billing");
    return ok ? { ok: on ? "Automatic recharge is on." : "Automatic recharge is off." } : { error: "Set up a payment method first." };
  });
}

export async function removeMethod(_prev: ActionState): Promise<ActionState> {
  return withUser(async () => {
    await forgetMethod();
    revalidatePath("/billing");
    return { ok: "Removed. Nothing will be charged automatically any more." };
  });
}
