// Memory journal: one entry per memory or repeat event, each with a stable id. All operations are pure and idempotent.
// Rules: a retried request carries the same id, so it collapses; edits are last-writer-wins by `edited`; delete is a tombstone that a
// later edit resurrects; a repeat is its own entry and never touches the unique `done` set.
import { MAX_ENTRY_TEXT, TOMBSTONE_TTL_MS } from "./limits";
import type { JournalEntry, SaveV3 } from "./types";

export const isLive = (e: JournalEntry): boolean => e.deleted === 0 || e.edited > e.deleted;
export const liveEntries = (j: SaveV3["journal"]): JournalEntry[] =>
  Object.values(j)
    .filter(isLive)
    .sort((a, b) => a.created - b.created || (a.id < b.id ? -1 : 1));
const cleanText = (t: string): string => t.trim().slice(0, MAX_ENTRY_TEXT);

const stable = (v: unknown): string => {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object")
    return `{${Object.keys(v)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  return JSON.stringify(v) ?? "null";
};
export const stableJson = stable;

export type NewEntry = {
  id: string;
  adventure: string;
  kind: "memory" | "repeat";
  text?: string;
  edition?: string;
  now: number;
};

/** Adds an entry. Idempotent: an existing id (a retry, a double tap) changes nothing and returns the same object. */
export function addEntry(s: SaveV3, n: NewEntry): SaveV3 {
  if (s.journal[n.id]) return s;
  const e: JournalEntry = {
    id: n.id,
    adventure: n.adventure,
    kind: n.kind,
    text: cleanText(n.text ?? ""),
    created: n.now,
    edited: n.now,
    deleted: 0,
    ...(n.edition ? { edition: n.edition } : {}),
  };
  return { ...s, journal: { ...s.journal, [n.id]: e } };
}

export function editEntry(s: SaveV3, id: string, text: string, now: number): SaveV3 {
  const cur = s.journal[id];
  if (!cur) return s;
  const t = cleanText(text);
  if (t === cur.text && isLive(cur)) return s;
  const edited = Math.max(now, cur.edited + 1, cur.deleted + 1);
  return { ...s, journal: { ...s.journal, [id]: { ...cur, text: t, edited } } };
}

export function deleteEntry(s: SaveV3, id: string, now: number): SaveV3 {
  const cur = s.journal[id];
  if (!cur || !isLive(cur)) return s;
  return {
    ...s,
    journal: { ...s.journal, [id]: { ...cur, deleted: Math.max(now, cur.edited + 1) } },
  };
}

export function markKeepsake(
  s: SaveV3,
  id: string,
  k: { family: string; theme: string },
  now: number,
): SaveV3 {
  const cur = s.journal[id];
  if (!cur) return s;
  return { ...s, journal: { ...s.journal, [id]: { ...cur, keepsake: { ...k, at: now } } } };
}

/** Per adventure, the newest live written memory (the value mirrored into the v2 `memories` field for older readers). */
export function derivedMemories(
  j: SaveV3["journal"],
): Record<string, { text: string; at: number }> {
  const out: Record<string, { text: string; at: number; id: string }> = {};
  for (const e of liveEntries(j)) {
    if (e.kind !== "memory" || e.text.length === 0) continue;
    const cur = out[e.adventure];
    if (!cur || e.edited > cur.at || (e.edited === cur.at && e.id > cur.id))
      out[e.adventure] = { text: e.text, at: e.edited, id: e.id };
  }
  return Object.fromEntries(
    Object.entries(out)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([k, v]) => [k, { text: v.text, at: v.at }]),
  );
}

/** Live repeat events recorded for an adventure identity (v3 entries only). The legacy v2 `repeats` count is added by the caller. */
export function liveRepeats(j: SaveV3["journal"], adventure: string): number {
  return liveEntries(j).filter((e) => e.kind === "repeat" && e.adventure === adventure).length;
}
/** Total repeats for an adventure: v3 repeat entries plus the frozen v2 count (max-merged, only an older app still raises it). */
export const repeatCount = (s: Pick<SaveV3, "journal" | "repeats">, adventure: string): number =>
  liveRepeats(s.journal, adventure) + (s.repeats[adventure] ?? 0);

/** Drops tombstones older than the TTL. Run by the server before it stores, not inside merge (merge stays time-independent). */
export function compactJournal(s: SaveV3, now: number): SaveV3 {
  let changed = false;
  const j: SaveV3["journal"] = {};
  for (const [id, e] of Object.entries(s.journal)) {
    if (!isLive(e) && now - e.deleted > TOMBSTONE_TTL_MS) {
      changed = true;
      continue;
    }
    j[id] = e;
  }
  return changed ? { ...s, journal: j } : s;
}
