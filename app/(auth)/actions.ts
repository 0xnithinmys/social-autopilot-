"use server";

import { redirect } from "next/navigation";
import type { ActionState } from "@/app/actions";
import { cleanEmail, createUser, emailOk, endSession, passwordProblem, requireUser, resetPassword, sendCode, signIn, verifyEmail } from "@/lib/auth";
import { q1 } from "@/lib/db";
import { allow, clientIp } from "@/lib/limits";
import { errMsg } from "@/lib/log";

const WAIT: ActionState = { error: "Too many tries. Wait a few minutes and try again." };
const inside = (next: FormDataEntryValue | null) => {
  const n = String(next ?? "/");
  return /^\/(?![/\\])/.test(n) ? n : "/";
};

export async function signup(_prev: ActionState, form: FormData): Promise<ActionState> {
  const name = String(form.get("name") ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const email = cleanEmail(form.get("email"));
  const password = String(form.get("password") ?? "");
  if (!name) return { error: "Enter your name." };
  if (!emailOk(email)) return { error: "Enter a valid email address." };
  const bad = passwordProblem(password);
  if (bad) return { error: bad };
  if (!(await allow(`signup:${await clientIp()}`, 6, 24 * 60))) return WAIT;
  const id = await createUser(name, email, password);
  if (!id) return { error: "That email already has an account. Sign in instead." };
  // If the mail fails, the next page offers to send the code again.
  await sendCode(id, email, "verify").catch((e) => console.error("[mail]", errMsg(e)));
  redirect("/verify");
}

export async function login(_prev: ActionState, form: FormData): Promise<ActionState> {
  const email = cleanEmail(form.get("email"));
  if (!(await allow(`login:${await clientIp()}`, 30, 15)) || !(await allow(`login:${email.slice(0, 254)}`, 10, 15))) return WAIT;
  if (!(await signIn(email, String(form.get("password") ?? "").slice(0, 200)))) return { error: "Wrong email or password." };
  redirect(inside(form.get("next")));
}

export async function logout() {
  await endSession();
  redirect("/login");
}

export async function verify(_prev: ActionState, form: FormData): Promise<ActionState> {
  const u = await requireUser("session");
  if (!u.verified && !(await verifyEmail(u, String(form.get("code") ?? "")))) return { error: "That code is wrong or too old. Check the newest email, or send a new code." };
  redirect("/onboarding");
}

export async function resend(_prev: ActionState): Promise<ActionState> {
  const u = await requireUser("session");
  if (u.verified) redirect("/onboarding");
  if (!(await allow(`code:${u.id}`, 5, 60))) return WAIT;
  try {
    await sendCode(u.id, u.email, "verify");
    return { ok: "A new code is on its way." };
  } catch (e) {
    console.error("[mail]", errMsg(e));
    return { error: "The email could not be sent. Try again in a few minutes." };
  }
}

export type ForgotState = { step: "email" | "code"; email?: string; error?: string };
export async function forgot(prev: ForgotState, form: FormData): Promise<ForgotState> {
  const email = cleanEmail(form.get("email"));
  if (form.get("step") !== "code") {
    if (!emailOk(email)) return { step: "email", error: "Enter a valid email address." };
    if (!(await allow(`forgot:${await clientIp()}`, 10, 60)) || !(await allow(`forgot:${email}`, 4, 60))) return { step: "email", email, error: WAIT!.error };
    const u = await q1<{ id: string }>("SELECT id FROM users WHERE email = $1", [email]);
    // Not awaited and the same answer either way, so nobody can find out here who has an account.
    if (u) void sendCode(u.id, email, "reset").catch((e) => console.error("[mail]", errMsg(e)));
    return { step: "code", email };
  }
  const password = String(form.get("password") ?? "");
  const bad = passwordProblem(password);
  if (bad) return { step: "code", email, error: bad };
  if (!(await allow(`reset:${await clientIp()}`, 20, 60))) return { step: "code", email, error: WAIT!.error };
  if (!(await resetPassword(email, String(form.get("code") ?? ""), password))) return { step: "code", email, error: "That code is wrong or too old." };
  redirect("/");
}
