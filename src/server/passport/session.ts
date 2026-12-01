// Signed session cookie and CSRF token. The cookie carries only the opaque customer id, a random session id and an expiry.
// The session id (`sid`) exists so sign-out can be enforced on the server: sign-out writes a revocation marker keyed by a
// hash of the sid (see revocation helpers below), so a captured copy of THAT cookie stops working while every other
// device's session (a different sid) is untouched.
import { randomBytes } from "node:crypto";
import { CUSTOMER_ID_RE, deriveKey, hmac, safeEqual } from "./crypto";
import type { KV } from "./kv";
import { SESSION_DAYS } from "./config";

export const COOKIE = "pp_session";
export const CSRF_HEADER = "x-pp-csrf";
/** `iat` = when the customer last entered their purchase code (never moved by renewal). Absent on cookies issued before renewal existed. */
export type Session = { cus: string; exp: number; sid: string; iat?: number };
const DAY_MS = 86_400_000;
/** Absolute ceiling: no cookie lives past this long after the purchase code was last entered, however often it is used. */
export const SESSION_MAX_DAYS = 180;
/** A request renews the cookie only when less than this much of its life remains (half of SESSION_DAYS). */
export const RENEW_BELOW_MS = (SESSION_DAYS / 2) * DAY_MS;
const SID_RE = /^[A-Za-z0-9_-]{22}$/;

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");
const unb64 = (s: string) => Buffer.from(s, "base64url").toString("utf8");

export function signSession(
  secret: string,
  cus: string,
  now: number,
): { token: string; exp: number; sid: string } {
  const exp = now + SESSION_DAYS * DAY_MS;
  const sid = randomBytes(16).toString("base64url"); // 128 random bits, never reused
  const payload = b64(JSON.stringify({ v: 2, cus, exp, sid, iat: now }));
  return { token: `${payload}.${hmac(deriveKey(secret, "session"), payload)}`, exp, sid };
}

export function verifySession(
  secret: string,
  token: string | null | undefined,
  now: number,
): Session | null {
  if (!token) return null;
  const dot = token.indexOf(".");
  if (dot < 1 || token.length > 400) return null;
  const payload = token.slice(0, dot);
  if (!safeEqual(hmac(deriveKey(secret, "session"), payload), token.slice(dot + 1))) return null;
  try {
    const p = JSON.parse(unb64(payload)) as {
      v?: unknown;
      cus?: unknown;
      exp?: unknown;
      sid?: unknown;
      iat?: unknown;
    };
    // v:1 cookies (no sid) cannot be revoked, so they are rejected. Decision: the product had no real customers when
    // this shipped, so nobody is signed out by it; a stray old cookie simply asks for the purchase code again.
    if (p.v !== 2 || typeof p.cus !== "string" || !CUSTOMER_ID_RE.test(p.cus)) return null;
    if (typeof p.sid !== "string" || !SID_RE.test(p.sid)) return null;
    if (typeof p.exp !== "number" || p.exp <= now) return null;
    // iat is optional (cookies from before renewal have none). A malformed or future value is ignored, never trusted.
    const iat =
      typeof p.iat === "number" && Number.isFinite(p.iat) && p.iat > 0 && p.iat <= now
        ? p.iat
        : undefined;
    return { cus: p.cus, exp: p.exp, sid: p.sid, ...(iat !== undefined ? { iat } : {}) };
  } catch {
    return null;
  }
}

const revokedKey = (secret: string, sid: string) =>
  `revoked/${hmac(deriveKey(secret, "sid"), sid)}`;

/**
 * Server-side sign-out: records that this one session id is dead until its own expiry. Append-only and idempotent (a
 * plain put of the same fact), so concurrent sign-outs or a sign-out racing a request cannot conflict, and no existing
 * record is read-modified. Only a hash of the sid is stored.
 */
export async function revokeSession(kv: KV, secret: string, s: Session): Promise<void> {
  await kv.put(revokedKey(secret, s.sid), { v: 1, exp: s.exp });
}

/** One strong read (the only added cost per authenticated request). Errors propagate: fail closed, never assume valid. */
export async function isRevoked(kv: KV, secret: string, s: Session): Promise<boolean> {
  return (await kv.get(revokedKey(secret, s.sid))) !== null;
}

/**
 * Double-submit token derived from the session: the page reads it from a JSON response and echoes it in a header.
 * Derived from cus and sid (NOT exp), so renewing the cookie does not change it and open tabs keep working. It is
 * still verified server-side on every state-changing request, and a different session (sid) gets a different token.
 */
export const csrfFor = (secret: string, s: Pick<Session, "cus" | "sid">): string =>
  hmac(deriveKey(secret, "csrf"), `${s.cus}|${s.sid}`);

/**
 * Sliding renewal. Returns a re-signed cookie for the SAME customer and session id (so the revocation marker, the CSRF
 * token and the device's identity are unchanged) with a fresh expiry, or null when no renewal is due. Due means: under
 * half the lifetime left AND the absolute ceiling (SESSION_MAX_DAYS after `iat`) allows a later expiry than today's.
 * A cookie without `iat` (issued before this existed) gets `iat = now`, so it renews at most once without a sign-in and
 * then counts toward the ceiling. The caller must already have verified the signature, expiry, revocation and
 * entitlement: this function decides timing only.
 */
export function renewSession(
  secret: string,
  s: Session,
  now: number,
): { token: string; exp: number } | null {
  if (s.exp - now >= RENEW_BELOW_MS) return null;
  const iat = s.iat ?? now;
  const exp = Math.min(now + SESSION_DAYS * DAY_MS, iat + SESSION_MAX_DAYS * DAY_MS);
  if (exp <= s.exp) return null;
  const payload = b64(JSON.stringify({ v: 2, cus: s.cus, exp, sid: s.sid, iat }));
  return { token: `${payload}.${hmac(deriveKey(secret, "session"), payload)}`, exp };
}

/**
 * An opaque, one-way tag for the customer, safe to hand to the browser: the browser stores it next to its local copy of
 * the progress so it can tell a DIFFERENT customer signing in on the same device (and not merge their data into the
 * wrong account). Derived with its own key, so it cannot be used to forge a session or a CSRF token, and the customer id
 * cannot be recovered from it.
 */
// Lowercase hex, 24 characters: the browser (src/passport/device-owner.ts) only accepts /^[a-f0-9]{8,64}$/ and treats any other
// value as "an older server", which silently turned the shared-device protection off. A test pins both ends together.
export const ownerTagFor = (secret: string, cus: string): string =>
  Buffer.from(hmac(deriveKey(secret, "device-owner"), cus), "base64url")
    .toString("hex")
    .slice(0, 24);

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

export const sessionCookie = (token: string, exp: number, now: number): string =>
  `${COOKIE}=${token}; Path=/; Max-Age=${Math.floor((exp - now) / 1000)}; HttpOnly; Secure; SameSite=Lax`;
export const clearCookie = (): string =>
  `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

/** Same-origin check for state-changing requests. A missing Origin is refused. */
export function sameOrigin(req: Request): boolean {
  const o = req.headers.get("origin");
  if (!o) return false;
  try {
    return new URL(o).origin === new URL(req.url).origin;
  } catch {
    return false;
  }
}
