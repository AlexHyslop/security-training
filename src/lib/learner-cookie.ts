import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Learner session cookie: "<linkId>.<expiry>.<HMAC>". Signed with a key derived from
 * BETTER_AUTH_SECRET; checked in constant time; expired or edited values are rejected.
 */

export const LEARNER_COOKIE = "learner_session";
const SESSION_HOURS = 12;

function signingKey(): Buffer {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set");
  return createHmac("sha256", secret).update("learner-session-v1").digest();
}

function sign(payload: string): string {
  return createHmac("sha256", signingKey()).update(payload).digest("base64url");
}

export function makeSessionValue(linkId: string): { value: string; maxAge: number } {
  const exp = Math.floor(Date.now() / 1000) + SESSION_HOURS * 3600;
  const payload = `${linkId}.${exp}`;
  return { value: `${payload}.${sign(payload)}`, maxAge: SESSION_HOURS * 3600 };
}

export function readSessionValue(value: string | undefined): string | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [linkId, exp, sig] = parts as [string, string, string];
  const expected = Buffer.from(sign(`${linkId}.${exp}`));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  if (Number(exp) < Date.now() / 1000) return null;
  if (!/^[0-9a-f-]{36}$/.test(linkId)) return null;
  return linkId;
}

