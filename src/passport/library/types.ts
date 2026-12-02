// Record and projection types for the generated library artifacts. No premium text lives in this file.
import type { Availability, CollectionId, ExclusionToken, LifeStage } from "./vocab.ts";
import type { ClarifyDisposition, MaterialDisposition } from "./maps.ts";

export type Exposure = { people: string; dogs: string; noise: string; crowds: string };
export interface Issue {
  code: string;
  detail: string;
}
export interface ResolvedStep {
  n: number;
  heading: string | null;
  body: string;
}
export interface ResolvedInstructions {
  /** numbered: the edition's own numbered steps; prose_clauses: split from the compact "Resolved sequence" line;
   *  inherits_core: the core experience steps (section D) the edition declares it takes, plus its own specifics. */
  form: "numbered" | "prose_clauses" | "inherits_core";
  steps: ResolvedStep[];
  specifics: string | null;
  safety: string | null;
  pause: string[]; // core section F
  ending: string; // core section G
  capture: string; // core section I
}
export interface MaterialRow {
  key: string; // stable hash of the normalized text
  text: string;
  d: MaterialDisposition | null;
}
export interface ClarifyRow {
  key: string;
  text: string;
  d: ClarifyDisposition | null;
}
export interface EditionRecord {
  id: string;
  core: string;
  code: string;
  name: string;
  declared: string;
  availability: Availability;
  /** True when validation failed: consumers treat a rejected record exactly as held. */
  rejected: boolean;
  issues: Issue[];
  lifeStages: LifeStage[];
  lifeStagesCode: ("puppy" | "adult" | "senior")[];
  dogMobility: string;
  ownerMobility: string;
  setting: string;
  transport: string;
  durationMin: [number, number];
  prepMin: number;
  costUsd: [number, number];
  physical: string;
  engagement: string;
  rewards: string[];
  foodFreeOk: boolean;
  puppyBeforeVetClearanceOk: boolean;
  recentlyAdoptedOk: boolean;
  sitterOk: boolean;
  exclusions: ExclusionToken[];
  supervision: string;
  materials: MaterialRow[];
  clarify: ClarifyRow[];
  exposure: Exposure | null;
  exposureSource: "core" | null;
  environmentRequirements: string[];
  instructions: ResolvedInstructions | null;
}
export interface CoreRecord {
  id: string;
  ref: string;
  title: string;
  collection: CollectionId;
  secondary: CollectionId[];
  declared: string;
  availability: Availability;
  rejected: boolean;
  issues: Issue[];
  /** Available and not excluded by owner decision: the only state that reaches customers. */
  customerVisible: boolean;
  excludedByDecision: boolean;
  previewPoolDeclared: boolean;
  experienceType: string;
  setting: string;
  durationMin: [number, number];
  prepMin: number;
  costUsd: [number, number];
  transport: string;
  physical: string;
  engagement: string;
  lifeStages: LifeStage[];
  dogMobility: string;
  ownerMobility: string;
  rewardReliance: string;
  foodInvolvement: string;
  exposure: Exposure;
  supervision: string;
  caregiverOk: boolean;
  exclusions: ExclusionToken[];
  stampMap: string[];
  keepsake: {
    family: string;
    theme: string | null;
    themeResolved: string | null;
    themeFallback: boolean;
  };
  legacy: { equivalent: string[]; incorporated: string[] };
  editionIds: string[];
  enjoyedMatches: string[];
  environmentRequirements: string[];
  materialsRequired: MaterialRow[];
  materialsOptional: MaterialRow[];
  clarifications: ClarifyRow[];
}
export interface LegacyRecord {
  legacyId: string;
  title: string;
  access: string;
  relationship: "equivalent" | "equivalent_edition_level" | "incorporated" | "legacy_only";
  successorRef: string | null;
  successorId: string | null;
  /** What the Phase 3 table proposed. Not approved. */
  proposedCompletionEquivalence: boolean;
  /** Explicit approval only (ledger input); false for every row by default (fail closed). */
  approvedCompletionEquivalence: boolean;
  keptOpenable: boolean;
  restrictionFlags: string[];
  successorCustomerVisible: boolean | null;
}
export interface PublicCard {
  id: string;
  title: string;
  collection: CollectionId;
  hook: string;
  synopsis: string;
  excerpt: string;
  duration: string;
  preparation: string;
  cost: string;
  setting: string;
  requiredEquipment: string;
  additionalEquipmentCost: string;
  supervision: string;
  essentialSuitability: string;
  structured: {
    setting: string;
    durationMin: [number, number];
    prepMin: number;
    costUsd: [number, number];
    transport: string;
  };
  previewCandidate: boolean;
}
