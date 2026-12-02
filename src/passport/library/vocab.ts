// Phase 6 content ingestion: closed vocabularies and fixed release decisions. Pure data, no premium text.
// Types are erasable (no enums) so Node can import these files directly (scripts/content-ingest.mjs, scripts/check-leaks.mjs).

export const COLLECTION_IDS = [
  "little-dates-together",
  "the-curious-explorer",
  "play-learn-bond",
  "cozy-days-in",
  "life-in-the-slow-lane",
  "busy-days-little-breaks",
  "days-worth-remembering",
] as const;
export type CollectionId = (typeof COLLECTION_IDS)[number];

/** Display names and the one slug that appears in the source (a defect) all map to one canonical id. */
export const COLLECTION_NAME_MAP: Readonly<Record<string, CollectionId>> = {
  "Little Dates Together": "little-dates-together",
  "The Curious Explorer": "the-curious-explorer",
  "Play, Learn & Bond": "play-learn-bond",
  "Cozy Days In": "cozy-days-in",
  "Life in the Slow Lane": "life-in-the-slow-lane",
  "Busy Days & Little Breaks": "busy-days-little-breaks",
  "Days Worth Remembering": "days-worth-remembering",
  // slug forms (the source writes `life-in-the-slow-lane` for the six Slow Lane cores)
  "little-dates-together": "little-dates-together",
  "the-curious-explorer": "the-curious-explorer",
  "play-learn-bond": "play-learn-bond",
  "cozy-days-in": "cozy-days-in",
  "life-in-the-slow-lane": "life-in-the-slow-lane",
  "busy-days-little-breaks": "busy-days-little-breaks",
  "busy-days-and-little-breaks": "busy-days-little-breaks", // slug variant used in two Slow Lane cores' secondary tags
  "days-worth-remembering": "days-worth-remembering",
};

/** Target allocation of available cores per collection (owner decision; 52 in total). */
export const TARGET_ALLOCATION: Readonly<Record<CollectionId, number>> = {
  "little-dates-together": 8,
  "the-curious-explorer": 9,
  "play-learn-bond": 9,
  "cozy-days-in": 9,
  "life-in-the-slow-lane": 6,
  "busy-days-little-breaks": 6,
  "days-worth-remembering": 5,
};
export const TARGET_TOTAL = 52;
/** "50+ adventures" is claimed only when at least this many cores are available. */
export const CLAIM_THRESHOLD = 50;

export type Availability = "available" | "pending_verification" | "held";
/** Source status to release status. An absent or unknown source status is rejected: there is no default. */
export const EDITION_STATUS_MAP: Readonly<Record<string, Availability>> = {
  complete: "available",
  pending_equipment_verification: "pending_verification",
  held: "held",
};
export const CORE_STATUS_VALUES = ["complete", "partially_held", "held"] as const;

/** Fixed owner decisions (Prompt 09 sections 3 and 9). Retained in the local editorial records, never customer-facing. */
export const EXCLUDED_REFS: ReadonlySet<string> = new Set(["A22", "A26"]);
export const PREVIEW_SUBSTITUTE: Readonly<Record<string, string>> = { A22: "A20" };
/** The fixed twelve-candidate preview pool (library section 6). */
export const PREVIEW_POOL_REFS = [
  "A01",
  "A07",
  "A11",
  "A17",
  "A18",
  "A19",
  "A22",
  "A29",
  "A37",
  "A39",
  "A44",
  "A50",
] as const;

export const LIFE_STAGES = ["puppy", "young_adult", "adult", "mature", "senior"] as const;
export type LifeStage = (typeof LIFE_STAGES)[number];
/** Library life stages to the code vocabulary (`LIFE_STAGES` in src/passport/schema.ts: puppy, adult, senior).
 *  `mature` is an adult dog who is not yet senior, so it maps to adult (documented in docs/PHASE6-CONTENT.md). */
export const LIFE_STAGE_TO_CODE: Readonly<Record<LifeStage, "puppy" | "adult" | "senior">> = {
  puppy: "puppy",
  young_adult: "adult",
  adult: "adult",
  mature: "adult",
  senior: "senior",
};

export const SETTINGS = ["indoor", "outdoor", "either", "venue"] as const;
export const TRANSPORTS = ["none", "optional_car", "car_required"] as const;
export const PHYSICAL = ["minimal", "low", "moderate"] as const;
export const ENGAGEMENT = ["calm", "moderate", "active"] as const;
export const SUPERVISION = ["together", "together_with_active_supervision"] as const;
export const DOG_MOBILITY = ["any", "reduced_ok", "full_only"] as const;
export const OWNER_MOBILITY = ["any", "limited_ok", "full_only"] as const;
export const REWARD_RELIANCE = [
  "food_optional",
  "food_or_toy",
  "toy_or_play",
  "environment_only",
  "companionship",
] as const;
export const EXPOSURE_LEVELS = ["none", "low", "moderate", "high"] as const;
export const EXPERIENCE_TYPES = [
  "date",
  "outing",
  "play",
  "search",
  "learning",
  "planning",
  "rest",
  "celebration",
] as const;
export const REWARD_KEYS = [
  "food_usual",
  "food_treat",
  "sniffing",
  "companionship",
  "familiar_enrichment_item",
  "play",
  "toy",
  "praise_if_enjoyed",
  "exploring",
] as const;

/** Closed exclusion-token set (architecture 6.3), plus `being_confined` (seen once in the source; added to the set explicitly). */
export const EXCLUSION_TOKENS = [
  "crowd_sensitive",
  "noise_sensitive",
  "unfamiliar_person_reactive",
  "unfamiliar_dog_reactive",
  "heat_vulnerable",
  "resource_guarding",
  "mouthing_swallowing_risk",
  "food_restricted_no_ration_use",
  "frustration_prone",
  "mobility_limited_full_only",
  "separation_distress",
  "car_distress",
  "no_secure_space",
  "puppy_before_vet_clearance",
  "unvaccinated_puppy",
  "recently_adopted_not_settled",
  "pain_or_illness_without_vet_advice",
  "being_confined",
] as const;
export type ExclusionToken = (typeof EXCLUSION_TOKENS)[number];

/** Stamp slugs (content/stamps.yml) and keepsake families (src/passport/schema.ts) are injected as a registry so tests can use fixtures. */
export interface Registry {
  stamps: ReadonlySet<string>;
  /** family -> theme ids; the FIRST theme of a family is its documented fallback (THEME_REGISTRY order). */
  themes: Readonly<Record<string, readonly string[]>>;
}

export const ID_CORE_RE = /^lib-[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const ID_EDITION_RE = /^(lib-[a-z0-9]+(?:-[a-z0-9]+)*)-V-([a-z0-9]+(?:-[a-z0-9]+)*)$/;
export const REF_RE = /^A\d{2}$/;
export const LEGACY_ID_RE = /^adv-[a-z0-9]{6}$/;

/** Editions withheld from the initial release by owner or consultant decision. They stay in the canonical editorial source and in the
 *  local records as `held` (not rejected); a core stays available only through its other, independently compatible editions. */
export const EDITION_HOLDS: Readonly<Record<string, string>> = {
  "lib-our-first-little-getaway-V-ground-floor":
    "overnight accommodation component (decision: held for the initial release)",
  "lib-our-first-little-getaway-V-accessible-low-demand":
    "unresolved overnight component: the edition's own duration is 'a half day or one night'",
};

/** Customer-facing life-stage options (Prompt 07 quiz, life stage question): puppy, young adult, adult, senior, not sure.
 *  `mature` exists only in the editorial vocabulary; it is never a customer option. */
export const CUSTOMER_LIFE_STAGES = ["puppy", "young_adult", "adult", "senior", "unknown"] as const;
export type CustomerLifeStage = (typeof CUSTOMER_LIFE_STAGES)[number];

/** Primary commercial cards: the twelve-candidate preview pool (A22 replaced by A20). The image map must cover each: mapped or an explicit gap. */
export const PRIMARY_CARD_REFS = [
  "A01",
  "A07",
  "A11",
  "A17",
  "A18",
  "A19",
  "A20",
  "A29",
  "A37",
  "A39",
  "A44",
  "A50",
] as const;
