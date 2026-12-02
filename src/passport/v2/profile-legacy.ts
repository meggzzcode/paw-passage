// Reads a ProfileV2 written before the owner-movement correction (`owner.mobility`: seated, minimal-walking, short-walk, long-walk,
// unknown) as the current shape (`owner.movement`). CONSERVATIVE: a movement is "yes" (can do) only where the old value clearly
// implies it; everything ambiguous is "unknown" (which asks, never silently clears) and nothing is ever mapped to "no".
//   long-walk -> standing, brief_walking, sustained_walking yes
//   short-walk -> standing, brief_walking yes (sustained unknown)
//   minimal-walking -> standing yes (the rest unknown)
//   seated, unknown or anything else -> all unknown
// floor and stairs are never inferred. Pure and browser-safe.
import { MOVEMENT_KEYS, ProfileSchema, type MovementKey, type ProfileV2 } from "./profile.ts";

const YES: Record<string, MovementKey[]> = {
  "long-walk": ["standing", "brief_walking", "sustained_walking"],
  "short-walk": ["standing", "brief_walking"],
  "minimal-walking": ["standing"],
};

export function movementFromLegacyMobility(m: unknown): Record<MovementKey, "yes" | "unknown"> {
  const yes = new Set(typeof m === "string" ? (YES[m] ?? []) : []);
  return Object.fromEntries(
    MOVEMENT_KEYS.map((k) => [k, yes.has(k) ? "yes" : "unknown"]),
  ) as Record<MovementKey, "yes" | "unknown">;
}

/** Returns the same value when it is already current (or not an object); otherwise a copy with `movement` in place of `mobility`. */
export function upgradeLegacyProfile(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const p = raw as Record<string, unknown>;
  const o = p["owner"];
  if (!o || typeof o !== "object" || Array.isArray(o)) return raw;
  const owner = o as Record<string, unknown>;
  if (!("mobility" in owner) || "movement" in owner) return raw;
  const { mobility, ...rest } = owner;
  return { ...p, owner: { ...rest, movement: movementFromLegacyMobility(mobility) } };
}

/** Strict parse of the current shape or of a legacy one (upgraded first). */
export function parseProfileCompat(
  x: unknown,
): { ok: true; profile: ProfileV2 } | { ok: false; error: string } {
  const r = ProfileSchema.safeParse(upgradeLegacyProfile(x));
  return r.success
    ? { ok: true, profile: r.data }
    : { ok: false, error: r.error.issues[0]?.path.join(".") || "invalid" };
}
