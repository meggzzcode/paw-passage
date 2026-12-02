// Entitlement access decisions under provider outages. Pure functions, so the rule is easy to test and to read.
//
// Rules (Phase 6, section 19):
//  - An outage never grants NEW access (the access endpoints answer 503; see api.ts).
//  - A previously verified, still-active customer keeps access for up to OUTAGE_GRACE_MS measured from the last
//    SUCCESSFUL verification (`lastSuccessAt`). Failed checks never move that clock, so grace is never extended.
//  - Refunded, disputed, revoked (and any other non-active) entitlements get no grace: an explicit disqualifying answer
//    is not an outage, and a timeout is not a refund.
//  - Past the grace the customer is "paused" (verification_unavailable): progress and written memories are untouched,
//    premium text pauses, and the next successful check restores access automatically.
import type { Entitlement } from "./store";

export const OUTAGE_GRACE_MS = 72 * 60 * 60 * 1000;

export type AccessState =
  | "active" // verified (or no check due)
  | "grace" // provider unreachable, inside the 72 h window
  | "verification_unavailable" // provider unreachable, window over: paused, not revoked
  | "refunded"
  | "disputed"
  | "revoked";

export type AccessDecision = { entitled: boolean; state: AccessState; graceEndsAt?: number };

export const lastSuccessOf = (ent: Entitlement): number => ent.lastSuccessAt ?? ent.lastVerifiedAt;

/** `providerUnavailable` is true only when a due re-check was attempted this request and the provider could not answer. */
export function decideAccess(
  ent: Entitlement,
  now: number,
  providerUnavailable: boolean,
): AccessDecision {
  if (ent.status !== "active") return { entitled: false, state: ent.status };
  if (!providerUnavailable) return { entitled: true, state: "active" };
  const graceEndsAt = lastSuccessOf(ent) + OUTAGE_GRACE_MS;
  return now <= graceEndsAt
    ? { entitled: true, state: "grace", graceEndsAt }
    : { entitled: false, state: "verification_unavailable", graceEndsAt };
}
