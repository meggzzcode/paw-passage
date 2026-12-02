// Stage 3: strict metadata schemas (zod strict objects). Unknown keys, unknown vocabulary and malformed values are rejected.
import { z } from "zod";
import {
  DOG_MOBILITY,
  ENGAGEMENT,
  EXCLUSION_TOKENS,
  EXPERIENCE_TYPES,
  EXPOSURE_LEVELS,
  ID_CORE_RE,
  ID_EDITION_RE,
  LIFE_STAGES,
  OWNER_MOBILITY,
  PHYSICAL,
  REF_RE,
  REWARD_KEYS,
  REWARD_RELIANCE,
  SETTINGS,
  SUPERVISION,
  TRANSPORTS,
} from "./vocab.ts";

const range = z
  .tuple([z.number().int().min(0), z.number().int().min(0)])
  .refine((r) => r[0] <= r[1], "range order");
const strs = z.array(z.string().min(1));
const exposure = z.strictObject({
  people: z.enum(EXPOSURE_LEVELS),
  dogs: z.enum(EXPOSURE_LEVELS),
  noise: z.enum(EXPOSURE_LEVELS),
  crowds: z.enum(EXPOSURE_LEVELS),
});

export const MetaCoreSchema = z.strictObject({
  ref: z.string().regex(REF_RE),
  id: z.string().regex(ID_CORE_RE),
  title: z.string().min(1),
  primary_collection: z.string().min(1), // normalized separately (names and slugs)
  secondary_collections: z.array(z.string().min(1)),
  status: z.string().min(1), // checked against CORE_STATUS_VALUES by the normalizer
  public_preview_status: z.string().min(1),
  preview_pool: z.boolean(),
  paid_full_content: z.boolean(),
  experience_type: z.enum(EXPERIENCE_TYPES),
  setting: z.enum(SETTINGS),
  duration_min: range,
  prep_min: z.number().int().min(0),
  cost_usd: range,
  required_materials: strs,
  optional_materials: strs,
  transport: z.enum(TRANSPORTS),
  physical_demand: z.enum(PHYSICAL),
  engagement: z.enum(ENGAGEMENT),
  life_stages: z.array(z.enum(LIFE_STAGES)).min(1),
  dog_mobility: z.enum(DOG_MOBILITY),
  owner_mobility: z.enum(OWNER_MOBILITY),
  environment_requirements: strs,
  enjoyed_activity_matches: strs,
  reward_reliance: z.enum(REWARD_RELIANCE),
  sensitivity_flags_excluded: z.array(z.string()),
  food_involvement: z.string().min(1),
  exposure,
  supervision: z.enum(SUPERVISION),
  caregiver_ok: z.boolean(),
  hard_exclusions: z.array(z.enum(EXCLUSION_TOKENS)),
  clarification_requirements: strs,
  stamp_map: z.array(z.string().min(1)),
  keepsake: z.strictObject({ family: z.string().min(1), theme: z.string().min(1).nullable() }),
  legacy_lineage: z.strictObject({
    equivalent_legacy_ids: z.array(z.string()),
    incorporated_legacy_ids: z.array(z.string()),
  }),
  edition_ids: z.array(z.string().regex(ID_EDITION_RE)).min(1),
});

export const MetaEditionSchema = z.strictObject({
  id: z.string().regex(ID_EDITION_RE),
  core: z.string().regex(ID_CORE_RE),
  name: z.string().min(1),
  status: z.string().min(1), // mapped by EDITION_STATUS_MAP; unknown rejects
  life_stages: z.array(z.enum(LIFE_STAGES)).min(1),
  dog_mobility: z.enum(DOG_MOBILITY),
  owner_mobility: z.enum(OWNER_MOBILITY),
  setting: z.enum(SETTINGS),
  transport: z.enum(TRANSPORTS),
  duration_min: range,
  prep_min: z.number().int().min(0),
  cost_usd: range,
  required_materials: strs,
  physical_demand: z.enum(PHYSICAL),
  engagement: z.enum(ENGAGEMENT),
  rewards: z.array(z.enum(REWARD_KEYS)),
  food_free_ok: z.boolean(),
  puppy_before_vet_clearance_ok: z.boolean(),
  recently_adopted_ok: z.boolean(),
  sitter_ok: z.boolean(),
  hard_exclusions: z.array(z.enum(EXCLUSION_TOKENS)),
  clarify: strs,
  supervision: z.enum(SUPERVISION),
  held_reason: z.string().optional(),
});
export type MetaCore = z.infer<typeof MetaCoreSchema>;
export type MetaEdition = z.infer<typeof MetaEditionSchema>;
