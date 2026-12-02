// Glue between the server-confirmed session owner and the shared-device isolation modules (src/passport/isolation). NEW in the Phase 6
// integration. Rules (docs/PHASE6-INTEGRATION.md section 4):
//  * The account tag comes ONLY from the server (`owner` in /api/session or activate/redeem). Never from local storage.
//  * Browser storage for a signed-in account is `pp.<tag>.*`. A visitor with no account keeps the legacy `pp.save.v1`.
//  * One-time migration of the legacy Save into the signed-in account's namespace happens only when the legacy records are not
//    another customer's (device-owner says "claimed" = nobody's, or "same" = this account). On "conflict" the legacy records stay
//    exactly where they are, untouched and unreadable to the new account, and are never merged into it.
//  * Expiry parks the account (hidden, same account resumes, any other account purges first); other tabs sign out via the bus; a
//    bfcache restore hides private content until the identity is confirmed again.
import { mergeTolerant, readTolerant, writeTolerant } from "./save-v3/tolerant";
import {
  applyRemote,
  enterAccount,
  getScope,
  installPageRestoreGuard,
  OWNER_TAG_RE,
  parkAccount,
  scopedKey,
  startBus,
} from "./isolation";

const LEGACY_SAVE_KEY = "pp.save.v1";
export type OwnerClaim = "none" | "claimed" | "same" | "conflict";

/** Moves (merging) the legacy unscoped Save into `pp.<tag>.save.v1`. Never overwrites: an existing scoped Save is merged with it. */
export function migrateLegacySave(tag: string): "migrated" | "nothing" | "failed" {
  try {
    const legacy = window.localStorage.getItem(LEGACY_SAVE_KEY);
    if (legacy === null) return "nothing";
    const into = scopedKey(LEGACY_SAVE_KEY, tag);
    const a = readTolerant(JSON.parse(legacy) as unknown);
    const existing = window.localStorage.getItem(into);
    const b = existing === null ? null : readTolerant(JSON.parse(existing) as unknown);
    if (!a && !b) return "failed";
    const out = a && b ? mergeTolerant(b, a) : (a ?? b)!;
    window.localStorage.setItem(into, JSON.stringify(writeTolerant(out)));
    window.localStorage.removeItem(LEGACY_SAVE_KEY); // only after the scoped copy is written
    return "migrated";
  } catch {
    return "failed"; // storage blocked or unreadable: the legacy record is left where it is
  }
}

/** Called with the server-confirmed owner and the device-owner decision. Safe to call repeatedly. */
export function activateAccountScope(tag: unknown, claim: OwnerClaim): void {
  if (typeof window === "undefined" || typeof tag !== "string" || !OWNER_TAG_RE.test(tag)) return;
  if (claim === "claimed" || claim === "same") migrateLegacySave(tag);
  // (a migration must run BEFORE the scope switches, so the very first read after the switch already sees the data)
  // Entering a DIFFERENT account purges the earlier one, and that purge also removes the unscoped per-browser flags below. They belong
  // to the session that is signing in right now ("this browser has an account", the owner marker that drives the shared-device
  // choice, the sign-out/expiry flags), so they are put back exactly as they were.
  const keep = BROWSER_FLAGS.map((k) => [k, safeGet(k)] as const);
  enterAccount(tag);
  for (const [k, v] of keep) if (v !== null && safeGet(k) === null) safeSet(k, v);
}

const BROWSER_FLAGS = [
  "pp.acct.v1",
  "pp.acct.signout-pending.v1",
  "pp.acct.lapsed.v1",
  "pp.owner.v1",
] as const;
const safeGet = (k: string): string | null => {
  try {
    return window.localStorage.getItem(k);
  } catch {
    return null;
  }
};
const safeSet = (k: string, v: string) => {
  try {
    window.localStorage.setItem(k, v);
  } catch {
    /* blocked storage */
  }
};

/** The session ended or expired: private content hides at once; the same account resumes, any other account purges first. */
export function deactivateAccountScope(): void {
  if (typeof window !== "undefined" && getScope().tag) parkAccount();
}

let started: (() => void) | null = null;
/** Once per page load: other-tab sign-out/switch and the bfcache guard. `revalidate` re-asks the server who this browser is. */
export function startAccountRuntime(revalidate: () => void | Promise<void>): () => void {
  if (typeof window === "undefined" || started) return started ?? (() => {});
  const stopBus = startBus((m) => void applyRemote(m));
  const stopGuard = installPageRestoreGuard({ revalidate });
  started = () => {
    stopBus();
    stopGuard();
    started = null;
  };
  return started;
}
