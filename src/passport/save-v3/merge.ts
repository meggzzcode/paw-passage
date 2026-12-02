// Save v3 merge: commutative, associative and idempotent (property-tested). It reuses progress.merge for every v2 field and adds the
// journal, the profile container and the earned snapshot. Nothing here is time-dependent: caps and tombstone compaction run separately.
import { merge } from "../progress";
import { derivedMemories, isLive, stableJson } from "./journal";
import { normalizeMirror, toV2 } from "./upgrade";
import type { EarnedSnapshot, JournalEntry, SaveV3 } from "./types";

const cmp = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);

function mergeEntry(a: JournalEntry, b: JournalEntry): JournalEntry {
  // Identity fields come from the entry created first (ties: stable compare) so two devices can never re-home an id.
  const first =
    a.created !== b.created
      ? a.created < b.created
        ? a
        : b
      : stableJson(a) <= stableJson(b)
        ? a
        : b;
  const latest =
    a.edited !== b.edited ? (a.edited > b.edited ? a : b) : stableJson(a) >= stableJson(b) ? a : b;
  const k = [a.keepsake, b.keepsake]
    .filter((x): x is NonNullable<JournalEntry["keepsake"]> => !!x)
    .sort((x, y) => y.at - x.at || cmp(stableJson(x), stableJson(y)))[0];
  return {
    id: first.id,
    adventure: first.adventure,
    kind: first.kind,
    ...(first.edition ? { edition: first.edition } : {}),
    text: latest.text,
    created: Math.min(a.created, b.created),
    edited: latest.edited,
    deleted: Math.max(a.deleted, b.deleted),
    ...(k ? { keepsake: k } : {}),
  };
}

export function mergeJournal(a: SaveV3["journal"], b: SaveV3["journal"]): SaveV3["journal"] {
  const out: SaveV3["journal"] = { ...a };
  for (const [id, e] of Object.entries(b)) {
    const cur = out[id];
    out[id] = cur ? mergeEntry(cur, e) : e;
  }
  return Object.fromEntries(Object.entries(out).sort(([x], [y]) => cmp(x, y)));
}

/** Key union with the earliest time per key: a reward is never removed and keeps its first earned time. */
export function mergeEarned(a?: EarnedSnapshot, b?: EarnedSnapshot): EarnedSnapshot | undefined {
  if (!a || !b) return a ?? b;
  const m = (x: Record<string, number>, y: Record<string, number>) => {
    const o: Record<string, number> = { ...x };
    for (const [k, v] of Object.entries(y)) o[k] = Math.min(o[k] ?? v, v);
    return Object.fromEntries(Object.entries(o).sort(([p], [q]) => cmp(p, q)));
  };
  return {
    v: 1,
    stamps: m(a.stamps, b.stamps),
    milestones: m(a.milestones, b.milestones),
    collections: m(a.collections, b.collections),
    computedAt: Math.min(a.computedAt, b.computedAt),
    legacyLibrary: a.legacyLibrary <= b.legacyLibrary ? a.legacyLibrary : b.legacyLibrary,
  };
}

export function mergeV3(a0: SaveV3, b0: SaveV3): SaveV3 {
  const a = normalizeMirror(a0);
  const b = normalizeMirror(b0);
  const core = merge(toV2(a), toV2(b));
  const journal = mergeJournal(a.journal, b.journal);
  const earned = mergeEarned(a.earned, b.earned);
  const legacy =
    a.legacy && b.legacy
      ? {
          appliedMap: Math.max(a.legacy.appliedMap, b.legacy.appliedMap),
          migratedAt: Math.min(a.legacy.migratedAt, b.legacy.migratedAt),
        }
      : (a.legacy ?? b.legacy);
  const pa = a.profileV2;
  const pb = b.profileV2;
  const profileV2 =
    pa && pb
      ? pa.at !== pb.at
        ? pa.at > pb.at
          ? pa
          : pb
        : stableJson(pa) >= stableJson(pb)
          ? pa
          : pb
      : (pa ?? pb);
  return {
    ...core,
    v: 3,
    memories: derivedMemories(journal),
    journal,
    ...(earned ? { earned } : {}),
    ...(legacy ? { legacy } : {}),
    ...(profileV2 ? { profileV2 } : {}),
  } as SaveV3;
}

/** Counts live written memories per adventure (several devices may each have written one; none is lost). */
export const liveMemoryCount = (s: Pick<SaveV3, "journal">): number =>
  Object.values(s.journal).filter((e) => e.kind === "memory" && isLive(e) && e.text.length > 0)
    .length;
