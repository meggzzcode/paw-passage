// Phase 6 profile schema (v2 engine). Pure and browser-safe: no node imports, no premium text.
// Safety facts are tri-state: absence is "unknown", never compatible and never incompatible. Durable facts (profile) are
// kept apart from today's circumstances (TodayV2), which are never written to the profile.
import { z } from "zod";

export const LIFE_STAGE_ANSWERS = ["puppy", "young_adult", "adult", "senior"] as const;
export const RECENT_VALUES = [
  "getting_to_know",
  "known_comfortable",
  "not_recent",
  "unknown",
] as const;
export const ABILITY_VALUES = ["full", "gentler", "limited", "unknown"] as const;
/** What the OWNER can do, one tri-state per materially different movement (yes = can do, no = cannot, unknown). */
export const MOVEMENT_KEYS = [
  "standing",
  "floor",
  "brief_walking",
  "sustained_walking",
  "stairs",
] as const;
export type MovementKey = (typeof MOVEMENT_KEYS)[number];
export const COMFORT_DIMS = [
  "familiarIndoor",
  "quietOutdoor",
  "unfamiliarPeople",
  "unfamiliarDogs",
  "busierPlaces",
] as const;
export type ComfortDim = (typeof COMFORT_DIMS)[number];
export const CONCERN_KEYS = [
  "dietary",
  "chewing",
  "guarding",
  "health",
  "noiseSensitive",
  "newPlacesSensitive",
  "heatVulnerable",
] as const;
export type ConcernKey = (typeof CONCERN_KEYS)[number];
export const ENJOY_VALUES = [
  "sniffing",
  "toys",
  "learning",
  "food_puzzles",
  "places",
  "quiet",
] as const;
export const MOTIVE_VALUES = [
  "usual_food",
  "toys",
  "play_together",
  "sniffing_exploring",
  "attention",
] as const;
export const EQUIPMENT_KEYS = [
  "low_container",
  "dog_balls",
  "new_toy",
  "puzzle_toy",
  "supportive_harness",
  "vehicle_restraint",
  "travel_crate",
  "reflective_gear",
  "tug_toy",
  "large_ball",
  "duplicate_toy",
] as const;
export type EquipmentKeyV2 = (typeof EQUIPMENT_KEYS)[number];

export const INTENTIONS = [
  "fun_home",
  "outdoor_adventure",
  "quick",
  "doggy_date",
  "learn",
  "gentle_slow",
  "weekend_plan",
  "surprise",
] as const;
export const TIME_VALUES = ["lt15", "15_30", "30_60", "long", "flexible"] as const;
export const SPEND_VALUES = ["none", "little", "special", "flexible"] as const;
export const TRANSPORT_TODAY = ["home_walk", "car", "flexible"] as const;

const tri = z.enum(["yes", "no", "unknown"]);
const comfort = z.enum(["comfortable", "uncomfortable", "unknown"]);
const keyStr = z.string().regex(/^[A-Za-z][A-Za-z0-9_:]{0,40}$/);

/** A context-specific answer. "compatible" means: this aspect is fine for the activity (the UI words the question). */
export const ClarAnswerSchema = z
  .object({
    a: z.enum(["compatible", "incompatible"]),
    at: z.number().int().nonnegative(),
    /** activity-specific confirmations are bound to an edition id (or core id); profile-level answers omit it */
    scope: z.string().max(120).optional(),
  })
  .strict();
export type ClarAnswer = z.infer<typeof ClarAnswerSchema>;

export const ProfileSchema = z
  .object({
    v: z.literal(2),
    name: z.string().max(60).optional(),
    lifeStage: z.enum([...LIFE_STAGE_ANSWERS, "unknown"]),
    recentlyWelcomed: z.enum(RECENT_VALUES),
    ability: z.enum(ABILITY_VALUES),
    comfort: z
      .object(
        Object.fromEntries(COMFORT_DIMS.map((d) => [d, comfort])) as Record<
          ComfortDim,
          typeof comfort
        >,
      )
      .strict(),
    concerns: z
      .object(
        Object.fromEntries(CONCERN_KEYS.map((k) => [k, tri])) as Record<ConcernKey, typeof tri>,
      )
      .strict(),
    enjoy: z.array(z.enum(ENJOY_VALUES)).max(6),
    enjoyUnsure: z.boolean(),
    motivators: z.array(z.enum(MOTIVE_VALUES)).max(5),
    motivatorsUnsure: z.boolean(),
    owner: z
      .object({
        movement: z
          .object(
            Object.fromEntries(MOVEMENT_KEYS.map((k) => [k, tri])) as Record<
              MovementKey,
              typeof tri
            >,
          )
          .strict(),
        hasCar: tri,
        equipment: z.partialRecord(z.enum(EQUIPMENT_KEYS), z.enum(["have", "none"])),
      })
      .strict(),
    skills: z.record(keyStr, z.enum(["yes", "no"])),
    clarifications: z.record(keyStr, ClarAnswerSchema),
    /** last-edit time per fact key (freshness); absent means "no timestamp" (legacy) */
    updated: z.record(keyStr, z.number().int().nonnegative()),
  })
  .strict();
export type ProfileV2 = z.infer<typeof ProfileSchema>;

export const TodaySchema = z
  .object({
    intention: z.enum(INTENTIONS).optional(),
    time: z.enum(TIME_VALUES).optional(),
    spend: z.enum(SPEND_VALUES).optional(),
    transport: z.enum(TRANSPORT_TODAY).optional(),
    caregiver: z.enum(["owner", "sitter"]).optional(),
    weather: z.enum(["rain", "heat", "cold", "mild"]).optional(),
    setting: z.enum(["indoor", "outdoor"]).optional(),
  })
  .strict();
export type TodayV2 = z.infer<typeof TodaySchema>;

export function emptyProfile(): ProfileV2 {
  return {
    v: 2,
    lifeStage: "unknown",
    recentlyWelcomed: "unknown",
    ability: "unknown",
    comfort: {
      familiarIndoor: "unknown",
      quietOutdoor: "unknown",
      unfamiliarPeople: "unknown",
      unfamiliarDogs: "unknown",
      busierPlaces: "unknown",
    },
    concerns: {
      dietary: "unknown",
      chewing: "unknown",
      guarding: "unknown",
      health: "unknown",
      noiseSensitive: "unknown",
      newPlacesSensitive: "unknown",
      heatVulnerable: "unknown",
    },
    enjoy: [],
    enjoyUnsure: false,
    motivators: [],
    motivatorsUnsure: false,
    owner: {
      movement: {
        standing: "unknown",
        floor: "unknown",
        brief_walking: "unknown",
        sustained_walking: "unknown",
        stairs: "unknown",
      },
      hasCar: "unknown",
      equipment: {},
    },
    skills: {},
    clarifications: {},
    updated: {},
  };
}

/** True when nothing durable is known (the name alone does not count). */
export function isEmptyProfile(p: ProfileV2): boolean {
  const e = emptyProfile();
  const strip = (x: ProfileV2) => JSON.stringify({ ...x, name: undefined, updated: undefined });
  return strip(p) === strip(e);
}

export function parseProfile(
  x: unknown,
): { ok: true; profile: ProfileV2 } | { ok: false; error: string } {
  const r = ProfileSchema.safeParse(x);
  if (!r.success) return { ok: false, error: r.error.issues[0]?.path.join(".") || "invalid" };
  return { ok: true, profile: r.data };
}

/** Stable string of the decision-relevant profile (no timestamps, no name): the ranking seed input. */
export function profileFingerprint(p: ProfileV2): string {
  const { name: _n, updated: _u, clarifications, ...rest } = p;
  const cl = Object.keys(clarifications)
    .sort()
    .map((k) => `${k}=${clarifications[k]!.a}@${clarifications[k]!.scope ?? ""}`);
  return JSON.stringify([rest, cl]);
}

export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}
