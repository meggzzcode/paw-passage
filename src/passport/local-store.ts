// Local progress for visitors without an account. Plain functions plus a tiny subscribe API (no React import here).
// Storage can be blocked or full (private windows, cleared data), so every access is wrapped and the app still works in memory.
import {
  add,
  addToCollection,
  chooseStarter,
  createCollection,
  deleteCollection,
  emptySave,
  recordRepeat,
  remove,
  removeFromCollection,
  renameCollection,
  revealStarter as revealStarterIn,
  reorderCollection,
  setSmartFilters,
  MAX_MEMORY_CHARS,
  type Save,
  type TimedSet,
} from "./progress";
import {
  mergeTolerant,
  readTolerant,
  splitTrusted,
  writeTolerant,
  type Tolerant,
} from "./save-v3/tolerant";
import { libraryV2OnInBuild } from "./library-cutover";
import { addEntry, deleteEntry, derivedMemories, editEntry, repeatCount } from "./save-v3/journal";
import { newMemoryId } from "./save-v3/ids";
import type { SaveV3 } from "./save-v3/types";
import { upgradeLegacyProfile } from "./v2/profile-legacy";
import { foldLocalProfile, restoreProfile } from "./profile-bridge";
import {
  _resetScopeForTests,
  getScope,
  registerPrivateStore,
  scopedKey,
  subscribeScope,
} from "./isolation";
import type { CustomCollection, DogProfile, OwnerPrefs, SessionFilters } from "./profile";

/** The legacy (unscoped) key. Still the key for a visitor with no account; a signed-in account uses its own namespace. */
export const STORAGE_KEY = "pp.save.v1";
export type SaveState = "saved" | "memory-only";

/**
 * Where the Save lives: no account in scope (a free visitor): the legacy key, exactly as before. A signed-in account (isolation scope
 * tag, set by account-scope.ts from the server-confirmed owner): `pp.<tag>.save.v1`, so one account's records can never be read as
 * another's. Switching accounts re-reads from the new key (see subscribeScope below) and the memory copy is cleared on purge.
 */
export function storageKey(): string {
  const tag = getScope().tag;
  return tag ? scopedKey(STORAGE_KEY, tag) : STORAGE_KEY;
}

// N-1 tolerant reader (docs/PHASE6-SAVE.md section 3): a v3 Save written by a newer app, or by the server, is read, edited and
// written back WITHOUT losing the fields this app does not understand (`extras`). Without extras this behaves exactly like v2.
let current: Save | null = null;
let extras: Tolerant["extras"] = {};
let version = 2;
let state: SaveState = "saved";
const listeners = new Set<() => void>();

/**
 * With the new-library flag on, the Save is a v3 Save with a journal from the start, so `lib-` ids, repeat events and several memories
 * per adventure are legal on the wire (the server's tolerant reader carries v3 either way). Off: nothing changes (v2 unless a newer
 * record was read).
 */
function baseline() {
  if (!libraryV2OnInBuild()) return;
  version = Math.max(version, 3);
  if (version === 3 && !("journal" in extras)) extras = { ...extras, journal: {} };
}

function read(): Save {
  extras = {};
  version = 2;
  try {
    const raw = window.localStorage.getItem(storageKey());
    if (raw) {
      const t = readTolerant(JSON.parse(raw) as unknown); // v1 and v2 are upgraded here, v3 is carried through
      if (t) {
        extras = t.extras;
        version = t.version;
        baseline();
        return t.save;
      }
    }
  } catch {
    state = "memory-only";
  }
  baseline();
  return emptySave();
}

export function getSave(): Save {
  if (current === null) current = typeof window === "undefined" ? emptySave() : read();
  return current;
}
/** The Save as it goes on the wire and to storage: the v2 fields plus every field this app only carries. */
export function getWireSave(): Save {
  const folded = foldLocalProfile(extras); // the browser's v2 profile travels with the Save (profile-bridge.ts)
  if (folded !== extras) {
    extras = folded;
    version = Math.max(3, version);
  }
  return writeTolerant({ save: getSave(), extras, version });
}
/** The browser's v2 profile was written (profile-store.writeProfile): fold it into the Save now so it syncs without waiting for another edit. */
export function touchProfile(): void {
  getWireSave();
  listeners.forEach((l) => l());
}
export const getSaveState = (): SaveState => state;
export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function commit(next: Save) {
  current = next;
  try {
    window.localStorage.setItem(
      storageKey(),
      JSON.stringify(writeTolerant({ save: next, extras, version })),
    );
    state = "saved";
  } catch {
    state = "memory-only"; // never claim it was saved when it was not
  }
  listeners.forEach((l) => l());
}

const mutateSet =
  (key: "done" | "favorites" | "saved", fn: (s: TimedSet, id: string, now: number) => TimedSet) =>
  (id: string, now = Date.now()) => {
    const s = getSave();
    const next = fn(s[key], id, now);
    if (next !== s[key]) commit({ ...s, [key]: next });
  };

export const completeAdventure = mutateSet("done", add);
export const undoCompletion = mutateSet("done", remove);
export const favorite = mutateSet("favorites", add);
export const unfavorite = mutateSet("favorites", remove);
export const saveForLater = mutateSet("saved", add);
export const unsaveForLater = mutateSet("saved", remove);

/** Save-before-you-buy: bookmarks of public preview ids use the same "saved" set, so they survive a purchase. */
export const bookmarkPreview = saveForLater;
export const unbookmarkPreview = unsaveForLater;

export function setMemory(id: string, text: string, now = Date.now()) {
  const s = getSave();
  const clean = text.trim().slice(0, MAX_MEMORY_CHARS);
  const memories = { ...s.memories };
  if (clean) memories[id] = { text: clean, at: now };
  else delete memories[id];
  commit({ ...s, memories });
}

export function setProfile(data: Partial<DogProfile>, now = Date.now()) {
  const s = getSave();
  commit({
    ...s,
    profile: { data: { ...s.profile.data, ...data }, at: Math.max(now, s.profile.at) },
  });
}

export function setOwner(partial: OwnerPrefs, now = Date.now()) {
  const s = getSave();
  commit({ ...s, owner: { data: { ...s.owner.data, ...partial }, at: Math.max(now, s.owner.at) } });
}

/** Records "liked" or "not-for-us" for an adventure; null clears it on this device. */
export function setFeedback(id: string, value: "liked" | "not-for-us" | null, now = Date.now()) {
  const s = getSave();
  const cur = s.feedback[id];
  if (value === null) {
    if (!cur) return;
    const feedback = { ...s.feedback };
    delete feedback[id];
    commit({ ...s, feedback });
    return;
  }
  if (cur?.value === value) return;
  commit({
    ...s,
    feedback: { ...s.feedback, [id]: { value, at: Math.max(now, (cur?.at ?? 0) + 1) } },
  });
}

/** A repeat memory. Never counted as a new adventure. Library ids record a journal repeat event (a stable id, safe to retry); legacy ids raise the numeric count as before. */
export function repeatAdventure(id: string, now = Date.now()) {
  if (libraryV2OnInBuild() && id.startsWith("lib-")) {
    getSave();
    const next = addEntry(asV3(), { id: newMemoryId(), adventure: id, kind: "repeat", now });
    commitJournal(next);
    return;
  }
  const s = getSave();
  const next = recordRepeat(s, id);
  if (next !== s) commit(next);
}

// ---- journal (flag on): several memories per adventure, each with a stable id
const asV3 = (): SaveV3 => ({ ...getSave(), ...extras, v: 3 }) as unknown as SaveV3;
function commitJournal(next: SaveV3) {
  const journal = next.journal;
  if (journal === (extras["journal"] as SaveV3["journal"] | undefined)) return;
  extras = { ...extras, journal };
  version = Math.max(version, 3);
  // the v2 `memories` mirror shows the newest live memory per adventure, so an older app still sees one
  const s = getSave();
  commit({ ...s, memories: { ...s.memories, ...derivedMemories(journal) } });
}
/** Adds one more memory for an adventure (flag on). Returns its stable id, or null when the flag is off or the text is empty. */
export function addMemory(adventure: string, text: string, now = Date.now()): string | null {
  if (!libraryV2OnInBuild() || !text.trim()) return null;
  getSave();
  const id = newMemoryId();
  commitJournal(addEntry(asV3(), { id, adventure, kind: "memory", text: text.trim(), now }));
  return id;
}
export function editMemory(memoryId: string, text: string, now = Date.now()) {
  if (!libraryV2OnInBuild()) return;
  getSave();
  commitJournal(editEntry(asV3(), memoryId, text, now));
}
export function removeMemory(memoryId: string, now = Date.now()) {
  if (!libraryV2OnInBuild()) return;
  getSave();
  commitJournal(deleteEntry(asV3(), memoryId, now));
}
/** Live memories of one adventure, newest first (flag on); with the flag off, the single v2 memory if any. */
export function listMemories(adventure: string): { id: string; text: string; at: number }[] {
  const s = getSave();
  const j = (extras["journal"] ?? {}) as SaveV3["journal"];
  const out = Object.values(j)
    .filter(
      (e) =>
        e.kind === "memory" &&
        e.adventure === adventure &&
        (e.deleted === 0 || e.edited > e.deleted),
    )
    .map((e) => ({ id: e.id, text: e.text, at: e.edited }))
    .sort((a, b) => b.at - a.at);
  if (out.length === 0 && s.memories[adventure])
    return [
      {
        id: `m-legacy-${adventure}`,
        text: s.memories[adventure].text,
        at: s.memories[adventure].at,
      },
    ];
  return out;
}
/** Repeat count of an adventure: journal repeat events plus the frozen numeric base. */
export const repeatsOf = (adventure: string): number =>
  repeatCount(
    { journal: (extras["journal"] ?? {}) as SaveV3["journal"], repeats: getSave().repeats },
    adventure,
  );

const apply = (next: Save) => {
  if (next !== getSave()) commit(next);
};
/** Remembers the free visitor's one picked adventure (null clears it). Ignored once that adventure is completed. */
export const setStarter = (id: string | null, now = Date.now()) =>
  apply(chooseStarter(getSave(), id, now));
/** Accepts the recommendation: from here the full instructions stay readable on this device. */
export const revealStarter = (now = Date.now()) => apply(revealStarterIn(getSave(), now));
export const newCollection = (c: CustomCollection, now = Date.now()) =>
  apply(createCollection(getSave(), c, now));
export const renameCustomCollection = (id: string, name: string, now = Date.now()) =>
  apply(renameCollection(getSave(), id, name, now));
export const addToCustomCollection = (id: string, advId: string, now = Date.now()) =>
  apply(addToCollection(getSave(), id, advId, now));
export const removeFromCustomCollection = (id: string, advId: string, now = Date.now()) =>
  apply(removeFromCollection(getSave(), id, advId, now));
export const reorderCustomCollection = (id: string, ids: string[], now = Date.now()) =>
  apply(reorderCollection(getSave(), id, ids, now));
export const updateSmartFilters = (id: string, filters: SessionFilters, now = Date.now()) =>
  apply(setSmartFilters(getSave(), id, filters, now));
export const deleteCustomCollection = (id: string, now = Date.now()) =>
  apply(deleteCollection(getSave(), id, now));

/** Download-friendly export and a validated import that merges (never replaces) what is already here. */
export const exportJson = (): string => JSON.stringify(getWireSave(), null, 2);
export function importJson(text: string): { ok: true } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: "That file is not valid JSON." };
  }
  const upgraded = readTolerant(parsed);
  if (!upgraded) return { ok: false, error: "That file is not a Paws & Passage save." };
  // An older export may carry the profile with `owner.mobility`: read it as `owner.movement`, conservatively (profile-legacy.ts).
  const pv2 = upgraded.extras["profileV2"] as { data?: unknown } | undefined;
  if (pv2 && typeof pv2 === "object" && pv2.data !== undefined)
    upgraded.extras = {
      ...upgraded.extras,
      profileV2: { ...pv2, data: upgradeLegacyProfile(pv2.data) },
    };
  adopt(
    mergeTolerant(
      { save: getSave(), extras, version },
      { ...upgraded, save: { ...upgraded.save, rev: 0 } },
    ),
  );
  return { ok: true };
}

/** Merges a Save that came from the server into this device's copy (never replaces). No-op when nothing new. */
export function mergeRemote(remote: Save) {
  // `remote` is the sync layer's already-validated wire Save (readTolerant + writeTolerant), as before: trusted, not re-validated.
  const incoming = splitTrusted({ ...remote, rev: 0 });
  const before = JSON.stringify(getWireSave());
  const m = mergeTolerant({ save: getSave(), extras, version }, incoming);
  const after = JSON.stringify(writeTolerant(m));
  if (after !== before) adopt(m);
  restoreProfile(extras); // a profile saved on another device or browser comes back from the server copy
}

function adopt(m: Tolerant) {
  extras = m.extras;
  version = m.version;
  baseline();
  commit(m.save);
}

export function clearLocal() {
  extras = {};
  version = 2;
  baseline();
  try {
    window.localStorage.removeItem(storageKey());
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* nothing stored or storage blocked */
  }
  commit(emptySave());
}

/** The account in scope changed (sign-in, switch, sign-out, another tab): drop the memory copy and read the right key next time. */
function rescope() {
  current = null;
  extras = {};
  version = 2;
  state = "saved";
  listeners.forEach((l) => l());
}
const scopeSub = () => {
  if (typeof window !== "undefined") subscribeScope(rescope);
};
if (typeof window !== "undefined") {
  scopeSub();
  registerPrivateStore(() => {
    current = null;
    extras = {};
    version = 2;
  });
}

/** Test helper: forget the in-memory copy so the next read goes to storage. */
export function _resetForTests() {
  _resetScopeForTests(); // the account in scope is part of this module's state (and clears its subscribers: re-subscribed below)
  scopeSub();
  current = null;
  extras = {};
  version = 2;
  state = "saved";
  listeners.clear();
}
