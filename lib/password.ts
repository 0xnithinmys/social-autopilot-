import "server-only";
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";

const N = 16384, R = 8, P = 5, LEN = 32;
const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((ok, no) => scrypt(password.normalize("NFKC"), salt, LEN, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? no(e) : ok(k))));

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("base64")}$${(await derive(password, salt)).toString("base64")}`;
}
// Checked when the email is unknown, so an answer takes the same time either way.
const DUMMY = `scrypt$${Buffer.alloc(16).toString("base64")}$${Buffer.alloc(LEN).toString("base64")}`;
export async function checkPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const [, salt, key] = (stored ?? DUMMY).split("$");
  const want = Buffer.from(key, "base64");
  const got = await derive(password, Buffer.from(salt, "base64"));
  return !!stored && got.length === want.length && timingSafeEqual(got, want);
}
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");
export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
