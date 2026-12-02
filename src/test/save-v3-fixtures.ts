// Synthetic Save fixtures (no customer data, no premium text). Not a test file.
import { add, emptySave, type Save } from "../passport/progress";
import { addEntry } from "../passport/save-v3/journal";
import { emptySaveV3 } from "../passport/save-v3/upgrade";
import type { SaveV3 } from "../passport/save-v3/types";
import { emptyProfile } from "../passport/v2/profile";

// UPDATED in the Phase 6 integration: schema 1 of the profile container is now the strict shared ProfileV2 (src/passport/v2/profile.ts),
// so the fixture is a valid profile instead of an arbitrary object (an unknown schema number would still be carried opaquely).
export const PROFILE_FIXTURE = { ...emptyProfile(), name: "Opaque" };
export const T0 = 1_700_000_000_000;
const adv = (n: number) => `adv-${n.toString(36).padStart(6, "a")}`;
export const A = (n: number) => adv(n);

/** A v2 save written by the current app: some completions, a memory, a repeat count, a favorite. */
export function v2Fixture(): Save {
  let s = emptySave();
  s = { ...s, rev: 3 };
  s = { ...s, done: add(add(s.done, A(1), T0), A(2), T0 + 10) };
  s = { ...s, favorites: add(s.favorites, A(1), T0 + 5) };
  s = { ...s, memories: { [A(1)]: { text: "first memory", at: T0 + 20 } } };
  s = { ...s, repeats: { [A(2)]: 2 } };
  return s;
}
/** A v3 save written by the new app: journal with ids, a library id completion, profile container. */
export function v3Fixture(): SaveV3 {
  let s = emptySaveV3();
  s = { ...s, rev: 7, done: add(add(s.done, A(1), T0), "lib-tug-together", T0 + 50) };
  s = addEntry(s, {
    id: "m-abcdefghijklmnop",
    adventure: A(1),
    kind: "memory",
    text: "a journal memory",
    now: T0 + 60,
  });
  s = addEntry(s, {
    id: "m-bbbbbbbbbbbbbbbb",
    adventure: "lib-tug-together",
    kind: "repeat",
    now: T0 + 70,
  });
  s = { ...s, profileV2: { schema: 1, at: T0 + 80, data: PROFILE_FIXTURE } };
  s = { ...s, memories: { [A(1)]: { text: "a journal memory", at: T0 + 60 } } };
  return s;
}
/** A tiny seeded PRNG so property tests are reproducible. */
export function rng(seed: number) {
  let x = seed >>> 0;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 2 ** 32;
  };
}
