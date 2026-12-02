// The paid customer's durable v2 profile, kept in ACCOUNT-SCOPED storage (`pp.<tag>.profile.v2`, src/passport/isolation) so one
// account's answers can never be read as another's on a shared device; it is emptied by the isolation purge on sign-out or
// switch. W6's Save v3 plumbing mirrors this container into `save.profileV2` ({schema, at, data}); until then it is device-local.
// Today's circumstances are never stored here (they live in component state only).
import { useEffect, useState, useSyncExternalStore } from "react";
import { emptyProfile, parseProfile, type ProfileV2 } from "@/passport/v2/profile";
import { touchProfile } from "@/passport/local-store";
import { getScope, registerPrivateStore, scopedKey, subscribeScope } from "@/passport/isolation";

export const PROFILE_KEY = "pp.profile.v2";
const listeners = new Set<() => void>();
let cache: { key: string; value: ProfileV2 } | null = null;
const emit = () => listeners.forEach((l) => l());
registerPrivateStore(() => {
  cache = null;
  emit();
});
subscribeScope(() => {
  cache = null;
  emit();
});
const key = () => scopedKey(PROFILE_KEY);

export function readProfile(): ProfileV2 {
  const k = key();
  if (cache?.key === k) return cache.value;
  let value = emptyProfile();
  try {
    const raw = window.localStorage.getItem(k);
    if (raw) {
      const p = parseProfile(JSON.parse(raw) as unknown);
      if (p.ok) value = p.profile;
    }
  } catch {
    /* blocked or unreadable storage: an empty profile (everything unknown), never a guess */
  }
  cache = { key: k, value };
  return value;
}
export function hasStoredProfile(): boolean {
  try {
    return window.localStorage.getItem(key()) !== null;
  } catch {
    return false;
  }
}

/** Replace the profile. Returns whether it was persisted (false = kept in memory only for this tab). */
export function writeProfile(p: ProfileV2): boolean {
  cache = { key: key(), value: p };
  let ok = true;
  try {
    window.localStorage.setItem(key(), JSON.stringify(p));
  } catch {
    ok = false;
  }
  emit();
  touchProfile(); // fold the profile into the synced Save now (docs/PHASE6-ACCOUNT.md section 4)
  return ok;
}

const SERVER = emptyProfile();
export function useProfileV2(): {
  ready: boolean;
  profile: ProfileV2;
  set: (p: ProfileV2) => boolean;
  scopeTag: string | null;
} {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const profile = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    readProfile,
    () => SERVER,
  );
  return { ready, profile: ready ? profile : SERVER, set: writeProfile, scopeTag: getScope().tag };
}

/** Test helper. */
export function _resetProfileStoreForTests(): void {
  cache = null;
  listeners.clear();
}
