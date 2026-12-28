import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { addCredits } from "./credits";
import { q, q1 } from "./db";
import { sendMail } from "./mail";
import { checkPassword, hashPassword, newCode, newToken, sha256 } from "./password";
import { WELCOME_CREDITS } from "./pricing";
import { readSession, SESSION_COOKIE, signSession } from "./session";
import { inWorkspace } from "./tenant";

export type User = { id: string; email: string; name: string; verified: boolean; workspaceId: string; onboarded: boolean; step: number; credits: number };

/** Who is signed in, or null. Read once per request. */
export const currentUser = cache(async (): Promise<User | null> => {
  const token = await readSession((await cookies()).get(SESSION_COOKIE)?.value).catch(() => null);
  if (!token) return null;
  return q1<User>(
    `SELECT u.id, u.email, u.name, u.verified_at IS NOT NULL AS verified, w.id AS "workspaceId", w.onboarded_at IS NOT NULL AS onboarded, w.step, w.credits
       FROM sessions s JOIN users u ON u.id = s.user_id JOIN workspaces w ON w.owner_id = u.id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [sha256(token)],
  );
});

type Need = "session" | "verified" | "onboarded";
export async function requireUser(need: Need = "onboarded"): Promise<User> {
  const u = await currentUser();
  // A signed cookie without a session (signed out elsewhere, account deleted) has to go, or /login would bounce back.
  if (!u) redirect("/login");
  if (need !== "session" && !u.verified) redirect("/verify");
  if (need === "onboarded" && !u.onboarded) redirect("/onboarding");
  return u;
}

/** Every page and every Server Function runs its work through this: signed in, and locked to the user's own workspace. */
export async function withUser<T>(fn: (u: User) => Promise<T>, need: Need = "onboarded"): Promise<T> {
  const u = await requireUser(need);
  return inWorkspace(u.workspaceId, () => fn(u));
}

export const isAdmin = (u: User) => u.verified && (process.env.ADMIN_EMAILS ?? "").toLowerCase().split(/[,\s]+/).filter(Boolean).includes(u.email);

async function startSession(userId: string) {
  const token = newToken();
  const { value, expires } = await signSession(token);
  await q("DELETE FROM sessions WHERE expires_at < now()");
  await q("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)", [sha256(token), userId, expires]);
  (await cookies()).set(SESSION_COOKIE, value, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires });
}

export async function endSession() {
  const jar = await cookies();
  const token = await readSession(jar.get(SESSION_COOKIE)?.value).catch(() => null);
  if (token) await q("DELETE FROM sessions WHERE token_hash = $1", [sha256(token)]);
  jar.delete(SESSION_COOKIE);
}

export const cleanEmail = (v: unknown) => String(v ?? "").trim().toLowerCase();
export const emailOk = (e: string) => e.length <= 254 && /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i.test(e);
export function passwordProblem(p: string): string | null {
  if (p.length < 10) return "Use at least 10 characters for the password.";
  if (p.length > 200) return "That password is too long.";
  if (/^(.)\1+$/.test(p) || /^(password|qwerty|12345)/i.test(p)) return "That password is too easy to guess.";
  return null;
}

/** Null when the address already has an account. */
export async function createUser(name: string, email: string, password: string): Promise<string | null> {
  const hash = await hashPassword(password);
  const u = await q1<{ id: string }>(
    `WITH u AS (INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING RETURNING id),
          w AS (INSERT INTO workspaces (owner_id) SELECT id FROM u)
     SELECT id FROM u`,
    [email, name, hash],
  );
  if (!u) return null;
  await startSession(u.id);
  return u.id;
}

export async function signIn(email: string, password: string): Promise<boolean> {
  const u = await q1<{ id: string; password_hash: string }>("SELECT id, password_hash FROM users WHERE email = $1", [email]);
  if (!(await checkPassword(password, u?.password_hash)) || !u) return false;
  await startSession(u.id);
  return true;
}

export async function sendCode(userId: string, email: string, kind: "verify" | "reset"): Promise<void> {
  const code = newCode();
  await q(
    `INSERT INTO email_codes (user_id, kind, code_hash, tries, expires_at) VALUES ($1, $2, $3, 0, now() + interval '15 minutes')
     ON CONFLICT (user_id, kind) DO UPDATE SET code_hash = EXCLUDED.code_hash, tries = 0, expires_at = EXCLUDED.expires_at`,
    [userId, kind, sha256(`${userId}:${code}`)],
  );
  await sendMail({
    to: email, code,
    subject: kind === "verify" ? `${code} is your Guava Kite code` : `${code} is your code to set a new Guava Kite password`,
    lines: [kind === "verify" ? "Welcome to Guava Kite. Enter this code to confirm your email address:" : "Enter this code to choose a new password:", "It works for 15 minutes. If you did not ask for it, you can ignore this email."],
  });
}

/** Five wrong tries end a code. The try is counted before the check, so parallel guesses count too. */
async function useCode(userId: string, kind: "verify" | "reset", code: string): Promise<boolean> {
  const r = await q1<{ code_hash: string }>("UPDATE email_codes SET tries = tries + 1 WHERE user_id = $1 AND kind = $2 AND tries < 5 AND expires_at > now() RETURNING code_hash", [userId, kind]);
  if (!r || r.code_hash !== sha256(`${userId}:${code.replace(/\s/g, "")}`)) return false;
  await q("DELETE FROM email_codes WHERE user_id = $1 AND kind = $2", [userId, kind]);
  return true;
}

export async function verifyEmail(u: User, code: string): Promise<boolean> {
  if (!(await useCode(u.id, "verify", code))) return false;
  await q("UPDATE users SET verified_at = COALESCE(verified_at, now()) WHERE id = $1", [u.id]);
  await addCredits(u.workspaceId, WELCOME_CREDITS, "welcome", "welcome", "Welcome credits");
  return true;
}

export async function resetPassword(email: string, code: string, password: string): Promise<boolean> {
  const u = await q1<{ id: string }>("SELECT id FROM users WHERE email = $1", [email]);
  if (!u || !(await useCode(u.id, "reset", code))) return false;
  await q("UPDATE users SET password_hash = $2 WHERE id = $1", [u.id, await hashPassword(password)]);
  // Whoever knew the old password is signed out everywhere.
  await q("DELETE FROM sessions WHERE user_id = $1", [u.id]);
  await startSession(u.id);
  return true;
}

export async function changePassword(u: User, current: string, next: string): Promise<boolean> {
  const row = await q1<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = $1", [u.id]);
  if (!(await checkPassword(current, row?.password_hash))) return false;
  await q("UPDATE users SET password_hash = $2 WHERE id = $1", [u.id, await hashPassword(next)]);
  await q("DELETE FROM sessions WHERE user_id = $1", [u.id]);
  await startSession(u.id);
  return true;
}
