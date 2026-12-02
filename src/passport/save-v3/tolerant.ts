// The N-1 TOLERANT READER. It is what the previous app version (and the server before v3 writes are enabled) runs so that a v3 record
// is read, merged and written back WITHOUT discarding any field it does not understand. It reuses progress.ts unchanged; ids in
// the v2 fields may be "lib-" ids (validateCore handles that).
//   read:  v1 and v2 exactly as today; v >= 3: the v2 fields are validated, every other top-level field is kept verbatim as `extras`.
//   merge: v2 fields through progress.merge; extras through mergeOpaque (key union, newest timestamped record wins, else stored wins).
//   write: v2 fields plus extras; the version marker never goes down.
import { merge, migrate, type Save } from "../progress";
import { MAX_RECORD_CHARS_V3 } from "./limits";
import { V2_KEYS, isObj, validateCore, validateSaveV3 } from "./validate";
import type { Extras } from "./types";

export type Tolerant = { save: Save; extras: Extras; version: number };

export function readTolerant(raw: unknown): Tolerant | null {
  try {
    if (!isObj(raw)) return null;
    const v = raw["v"];
    if (v === 1 || v === 2) {
      const save = migrate(raw);
      return save ? { save, extras: {}, version: 2 } : null;
    }
    if (typeof v !== "number" || !Number.isInteger(v) || v < 3 || v > 99) return null;
    const core: Record<string, unknown> = {};
    const extras: Extras = {};
    for (const [k, val] of Object.entries(raw)) {
      if (k === "v") continue;
      if ((V2_KEYS as readonly string[]).includes(k)) core[k] = val;
      else extras[k] = val;
    }
    if (validateCore(core) !== null) return null;
    if (v === 3 && validateSaveV3(raw) !== null) return null; // a v3 record this release knows is validated in full; later versions pass through
    if (JSON.stringify(raw).length > MAX_RECORD_CHARS_V3) return null;
    return { save: { ...core, v: 2 } as unknown as Save, extras, version: v };
  } catch {
    return null;
  }
}

/** Splits an already-validated wire object (as returned by readTolerant + writeTolerant) without validating it again. */
export function splitTrusted(wire: Save): Tolerant {
  const raw = wire as unknown as Record<string, unknown>;
  const core: Record<string, unknown> = { v: 2 };
  const extras: Extras = {};
  for (const [k, val] of Object.entries(raw)) {
    if (k === "v") continue;
    if ((V2_KEYS as readonly string[]).includes(k)) core[k] = val;
    else extras[k] = val;
  }
  const v = typeof raw["v"] === "number" ? (raw["v"] as number) : 2;
  return { save: core as unknown as Save, extras, version: v };
}

export function writeTolerant(t: Tolerant): Save {
  if (t.version < 3 && Object.keys(t.extras).length === 0) return t.save;
  return { ...t.save, ...t.extras, v: Math.max(3, t.version) } as unknown as Save;
}

const TIME_FIELDS = ["edited", "at", "deleted", "created"] as const;
const stamp = (o: Record<string, unknown>): number | null => {
  const ts = TIME_FIELDS.map((k) => o[k]).filter((x): x is number => typeof x === "number");
  return ts.length ? Math.max(...ts) : null;
};
const sj = (v: unknown): string => JSON.stringify(v, Object.keys(v as object).sort());

/** Generic, lossless-where-possible merge of fields this reader does not understand. Never drops a key present on either side. */
export function mergeOpaque(a: unknown, b: unknown): unknown {
  if (a === undefined) return b;
  if (b === undefined) return a;
  if (isObj(a) && isObj(b)) {
    const sa = stamp(a);
    const sb = stamp(b);
    if (sa !== null && sb !== null) return sa !== sb ? (sa > sb ? a : b) : sj(a) >= sj(b) ? a : b;
    const out: Record<string, unknown> = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)]).values())
      out[k] = mergeOpaque(a[k], b[k]);
    return out;
  }
  return a; // scalars, arrays or mismatched shapes: the stored value is kept
}

export function mergeTolerant(stored: Tolerant, incoming: Tolerant): Tolerant {
  const save = merge(stored.save, incoming.save);
  const extras = mergeOpaque(stored.extras, incoming.extras) as Extras;
  return { save, extras, version: Math.max(stored.version, incoming.version) };
}
