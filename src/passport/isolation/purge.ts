// Clearing private local state. Storage access is wrapped everywhere: blocked or full storage must never break sign-out.
const privateStores = new Set<() => void>();
const objectUrls = new Set<string>();

/** Register a function that empties one in-memory private store (Save copy, premium library, keepsake editor state). */
export function registerPrivateStore(clear: () => void): () => void {
  privateStores.add(clear);
  return () => privateStores.delete(clear);
}
export function clearPrivateStores(): void {
  for (const f of privateStores) {
    try {
      f();
    } catch {
      /* a failing store must not stop the others */
    }
  }
}

/** Register every private object URL (keepsake previews, photo thumbnails) so sign-out can revoke it. */
export function trackObjectUrl(url: string): string {
  objectUrls.add(url);
  return url;
}
export function revokeObjectUrls(): number {
  const n = objectUrls.size;
  for (const u of objectUrls) {
    try {
      URL.revokeObjectURL(u);
    } catch {
      /* already revoked */
    }
  }
  objectUrls.clear();
  return n;
}

/** Customer-specific keys the CURRENT app still stores unscoped (a test pins this list to device-owner.ts CUSTOMER_LOCAL_KEYS). */
export const UNSCOPED_CUSTOMER_KEYS = [
  "pp.save.v1",
  "pp.plans.v1",
  "pp.revealed.v1",
  "pp.mystery-saved.v1",
  "pp.packing.v1",
  "pp.packing.v2",
  "pp.packing.v2.corrupt",
  "pp.push.device",
  "pp.acct.v1",
  "pp.acct.signout-pending.v1",
  "pp.acct.lapsed.v1",
  "pp.draft.v2",
  "pp.profile.v2",
  "pp.resume.v2",
  "pp.profile.mirrored.v1",
  "pp.owner.v1",
] as const;
export const SESSION_PRIVATE_KEYS = [
  "pp.intro.offered",
  "pp.today.v1",
  "pp.today.v2",
  "pp.quiz.draft.v1",
] as const;

/** The only keys that hold UNSYNCED work (the Save, its unsynced flag and the profile mirror). Kept in quarantine, never purged silently. */
export const PENDING_KEEP_SUFFIXES = [
  "save.v1",
  "unsynced.v1",
  "profile.v2",
  "profile.mirrored.v1",
] as const;

/**
 * Removes every `pp.<tag>.*` key, the legacy unscoped customer keys and the private session keys. Returns how many keys were removed.
 * `keepPending`: the account has changes the server has not confirmed. Only the keys that hold them (PENDING_KEEP_SUFFIXES) stay, isolated
 * under the account's own namespace; they are unreadable to any other account and are uploaded only when THAT account signs in again.
 */
export function purgeScope(tag: string, opts: { keepPending?: boolean } = {}): number {
  let n = 0;
  try {
    const prefix = `pp.${tag}.`;
    const doomed: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith(prefix)) continue;
      if (
        opts.keepPending &&
        (PENDING_KEEP_SUFFIXES as readonly string[]).includes(k.slice(prefix.length))
      )
        continue;
      doomed.push(k);
    }
    for (const k of [...doomed, ...UNSCOPED_CUSTOMER_KEYS]) {
      if (window.localStorage.getItem(k) !== null) n++;
      window.localStorage.removeItem(k);
    }
  } catch {
    /* blocked storage */
  }
  try {
    for (const k of SESSION_PRIVATE_KEYS) window.sessionStorage.removeItem(k);
  } catch {
    /* blocked storage */
  }
  void purgeCaches();
  return n;
}

/** Any copy of the protected library in the Cache API (the app writes none; this also removes a stray one from an older worker). */
export async function purgeCaches(): Promise<void> {
  try {
    if (typeof caches === "undefined") return;
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith("pp-")).map((k) => caches.delete(k)));
  } catch {
    /* no Cache API */
  }
}
