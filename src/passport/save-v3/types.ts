// Save v3: an ADDITIVE extension of Save v2 (src/passport/progress.ts). Every v2 field keeps its name, shape and meaning; v3 only adds
// fields, so a reader that ignores unknown fields (the N-1 tolerant reader, tolerant.ts) loses nothing.
import type { Save } from "../progress";

export type MemoryId = string; // "m-" + 16 base32 chars (client generated) or "m-legacy-<adv>" / "m-legacy-<adv>-r<n>" (derived, deterministic)
export type JournalKind = "memory" | "repeat";

export interface JournalEntry {
  id: MemoryId;
  /** Canonical identity the memory belongs to: a legacy "adv-xxxxxx" id or a library "lib-..." core id. Never rewritten by migration. */
  adventure: string;
  edition?: string;
  kind: JournalKind;
  /** At most 280 characters. A repeat may carry no text. */
  text: string;
  created: number;
  edited: number;
  /** 0 = live. A tombstone time otherwise; the entry is hidden while deleted >= edited (a later edit resurrects it). */
  deleted: number;
  /** Marker only: "a keepsake was made". Never an image, a file name or a data URL. */
  keepsake?: { family: string; theme: string; at: number };
}

/** Historical earned rewards, created ONCE by the server from legitimately existing synced state. Clients can read it, never write it. */
export interface EarnedSnapshot {
  v: 1;
  stamps: Record<string, number>;
  milestones: Record<string, number>; // "1".."75"
  collections: Record<string, number>; // legacy or successor collection slugs
  computedAt: number;
  legacyLibrary: string; // frozen registry tag, "117@565227a"
}

/** Opaque profile v2 container (W2 owns the schema in src/passport/v2). Save v3 only stores it, whole-object last-writer-wins. */
export interface ProfileContainer {
  schema: number;
  at: number;
  data: Record<string, unknown>;
}

export interface LegacyMarker {
  appliedMap: number;
  migratedAt: number;
}

export type SaveV3 = Omit<Save, "v"> & {
  v: 3;
  journal: Record<MemoryId, JournalEntry>;
  earned?: EarnedSnapshot;
  legacy?: LegacyMarker;
  profileV2?: ProfileContainer;
};

/** Unknown top-level fields a reader does not understand but must carry through (tolerant.ts). */
export type Extras = Record<string, unknown>;
