// Magic-link tokens. A token is 256 random bits, shown to the customer only inside the emailed link's URL FRAGMENT
// (never sent to a server by the browser's navigation, never in Referer, never in access logs). Only an HMAC of the token
// is stored (`ml/<hmac>`), so a database read cannot be turned into a working link. Lifetime 15 minutes.
//
// Single use, exact guarantee: redemption is one compare-and-set write (Netlify Blobs `onlyIfMatch` etag) that flips the
// record from unused to used. Blobs applies a conditional write atomically, so among any number of concurrent redeemers
// of one token exactly one write is accepted; every other gets `invalid`. A token is never consumed by a GET: redemption
// exists only as POST (see auth-routes.ts), so a mail scanner or link preview that fetches the page cannot spend it.
import { randomBytes } from "node:crypto";
import { deriveKey, hmac } from "./crypto";
import type { KV } from "./kv";

export const MAGIC_LINK_TTL_MS = 15 * 60 * 1000;
export const RESEND_COOLDOWN_MS = 60 * 1000;
export const EMAIL_HOURLY_MAX = 5;
export const IP_HOURLY_MAX = 20;
export const GLOBAL_DAILY_SEND_CAP = 80;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export type LinkPurpose = "signin" | "link" | "first_access";
export type TokenRecord = {
  v: 1;
  purpose: LinkPurpose;
  emailHash: string;
  /** Customer this link is bound to (signin, link). Chosen by the server at issue time, never by the browser. */
  cus?: string;
  /** first_access only: the sealed license key and purchase ref found by the Sales API lookup. */
  codeSealed?: string;
  purchaseRef?: string;
  created: number;
  exp: number;
  used?: number;
};

const keyFor = (dataKey: string, token: string) =>
  `ml/${hmac(deriveKey(dataKey, "magic-link"), token)}`;

export async function issueToken(
  kv: KV,
  dataKey: string,
  now: number,
  rec: Omit<TokenRecord, "v" | "created" | "exp">,
): Promise<string> {
  for (let i = 0; i < 3; i++) {
    const token = randomBytes(32).toString("base64url");
    const w = await kv.create(keyFor(dataKey, token), {
      v: 1,
      ...rec,
      created: now,
      exp: now + MAGIC_LINK_TTL_MS,
    } satisfies TokenRecord);
    if (w.ok) return token;
  }
  throw new Error("token_issue_failed");
}

export type Redeemed =
  | { ok: true; rec: TokenRecord }
  | { ok: false; why: "malformed" | "unknown" | "expired" | "used" | "lost_race" };

export async function redeemToken(
  kv: KV,
  dataKey: string,
  now: number,
  token: unknown,
): Promise<Redeemed> {
  if (typeof token !== "string" || !TOKEN_RE.test(token)) return { ok: false, why: "malformed" };
  const key = keyFor(dataKey, token);
  const cur = await kv.get(key);
  if (!cur) return { ok: false, why: "unknown" };
  const rec = cur.value as TokenRecord;
  if (rec.used) return { ok: false, why: "used" };
  if (now >= rec.exp) {
    await kv.delete(key).catch(() => undefined); // an expired token can never become valid again: safe to drop
    return { ok: false, why: "expired" };
  }
  const w = await kv.update(key, { ...rec, used: now } satisfies TokenRecord, cur.etag);
  return w.ok ? { ok: true, rec } : { ok: false, why: "lost_race" };
}
