// Approved legacy -> successor completion equivalences. DERIVED from legacy-equivalence.json: only entries that are both Equivalent and
// approved appear here. The 52 incorporated and 53 legacy-only ids are never present (a test enforces it).
// The Phase 6 comparison (docs/PHASE6-LEGACY.md) is a worker recommendation; owner sign-off precedes release.
import equivalence from "./legacy-equivalence.json";
import registry from "./legacy-registry.json";

export type LegacyAlias = { legacyId: string; core: string; edition?: string };
export type LegacyVerdict =
  "equivalent" | "equivalent_edition_level" | "not_equivalent" | "insufficient_evidence";
export type LegacyRestriction = "open" | "fabric_review" | "component_held";
export type RegistryEntry = {
  lane: "free" | "premium";
  status: string;
  stamps: string[];
  collections: string[];
  relationship: "equivalent" | "equivalent_edition_level" | "incorporated" | "legacy_only";
  successorId: string | null;
  restrictionFlags: string[];
  restriction: LegacyRestriction;
};
export type LegacyRegistry = {
  v: 1;
  frozenAt: string;
  count: number;
  entries: Record<string, RegistryEntry>;
};

export const LEGACY_REGISTRY = registry as unknown as LegacyRegistry;
export const LEGACY_LIBRARY_TAG = `${LEGACY_REGISTRY.count}@${LEGACY_REGISTRY.frozenAt}`;
/** Bump when the approved set changes. Stored as legacy.appliedMap. */
export const ALIAS_MAP_VERSION = 1;

type Pair = {
  legacyId: string;
  successorCore: string;
  edition?: string;
  verdict: LegacyVerdict;
  approved: boolean;
};
export const LEGACY_PAIRS = (equivalence as unknown as { pairs: Pair[] }).pairs;

export const LEGACY_ALIASES: Readonly<Record<string, LegacyAlias>> = Object.fromEntries(
  LEGACY_PAIRS.filter(
    (p) => p.approved && (p.verdict === "equivalent" || p.verdict === "equivalent_edition_level"),
  ).map((p) => [
    p.legacyId,
    { legacyId: p.legacyId, core: p.successorCore, ...(p.edition ? { edition: p.edition } : {}) },
  ]),
);
