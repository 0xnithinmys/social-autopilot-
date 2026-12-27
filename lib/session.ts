// The session cookie: "<expiry>.<token>.<hmac>". Uses Web Crypto only, so proxy.ts can turn away visitors without a
// valid signature before any page runs. The token itself is checked against the sessions table in lib/auth.ts.

export const SESSION_COOKIE = "kite_session";
export const SESSION_DAYS = 30;

const enc = new TextEncoder();

async function hmac(secret: string, data: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(data)));
  let s = "";
  for (const b of sig) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function sessionSecret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (at least 32 characters).");
  return s;
}

export async function signSession(token: string): Promise<{ value: string; expires: Date }> {
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  const body = `${expires.getTime()}.${token}`;
  return { value: `${body}.${await hmac(sessionSecret(), body)}`, expires };
}

/** The token inside a cookie with a good signature that has not expired, else null. */
export async function readSession(value: string | undefined): Promise<string | null> {
  const [exp, token, sig] = (value ?? "").split(".");
  if (!exp || !token || !sig || !/^\d+$/.test(exp) || Number(exp) < Date.now()) return null;
  return safeEqual(sig, await hmac(sessionSecret(), `${exp}.${token}`)) ? token : null;
}

/** Constant-time string comparison. */
export function safeEqual(a: string, b: string): boolean {
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < Math.max(ab.length, bb.length); i++) diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
}
