// How the server reads, merges and writes a customer's Save. Two modes (release sequence in docs/PHASE6-SAVE.md):
//   "tolerant" (DEFAULT, the N-1 release): v1/v2 behave exactly as before; a v3 record or a v3 request is accepted and every field this
//       release does not understand is carried through untouched. The server never creates v3 data in this mode.
//   "v3": full v3 merge (journal, tombstones, profile container) and the SERVER-DERIVED historical earned snapshot. Never enabled by
//       default; needs a RewardContext (catalogue projection) from the release wiring.
// Both return the ordinary `Save` type: v3 fields are additive and travel on the same object.
import { emptySave, validateSave, type Save } from "../../passport/progress";
import { compactJournal } from "../../passport/save-v3/journal";
import { mergeV3 } from "../../passport/save-v3/merge";
import { ALIAS_MAP_VERSION } from "../../passport/save-v3/legacy-alias";
import { buildEarnedSnapshot, type RewardContext } from "../../passport/save-v3/rewards";
import {
  mergeTolerant,
  readTolerant,
  splitTrusted,
  writeTolerant,
} from "../../passport/save-v3/tolerant";
import { emptySaveV3, toV3 } from "../../passport/save-v3/upgrade";
import { isObj, validateSaveV3 } from "../../passport/save-v3/validate";
import type { SaveV3 } from "../../passport/save-v3/types";

export type SaveMode = "tolerant" | "v3";
export class SaveRejectedError extends Error {
  constructor(readonly reason: string) {
    super(`save rejected: ${reason}`);
  }
}
export interface SaveCodec {
  readonly mode: SaveMode;
  /** A stored value as a Save. Never null: an unreadable record reads as empty, as before. */
  readStored(raw: unknown): Save;
  readIncoming(raw: unknown): Save | null;
  invalidReason(raw: unknown): string;
  /** Pure. The caller owns `rev`. Throws SaveRejectedError when the merged record would break a size limit. */
  merge(stored: Save, incoming: Save, now: number): Save;
}

const reasonOf = (raw: unknown): string => {
  if (!isObj(raw)) return "bad save";
  if (raw["v"] === 3) return validateSaveV3(raw) ?? "bad save";
  if (raw["v"] === 2) return validateSave(raw) ?? "bad save";
  return "bad save";
};

export function tolerantCodec(): SaveCodec {
  return {
    mode: "tolerant",
    readStored(raw) {
      const t = readTolerant(raw);
      return t ? writeTolerant(t) : emptySave();
    },
    readIncoming(raw) {
      const t = readTolerant(raw);
      return t ? writeTolerant(t) : null;
    },
    invalidReason: reasonOf,
    merge(stored, incoming) {
      return writeTolerant(mergeTolerant(splitTrusted(stored), splitTrusted(incoming)));
    },
  };
}

export function v3Codec(
  ctx: RewardContext,
  opts: { snapshotWindowEndsAt?: number } = {},
): SaveCodec {
  const strip = (s: SaveV3): SaveV3 => {
    const { earned: _e, legacy: _l, ...rest } = s; // a client can never set these
    void _e;
    void _l;
    return rest as SaveV3;
  };
  return {
    mode: "v3",
    readStored(raw) {
      return (toV3(raw) ?? emptySaveV3()) as unknown as Save;
    },
    readIncoming(raw) {
      return toV3(raw) as unknown as Save | null;
    },
    invalidReason: reasonOf,
    merge(stored, incoming, now) {
      const a = (toV3(stored) ?? emptySaveV3()) as SaveV3;
      const b = toV3(incoming);
      if (!b) return stored;
      let merged = mergeV3(a, strip(b));
      if (!a.earned && now <= (opts.snapshotWindowEndsAt ?? Infinity)) {
        // First v3 write for this record: the snapshot comes from state that already exists in the synced record
        // (what the server stored plus this request's older-format claims), never from a submitted `earned`.
        merged = {
          ...merged,
          earned: buildEarnedSnapshot(merged, ctx.cutoverAt, now),
          legacy: { appliedMap: ALIAS_MAP_VERSION, migratedAt: now },
        };
      } else if (a.earned) {
        merged = { ...merged, earned: a.earned, ...(a.legacy ? { legacy: a.legacy } : {}) };
      }
      merged = compactJournal(merged, now);
      const err = validateSaveV3(merged);
      if (err) throw new SaveRejectedError(err);
      return merged as unknown as Save;
    },
  };
}

export const defaultSaveCodec = tolerantCodec();
