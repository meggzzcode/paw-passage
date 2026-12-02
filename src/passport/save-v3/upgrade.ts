// Reading any Save version as v3 in memory, and the additive v2 -> v3 migration. Original ids are never rewritten or deleted.
// Idempotent: migrating a migrated save changes nothing (deterministic ids, same inputs).
import { emptySave, migrate, type Save } from "../progress";
import { derivedMemories, isLive } from "./journal";
import { legacyMemoryId } from "./ids";
import { V2_KEYS, isObj, validateSaveV3 } from "./validate";
import type { JournalEntry, SaveV3 } from "./types";

export const emptySaveV3 = (): SaveV3 => ({ ...emptySave(), v: 3, journal: {} });

/** The v2 view of a v3 save: v3-only fields removed, `memories` as already mirrored. Used to reuse progress.merge. */
export function toV2(s: SaveV3): Save {
  const out: Record<string, unknown> = { v: 2 };
  for (const k of V2_KEYS) if (k in s) out[k] = (s as unknown as Record<string, unknown>)[k];
  return out as unknown as Save;
}

/**
 * A mirror memory (the v2 `memories` field) that is NEWER than everything the journal knows about that adventure was written by an
 * older app that only knows v2. It becomes the deterministic legacy entry `m-legacy-<adv>`. A stale mirror (older than a newer edit or
 * a tombstone) is ignored, so an older device can never resurrect a deleted memory. Then the mirror is rebuilt from the journal.
 */
export function normalizeMirror(s: SaveV3): SaveV3 {
  let journal = s.journal;
  const horizon: Record<string, number> = {};
  const seen = new Set<string>();
  for (const e of Object.values(journal))
    if (e.kind === "memory") {
      seen.add(e.adventure);
      horizon[e.adventure] = Math.max(horizon[e.adventure] ?? 0, e.edited, e.deleted);
    }
  for (const [adv, m] of Object.entries(s.memories)) {
    if (!m.text.trim()) continue;
    if (seen.has(adv) && !(m.at > (horizon[adv] ?? 0))) continue;
    const id = legacyMemoryId(adv);
    const cur = journal[id];
    if (cur && isLive(cur) && cur.text === m.text) continue;
    const entry: JournalEntry = cur
      ? { ...cur, text: m.text, edited: Math.max(m.at, cur.edited, cur.deleted + 1) }
      : {
          id,
          adventure: adv,
          kind: "memory",
          text: m.text,
          created: m.at,
          edited: m.at,
          deleted: 0,
        };
    journal = { ...journal, [id]: entry };
  }
  const memories = derivedMemories(journal);
  const same = JSON.stringify(memories) === JSON.stringify(s.memories);
  return journal === s.journal && same ? s : { ...s, journal, memories };
}

/** v2 -> v3: nothing is removed; the journal gets one deterministic legacy entry per existing memory. */
export function fromV2(s: Save): SaveV3 {
  return normalizeMirror({ ...s, v: 3, journal: {} } as SaveV3);
}

/**
 * Accepts v1, v2 or v3 and always returns v3, or null when the input is not a valid Save (never throws). The existing v1/v2
 * validation is reused unchanged. Unknown fields on a v3 input are rejected here; the tolerant reader (tolerant.ts) is the
 * path that carries them through instead.
 */
export function toV3(raw: unknown): SaveV3 | null {
  try {
    if (!isObj(raw)) return null;
    if (raw["v"] === 3)
      return validateSaveV3(raw) === null ? normalizeMirror(raw as unknown as SaveV3) : null;
    const v2 = migrate(raw);
    return v2 ? fromV2(v2) : null;
  } catch {
    return null;
  }
}
