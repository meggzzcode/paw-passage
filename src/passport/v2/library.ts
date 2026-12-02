// Engine-facing library facts. Structural, serialisable, browser-safe. The engine never needs premium instructions: only
// edition facts, normalized material/clarification dispositions and the short edition label (customer-facing already).
import type { CoreRecord, EditionRecord } from "../library/types.ts";
import type { LifeStage } from "../library/vocab.ts";
import { AGE_DEPENDENT, ownerRequirements } from "./owner-movement.ts";
import type { OwnerReq } from "./owner-movement.ts";

export interface EngineMaterial {
  key: string;
  cls: string | null;
  equipKey: string | null;
  acquisition: "none" | "if_not_owned" | "necessary" | null;
  /** false: the owner's existing item is not acceptable (a specific item must be obtained) */
  existingAcceptable: boolean | null;
  compat: string | null;
  severity: "safety_critical" | "practical" | null;
  unknown: "disclose_only" | "ask_equipment" | "ask_compat" | "precheck" | null;
}
export interface EngineClarify {
  key: string;
  kind: string | null;
  clarifyKey: string | null;
  also: string[];
  severity: "safety_critical" | "practical" | null;
  ask: boolean;
  unknown: "conditional" | "precheck" | "none" | null;
  /** normalization rule id (e.g. fees-policy), used for fee and charge handling */
  rule: string | null;
}
export interface EngineEdition {
  id: string;
  core: string;
  name: string;
  availability: "available" | "pending_verification" | "held";
  rejected: boolean;
  lifeStages: LifeStage[];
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
  exclusions: string[];
  supervision: string;
  exposure: { people: string; dogs: string; noise: string; crowds: string } | null;
  environmentRequirements: string[];
  materials: EngineMaterial[];
  clarify: EngineClarify[];
  /** resolved owner-movement requirements; null = unresolved (never cleared silently) */
  ownerMovement: OwnerReq[] | null;
  /** an age-dependent condition in the resolved text, or null */
  ageDependent: string | null;
}
export interface EngineCore {
  id: string;
  ref: string;
  title: string;
  collection: string;
  secondary: string[];
  experienceType: string;
  enjoyedMatches: string[];
  caregiverOk: boolean;
  customerVisible: boolean;
  editions: EngineEdition[];
}
export interface EngineLibrary {
  version: 1;
  cores: EngineCore[];
}

/** Build from the pipeline's validated records (cores.json + editions.json). Only customer-visible cores and available,
 *  non-rejected editions enter the engine library: held, pending, rejected and excluded (A22/A26) content never does. */
export function buildEngineLibrary(cores: CoreRecord[], editions: EditionRecord[]): EngineLibrary {
  const out: EngineCore[] = [];
  for (const c of cores) {
    if (!c.customerVisible || c.rejected) continue;
    const eds = editions
      .filter((e) => e.core === c.id && e.availability === "available" && !e.rejected)
      .map((e): EngineEdition => ({
        id: e.id,
        core: e.core,
        name: e.name,
        availability: e.availability,
        rejected: e.rejected,
        lifeStages: e.lifeStages,
        dogMobility: e.dogMobility,
        ownerMobility: e.ownerMobility,
        setting: e.setting,
        transport: e.transport,
        durationMin: e.durationMin,
        prepMin: e.prepMin,
        costUsd: e.costUsd,
        physical: e.physical,
        engagement: e.engagement,
        rewards: e.rewards,
        foodFreeOk: e.foodFreeOk,
        puppyBeforeVetClearanceOk: e.puppyBeforeVetClearanceOk,
        recentlyAdoptedOk: e.recentlyAdoptedOk,
        sitterOk: e.sitterOk,
        exclusions: e.exclusions,
        supervision: e.supervision,
        exposure: e.exposure,
        environmentRequirements: e.environmentRequirements,
        materials: e.materials.map((m) => ({
          key: m.key,
          cls: m.d?.cls ?? null,
          equipKey: m.d?.equipKey ?? null,
          acquisition: m.d?.acquisition ?? null,
          existingAcceptable: m.d?.existingAcceptable ?? null,
          compat: m.d?.compat ?? null,
          severity: m.d?.severity ?? null,
          unknown: m.d?.unknown ?? null,
        })),
        clarify: e.clarify.map((q) => ({
          key: q.key,
          kind: q.d?.kind ?? null,
          clarifyKey: q.d?.key ?? null,
          also: q.d?.also ?? [],
          severity: q.d?.severity ?? null,
          ask: q.d?.ask ?? false,
          unknown: q.d?.unknown ?? null,
          rule: q.d?.rule ?? null,
        })),
        ownerMovement: ownerRequirements(e.id, e.ownerMobility),
        ageDependent: AGE_DEPENDENT[e.id] ?? null,
      }));
    out.push({
      id: c.id,
      ref: c.ref,
      title: c.title,
      collection: c.collection,
      secondary: c.secondary,
      experienceType: c.experienceType,
      enjoyedMatches: c.enjoyedMatches,
      caregiverOk: c.caregiverOk,
      customerVisible: c.customerVisible,
      editions: eds,
    });
  }
  return { version: 1, cores: out };
}
