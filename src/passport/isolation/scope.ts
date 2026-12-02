// Account-scoped local state for shared devices (architecture section 19). Framework-light: no React, no router; the UI worker wires
// it. State machine: anonymous (tag null) -> account(tag) -> parked (session expired, same tag may resume) -> anonymous.
//   * a private view may render only when canRender(serverOwner) is true: the account the server just confirmed IS the scoped account
//   * every async result carries a request token (guard.ts); a changed epoch or tag makes it stale
//   * leaving or switching purges the previous account's private local state (purge.ts) and broadcasts to other tabs (bus.ts)
// Limits (stated, not hidden): the owner tag is not a secret; anyone with developer-tools access to an unlocked device can read
// localStorage between an expiry and the next purge; downloaded files stay under the person's control.
import { broadcast } from "./bus";
import { abortAllInflight } from "./guard";
import { clearPrivateStores, purgeScope, revokeObjectUrls } from "./purge";

export const OWNER_TAG_RE = /^[a-f0-9]{8,64}$/;
type State = { tag: string | null; parked: string | null; epoch: number; stale: boolean };
const state: State = { tag: null, parked: null, epoch: 0, stale: false };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const getScope = (): { tag: string | null; epoch: number } => ({
  tag: state.tag,
  epoch: state.epoch,
});
export const subscribeScope = (fn: () => void): (() => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** `pp.save.v1` -> `pp.<tag>.save.v1`; anonymous data lives under `pp.anon.`. */
export function scopedKey(legacyKey: string, tag: string | null = state.tag): string {
  const base = legacyKey.startsWith("pp.") ? legacyKey.slice(3) : legacyKey;
  return `pp.${tag ?? "anon"}.${base}`;
}

/** True only when the server-confirmed owner IS the scoped account and the page was not restored from bfcache unchecked. */
export function canRender(serverOwner: unknown): boolean {
  return state.tag !== null && !state.stale && serverOwner === state.tag;
}
/** Marks the page as needing a fresh identity check (bfcache restore, Back). Private views stay hidden until enterAccount/revalidated. */
export function markStale(): void {
  if (!state.stale) {
    state.stale = true;
    emit();
  }
}

/** A confirmed sign-in. A different account than the one on this device purges the earlier one BEFORE anything renders. */
export function enterAccount(tag: string): "same" | "resumed" | "entered" | "switched" {
  if (!OWNER_TAG_RE.test(tag)) throw new Error("invalid owner tag");
  if (state.tag === tag) {
    state.stale = false;
    emit();
    return "same";
  }
  let result: "resumed" | "entered" | "switched" = "entered";
  const previous = state.tag ?? state.parked;
  if (previous && previous !== tag) {
    purgeAccountLocal(previous);
    result = "switched";
  } else if (previous === tag) result = "resumed";
  state.epoch++;
  abortAllInflight();
  state.tag = tag;
  state.parked = null;
  state.stale = false;
  broadcast({ t: "switch", tag, epoch: state.epoch });
  emit();
  return result;
}

const UNSYNCED = "unsynced.v1";
export function setUnsynced(flag: boolean, tag: string | null = state.tag): void {
  if (!tag) return;
  try {
    if (flag) window.localStorage.setItem(scopedKey(UNSYNCED, tag), "1");
    else window.localStorage.removeItem(scopedKey(UNSYNCED, tag));
  } catch {
    /* blocked storage: the in-memory owner of the changes (the app) still knows */
  }
}
export function hasUnsynced(tag: string | null = state.tag): boolean {
  if (!tag) return false;
  try {
    return window.localStorage.getItem(scopedKey(UNSYNCED, tag)) === "1";
  } catch {
    return false;
  }
}

function purgeAccountLocal(tag: string): void {
  abortAllInflight();
  clearPrivateStores();
  revokeObjectUrls();
  purgeScope(tag);
}

export type LeaveResult = { ok: true } | { ok: false; reason: "unsynced_choice_required" };
/**
 * Sign-out. Honest about unsynced work: when there is any, the caller must pass discardUnsynced:true after offering "Sync first" or
 * "Sign out and discard unsynced changes". Unsynced work is NEVER kept for, or transferred to, another account.
 * The caller has already asked the server to end the session (and retried per premium-client rules).
 */
export function leaveAccount(opts: {
  discardUnsynced: boolean;
  broadcastToTabs?: boolean;
}): LeaveResult {
  const tag = state.tag ?? state.parked;
  if (tag && hasUnsynced(tag) && !opts.discardUnsynced)
    return { ok: false, reason: "unsynced_choice_required" };
  state.epoch++;
  if (tag) purgeAccountLocal(tag);
  else {
    abortAllInflight();
    clearPrivateStores();
    revokeObjectUrls();
  }
  state.tag = null;
  state.parked = null;
  state.stale = false;
  if (opts.broadcastToTabs !== false) broadcast({ t: "signout", tag: null, epoch: state.epoch });
  emit();
  return { ok: true };
}

/** The session expired (401). Private content hides at once and in-flight work stops; scoped data stays unreadable by the app until a
 *  sign-in with the SAME tag (then it resumes) or any other sign-in (then it is purged first). */
export function parkAccount(): void {
  if (!state.tag) return;
  state.epoch++;
  abortAllInflight();
  clearPrivateStores();
  revokeObjectUrls();
  state.parked = state.tag;
  state.tag = null;
  emit();
}

/** Another tab signed out or switched: do the same locally without broadcasting again. */
export function applyRemote(msg: {
  t: "signout" | "switch";
  tag?: string | null;
}): "ignored" | "left" | "switched" {
  if (msg.t === "signout") {
    if (!state.tag && !state.parked) return "ignored";
    leaveAccount({ discardUnsynced: true, broadcastToTabs: false });
    return "left";
  }
  if (msg.tag && msg.tag !== state.tag && (state.tag || state.parked)) {
    const prev = state.tag ?? state.parked!;
    purgeAccountLocal(prev);
    state.epoch++;
    state.tag = null;
    state.parked = null;
    emit();
    return "switched";
  }
  return "ignored";
}

/** Anonymous visitor data is adopted by the FIRST account only; a second account never inherits it. */
export function adoptAnonymous(tag: string, legacyKeys: readonly string[]): boolean {
  const FLAG = "pp.anon-claimed.v1";
  try {
    if (window.localStorage.getItem(FLAG)) return false;
    for (const k of legacyKeys) {
      const from = scopedKey(k, null);
      const v = window.localStorage.getItem(from);
      if (v !== null) {
        window.localStorage.setItem(scopedKey(k, tag), v);
        window.localStorage.removeItem(from);
      }
    }
    window.localStorage.setItem(FLAG, tag);
    return true;
  } catch {
    return false;
  }
}

/** Test helper. */
export function _resetScopeForTests(): void {
  state.tag = null;
  state.parked = null;
  state.epoch = 0;
  state.stale = false;
  listeners.clear();
}
