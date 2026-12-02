// Mirrors the paid customer's v2 profile (dog name, life stage, interests, motivators, comfort, suitability answers) between the
// account-scoped browser key `pp.<tag>.profile.v2` and the synced Save container `save.profileV2` ({schema, at, data}), so the profile
// is part of the SERVER copy and a clean browser or a second device gets it back. Pure functions over (extras): local-store.ts calls
// them. The browser key stays a cache; the Save container is what the server keeps.
//   outbound: the browser key changed since the last mirror -> a new container (at = now) goes into the Save and syncs
//   inbound : the Save holds a container the browser key lacks and the key was not edited locally -> the key is rewritten from it
//   both edited since the last mirror: the local edit (made on this device just now) wins; the other copy is replaced on the next sync.
import { isEmptyProfile, parseProfile, type ProfileV2 } from "./v2/profile";
import { getScope, refreshScopeSubscribers, scopedKey } from "./isolation";
import { PROFILE_CONTAINER_SCHEMA } from "./save-v3/validate";
import { upgradeLegacyProfile } from "./v2/profile-legacy";
import type { Extras, ProfileContainer } from "./save-v3/types";

export const PROFILE_KEY = "pp.profile.v2";
const MIRROR_KEY = "pp.profile.mirrored.v1"; // fingerprint of the last profile known to be in sync with the Save container
export const PROFILE_RESTORED_EVENT = "pp:profile-restored";

const ls = () => window.localStorage;
const safe = <T>(f: () => T, d: T): T => {
  try {
    return f();
  } catch {
    return d;
  }
};
const fp = (p: ProfileV2): string => JSON.stringify(p);

function readKey(tag: string): ProfileV2 | null {
  return safe(() => {
    const raw = ls().getItem(scopedKey(PROFILE_KEY, tag));
    if (!raw) return null;
    const r = parseProfile(JSON.parse(raw) as unknown);
    return r.ok ? r.profile : null;
  }, null);
}
function containerOf(extras: Extras): ProfileContainer | null {
  const c = extras["profileV2"] as Partial<ProfileContainer> | undefined;
  if (!c || typeof c !== "object" || c.schema !== PROFILE_CONTAINER_SCHEMA || !c.data) return null;
  return c as ProfileContainer;
}
function parseContainer(c: ProfileContainer): ProfileV2 | null {
  const r = parseProfile(upgradeLegacyProfile(c.data));
  return r.ok ? r.profile : null;
}
const mirrorGet = (tag: string) => safe(() => ls().getItem(scopedKey(MIRROR_KEY, tag)), null);
const mirrorSet = (tag: string, v: string) =>
  safe(() => ls().setItem(scopedKey(MIRROR_KEY, tag), v), undefined);

/** Outbound. Returns `extras` with the container refreshed when the browser profile changed since the last mirror (else the same object). */
export function foldLocalProfile(extras: Extras, now: number = Date.now()): Extras {
  const tag = getScope().tag;
  if (!tag) return extras;
  const local = readKey(tag);
  if (!local) return extras;
  const mine = fp(local);
  if (mirrorGet(tag) === mine) return extras;
  const cur = containerOf(extras);
  const curP = cur ? parseContainer(cur) : null;
  if (curP && fp(curP) === mine) {
    mirrorSet(tag, mine);
    return extras;
  }
  if (curP && mirrorGet(tag) === null && isBlank(local)) return extras; // never overwrite a real server profile with an empty default
  const container: ProfileContainer = {
    schema: PROFILE_CONTAINER_SCHEMA,
    at: Math.max(now, (cur?.at ?? 0) + 1),
    data: local as unknown as Record<string, unknown>,
  };
  mirrorSet(tag, mine);
  return { ...extras, journal: extras["journal"] ?? {}, profileV2: container };
}
const isBlank = (p: ProfileV2) => isEmptyProfile(p);

/** Inbound. After a server Save was merged: rewrites the browser profile from the container when the person has not edited it here. */
export function restoreProfile(extras: Extras): boolean {
  const tag = getScope().tag;
  if (!tag) return false;
  const c = containerOf(extras);
  const incoming = c ? parseContainer(c) : null;
  if (!incoming) return false;
  const inFp = fp(incoming);
  const local = readKey(tag);
  const mirrored = mirrorGet(tag);
  if (local && fp(local) === inFp) {
    mirrorSet(tag, inFp);
    return false;
  }
  const editedHere = local !== null && mirrored !== null && fp(local) !== mirrored;
  const neverMirroredNonBlank = local !== null && mirrored === null && !isBlank(local);
  if (editedHere || neverMirroredNonBlank) return false; // a local edit not yet synced: it goes out, it is not overwritten
  const ok = safe(() => {
    ls().setItem(scopedKey(PROFILE_KEY, tag), JSON.stringify(incoming));
    return true;
  }, false);
  if (!ok) return false;
  mirrorSet(tag, inFp);
  safe(() => window.dispatchEvent(new Event(PROFILE_RESTORED_EVENT)), undefined);
  refreshScopeSubscribers(); // profile-store (and any per-account cache) re-reads the key we just wrote
  return true;
}
