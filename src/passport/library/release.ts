// Release availability: collection counts against the target allocation, the fixed twelve-candidate preview pool with the A20
// substitution, and the "50+" claim rule. Pure functions over normalized records.
import type { CoreRecord, EditionRecord } from "./types.ts";
import {
  CLAIM_THRESHOLD,
  COLLECTION_IDS,
  PREVIEW_POOL_REFS,
  PREVIEW_SUBSTITUTE,
  TARGET_ALLOCATION,
  TARGET_TOTAL,
} from "./vocab.ts";
import type { CollectionId } from "./vocab.ts";

export interface CollectionSummary {
  id: CollectionId;
  target: number;
  cores: {
    total: number;
    available: number;
    pending: number;
    held: number;
    customerVisible: number;
    excludedByDecision: number;
  };
  editions: { total: number; available: number; pending: number; held: number; rejected: number };
  /** customerVisible minus target (negative = short of the intended allocation). */
  delta: number;
}
export function collectionSummaries(
  cores: CoreRecord[],
  editions: EditionRecord[],
): CollectionSummary[] {
  return COLLECTION_IDS.map((id) => {
    const cs = cores.filter((c) => c.collection === id);
    const ids = new Set(cs.map((c) => c.id));
    const es = editions.filter((e) => ids.has(e.core));
    return {
      id,
      target: TARGET_ALLOCATION[id],
      cores: {
        total: cs.length,
        available: cs.filter((c) => c.availability === "available").length,
        pending: cs.filter((c) => c.availability === "pending_verification").length,
        held: cs.filter((c) => c.availability === "held").length,
        customerVisible: cs.filter((c) => c.customerVisible).length,
        excludedByDecision: cs.filter((c) => c.excludedByDecision).length,
      },
      editions: {
        total: es.length,
        available: es.filter((e) => e.availability === "available").length,
        pending: es.filter((e) => e.availability === "pending_verification").length,
        held: es.filter((e) => e.availability === "held").length,
        rejected: es.filter((e) => e.rejected).length,
      },
      delta: cs.filter((c) => c.customerVisible).length - TARGET_ALLOCATION[id],
    };
  });
}

export interface Claims {
  availableCores: number;
  target: number;
  meetsTarget: boolean;
  /** "50+ adventures" may be printed only when this is true. */
  claim50Plus: boolean;
  /** Margin over the 50-adventure milestone (arch 8): warn below 2, fail below 0. */
  milestoneMargin: number;
}
export function claims(cores: CoreRecord[]): Claims {
  const n = cores.filter((c) => c.customerVisible).length;
  return {
    availableCores: n,
    target: TARGET_TOTAL,
    meetsTarget: n >= TARGET_TOTAL,
    claim50Plus: n >= CLAIM_THRESHOLD,
    milestoneMargin: n - 50,
  };
}

export interface PoolEntry {
  ref: string;
  id: string;
  substituteFor: string | null;
}
/** The twelve-candidate pool. An excluded or unavailable candidate is replaced ONLY by its fixed substitute (A22 by A20); if the
 *  substitute is also not customer-visible the slot is dropped and reported, never filled by another choice. */
export function previewPool(
  cores: CoreRecord[],
  refs: readonly string[] = PREVIEW_POOL_REFS,
  substitutes: Readonly<Record<string, string>> = PREVIEW_SUBSTITUTE,
): { entries: PoolEntry[]; errors: string[] } {
  const byRef = new Map(cores.map((c) => [c.ref, c]));
  const entries: PoolEntry[] = [];
  const errors: string[] = [];
  for (const ref of refs) {
    const c = byRef.get(ref);
    if (c?.customerVisible) {
      entries.push({ ref, id: c.id, substituteFor: null });
      continue;
    }
    const sub = substitutes[ref];
    const s = sub ? byRef.get(sub) : undefined;
    if (sub && s?.customerVisible) entries.push({ ref: sub, id: s.id, substituteFor: ref });
    else
      errors.push(
        `preview pool slot ${ref} cannot be filled (no visible candidate or fixed substitute)`,
      );
  }
  if (new Set(entries.map((e) => e.ref)).size !== entries.length)
    errors.push("preview pool has duplicate candidates");
  return { entries, errors };
}
