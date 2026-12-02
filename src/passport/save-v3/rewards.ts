// Rewards (Prompt 09 section 24). Two parts:
//  1. FORWARD derivation, computed on read from the current Save and the current catalogue: the new ladder, Memory Maker, Adventure
//     Legend, collection completion. Nothing about it is stored, so it cannot be double awarded.
//  2. HISTORICAL snapshot, created once by the SERVER from state that already exists in the synced record, using the ORIGINAL
//     derivation (content/stamps.yml + progress.ts achievements at 565227a) over the frozen 117-id registry. Clients never submit it.
// Counting: a completion is an identity. Approved equivalent legacy/successor pairs share one identity; every other legacy completion
// is its own identity; repeats and editions add nothing. Completion is never presented as an obligation: `next` is informational.
import { members, type Save } from "../progress";
import { isLive } from "./journal";
import {
  ALIAS_MAP_VERSION,
  LEGACY_ALIASES,
  LEGACY_LIBRARY_TAG,
  LEGACY_REGISTRY,
  type LegacyAlias,
  type LegacyRegistry,
} from "./legacy-alias";
import type { EarnedSnapshot, SaveV3 } from "./types";

/** New ladder. 40 is new ("Seasoned Explorer" is not used by any stamp or milestone). 75 is retired: preserved for historical holders. */
export const LADDER = [
  { t: 1, title: "First Footprint" },
  { t: 5, title: "Pawing Along" },
  { t: 10, title: "Regular Explorer" },
  { t: 20, title: "Seasoned Traveller" },
  { t: 30, title: "Trailblazing Duo" },
  { t: 40, title: "Seasoned Explorer" },
  { t: 50, title: "Adventure Veteran" },
] as const;
export const LADDER_THRESHOLDS: readonly number[] = LADDER.map((l) => l.t);
export const HISTORICAL_MILESTONES = [{ t: 75, title: "Passport Master" }] as const;
const OLD_MILESTONES = [1, 5, 10, 20, 30, 50, 75] as const;
export const MIN_COLLECTION_SIZE = 3;
export const MEMORY_MAKER_COUNT = 3;
/** Stamps nobody can newly earn: holders keep them through the snapshot; everyone else never sees them. */
export const HISTORICAL_ONLY_STAMPS: readonly string[] = ["beach-explorer"];
/** Stamps that are never read off a card: they follow their own rule (count, memories, ladder plus collection). */
const RULE_STAMPS: readonly string[] = ["first-adventure", "memory-maker", "adventure-legend"];

export type CoreInfo = {
  id: string;
  stamps: string[]; // card-linked stamps (stampMap)
  collection: string;
  /** customer visible AND not excluded by decision. A22 (excluded), A26 (held) and unavailable cores are false. */
  counted: boolean;
};
export type RewardContext = {
  registry?: LegacyRegistry;
  aliases?: Readonly<Record<string, LegacyAlias>>;
  cores: CoreInfo[];
  /** Completion times after this are not historical (the release cutover). */
  cutoverAt: number;
};

/** Adapter for the generated library projection (cores.json rows). Only the fields used are read. */
export function coresFromProjection(
  rows: {
    id: string;
    stampMap?: string[];
    collection: string;
    customerVisible: boolean;
    excludedByDecision: boolean;
  }[],
): CoreInfo[] {
  return rows.map((r) => ({
    id: r.id,
    stamps: [...(r.stampMap ?? [])],
    collection: r.collection,
    counted: r.customerVisible && !r.excludedByDecision,
  }));
}

/** Current collections: slug -> counted core ids. This is the denominator; excluded and unavailable cores are never in it. */
export function collectionDenominators(cores: CoreInfo[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const c of cores) if (c.counted) (out[c.collection] ??= []).push(c.id);
  for (const k of Object.keys(out)) out[k]!.sort();
  return out;
}

/** The identity a completed id counts as, or null when it counts for nothing. */
export function identityOf(id: string, ctx: RewardContext): string | null {
  const reg = ctx.registry ?? LEGACY_REGISTRY;
  const aliases = ctx.aliases ?? LEGACY_ALIASES;
  const core = ctx.cores.find((c) => c.id === id);
  if (core) return core.counted ? core.id : null;
  const alias = aliases[id];
  if (alias && ctx.cores.some((c) => c.id === alias.core && c.counted)) return alias.core;
  return reg.entries[id] ? id : null;
}

export type EarnedView = {
  count: number;
  milestones: number[];
  stamps: string[];
  collectionsComplete: string[];
  historical: { stamps: string[]; milestones: number[]; collections: string[] };
  /** Informational only. The next ladder step; never an obligation. */
  next: number | null;
};

const identitiesDone = (save: Pick<Save, "done">, ctx: RewardContext): Set<string> => {
  const out = new Set<string>();
  for (const id of members(save.done)) {
    const i = identityOf(id, ctx);
    if (i) out.add(i);
  }
  return out;
};

/** Distinct done identities that have a live written memory (a repeat or an empty entry does not count). */
export function memoryIdentities(save: SaveV3, ctx: RewardContext, done: Set<string>): Set<string> {
  const out = new Set<string>();
  for (const e of Object.values(save.journal)) {
    if (e.kind !== "memory" || !isLive(e) || e.text.trim().length === 0) continue;
    const i = identityOf(e.adventure, ctx);
    if (i && done.has(i)) out.add(i);
  }
  return out;
}

export function computeEarned(save: SaveV3, ctx: RewardContext): EarnedView {
  const reg = ctx.registry ?? LEGACY_REGISTRY;
  const done = identitiesDone(save, ctx);
  const count = done.size;
  const stamps = new Set<string>();
  if (count >= 1) stamps.add("first-adventure");
  const cardStamp = (s: string) => !RULE_STAMPS.includes(s) && !HISTORICAL_ONLY_STAMPS.includes(s);
  for (const c of ctx.cores)
    if (done.has(c.id)) for (const s of c.stamps) if (cardStamp(s)) stamps.add(s);
  for (const id of done) {
    const row = reg.entries[id]; // a legacy identity that is not aliased keeps its own card stamps
    if (row) for (const s of row.stamps) if (cardStamp(s)) stamps.add(s);
  }
  if (memoryIdentities(save, ctx, done).size >= MEMORY_MAKER_COUNT) stamps.add("memory-maker");
  const denom = collectionDenominators(ctx.cores);
  const collectionsComplete = Object.entries(denom)
    .filter(([, ids]) => ids.length >= MIN_COLLECTION_SIZE && ids.every((id) => done.has(id)))
    .map(([slug]) => slug)
    .sort();
  const ladderComplete = LADDER_THRESHOLDS.every((t) => count >= t);
  if (ladderComplete && collectionsComplete.length > 0) stamps.add("adventure-legend");

  const snap = save.earned;
  const histStamps = snap ? Object.keys(snap.stamps) : [];
  const histMilestones = snap ? Object.keys(snap.milestones).map(Number) : [];
  const histCollections = snap ? Object.keys(snap.collections) : [];
  for (const s of histStamps) stamps.add(s);
  const milestones = [
    ...new Set([...LADDER_THRESHOLDS.filter((t) => count >= t), ...histMilestones]),
  ].sort((a, b) => a - b);
  return {
    count,
    milestones,
    stamps: [...stamps].sort(),
    collectionsComplete,
    historical: {
      stamps: histStamps.sort(),
      milestones: histMilestones.sort((a, b) => a - b),
      collections: histCollections.sort(),
    },
    next: LADDER_THRESHOLDS.find((t) => count < t) ?? null,
  };
}

/** Stamp slugs to show on the stamp wall: historical-only stamps appear only for holders. */
export const visibleStamps = (all: string[], earned: EarnedView): string[] =>
  all.filter((s) => !HISTORICAL_ONLY_STAMPS.includes(s) || earned.stamps.includes(s));

// ---------------------------------------------------------------- historical snapshot

/**
 * The ORIGINAL derivation, replayed over the frozen registry: card-listed stamps (memory-maker is listed on 36 legacy cards, so those
 * earned it directly, kept as it was), count milestones 1,5,10,20,30,50,75, Collection Complete over the 25 original collections
 * (3 or more cards, every one completed), Memory Maker from notes on 3 completed cards, Adventure Legend from all seven milestones
 * plus one completed collection. Only completions dated at or before the cutover count. Pure.
 */
export function buildEarnedSnapshot(
  save: SaveV3,
  cutoverAt: number,
  now: number,
  registry: LegacyRegistry = LEGACY_REGISTRY,
): EarnedSnapshot {
  const doneAt: Record<string, number> = {};
  for (const id of members(save.done)) {
    const t = save.done.added[id]!;
    if (registry.entries[id] && t <= cutoverAt) doneAt[id] = t;
  }
  const ids = Object.keys(doneAt).sort((a, b) => doneAt[a]! - doneAt[b]! || (a < b ? -1 : 1));
  const stamps: Record<string, number> = {};
  const bump = (m: Record<string, number>, k: string, t: number) => {
    m[k] = Math.min(m[k] ?? t, t);
  };
  for (const id of ids) for (const s of registry.entries[id]!.stamps) bump(stamps, s, doneAt[id]!);
  const milestones: Record<string, number> = {};
  OLD_MILESTONES.forEach((t) => {
    if (ids.length >= t) milestones[String(t)] = doneAt[ids[t - 1]!]!;
  });
  const bySlug: Record<string, string[]> = {};
  for (const [id, row] of Object.entries(registry.entries))
    for (const c of row.collections) (bySlug[c] ??= []).push(id);
  const collections: Record<string, number> = {};
  for (const [slug, all] of Object.entries(bySlug))
    if (all.length >= MIN_COLLECTION_SIZE && all.every((id) => doneAt[id] !== undefined))
      collections[slug] = Math.max(...all.map((id) => doneAt[id]!));
  const noted = Object.values(save.journal).filter(
    (e) =>
      e.kind === "memory" &&
      isLive(e) &&
      e.text.trim().length > 0 &&
      doneAt[e.adventure] !== undefined,
  );
  const notedIds = [...new Set(noted.map((e) => e.adventure))];
  if (notedIds.length >= MEMORY_MAKER_COUNT)
    bump(
      stamps,
      "memory-maker",
      Math.max(...notedIds.slice(0, MEMORY_MAKER_COUNT).map((i) => doneAt[i]!)),
    );
  if (OLD_MILESTONES.every((t) => ids.length >= t) && Object.keys(collections).length > 0)
    bump(
      stamps,
      "adventure-legend",
      Math.max(...Object.values(milestones), ...Object.values(collections)),
    );
  return {
    v: 1,
    stamps,
    milestones,
    collections,
    computedAt: now,
    legacyLibrary: LEGACY_LIBRARY_TAG,
  };
}

export { ALIAS_MAP_VERSION };
