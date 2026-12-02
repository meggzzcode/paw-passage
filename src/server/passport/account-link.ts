// Linking a VERIFIED email to the stable customer record. Called only after a magic link for that email was redeemed.
// Rules: one email -> one customer (never merged, never moved), a customer keeps the email it first verified (no arbitrary
// replacement), the operation is idempotent, and no association exists before verification.
import { deriveKey, hmac } from "./crypto";
import type { KV } from "./kv";
import type { CustomerStore, EmailLink } from "./store";

export const MAX_EMAIL_LENGTH = 254;
const EMAIL_RE = /^[^\s@<>()\\,;:"]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,}$/;

/** Trim, NFKC, lowercase. Returns null when it does not look like a single plain address. */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const e = raw.normalize("NFKC").trim().toLowerCase();
  if (e.length < 6 || e.length > MAX_EMAIL_LENGTH || !EMAIL_RE.test(e)) return null;
  return e;
}

export const emailHash = (dataKey: string, email: string): string =>
  hmac(deriveKey(dataKey, "email"), email);
export const emailIndexKey = (hash: string): string => `email/${hash}`;

export async function customerIdForEmail(kv: KV, hash: string): Promise<string | null> {
  const f = await kv.get(emailIndexKey(hash));
  return f ? ((f.value as { cus?: string }).cus ?? null) : null;
}

export type LinkOutcome =
  | { status: "linked" | "already" }
  | { status: "in_use" } // this email belongs to a different customer: never merged
  | { status: "replace_refused" } // this customer already verified a different email
  | { status: "no_customer" };

export async function linkEmail(
  kv: KV,
  store: CustomerStore,
  cus: string,
  hash: string,
  source: EmailLink["source"],
  now: number,
): Promise<LinkOutcome> {
  const cur = await store.get(cus);
  if (!cur) return { status: "no_customer" };
  if (cur.rec.emailLink && cur.rec.emailLink.hash !== hash) return { status: "replace_refused" };
  const made = await kv.create(emailIndexKey(hash), { v: 1, cus });
  if (!made.ok) {
    const owner = await customerIdForEmail(kv, hash);
    if (owner !== cus) return { status: "in_use" };
  }
  if (cur.rec.emailLink) return { status: "already" };
  // Customer-side record. A crash between the two writes is repaired by repeating the link (index exists for this cus).
  const out = await store.mutate(cus, (rec) =>
    rec.emailLink ? null : { ...rec, emailLink: { hash, linkedAt: now, source } },
  );
  if (!out) return { status: "no_customer" };
  const after = out.rec.emailLink;
  if (after && after.hash !== hash) {
    if (made.ok) await kv.delete(emailIndexKey(hash)); // lost a race to a different email: drop our orphan index entry
    return { status: "replace_refused" };
  }
  return { status: out.changed ? "linked" : "already" };
}
