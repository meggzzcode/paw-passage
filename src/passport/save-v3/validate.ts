// Strict validation of a v3 Save. The v2 field checks are REUSED from progress.ts (validateSave) rather than copied: library ids
// ("lib-...") are not legal in the v2 id pattern, so they are swapped for synthetic "adv-" ids before the v2 check runs.
// This module changes no behaviour of progress.ts.
import { validateSave } from "../progress";
import { ProfileSchema } from "../v2/profile";
import { upgradeLegacyProfile } from "../v2/profile-legacy";
import {
  CANON_RE,
  MAX_ENTRY_TEXT,
  MAX_JOURNAL_LIVE,
  MAX_JOURNAL_RECORDS,
  MAX_PROFILE_CONTAINER_CHARS,
  MAX_RECORD_CHARS_V3,
  MEMORY_ID_RE,
} from "./limits";
import { isLive } from "./journal";

export const V2_KEYS = [
  "rev",
  "profile",
  "owner",
  "done",
  "favorites",
  "saved",
  "memories",
  "repeats",
  "feedback",
  "collections",
  "starter",
] as const;
export const V3_KEYS = ["journal", "earned", "legacy", "profileV2"] as const;

/** The container schema number for ProfileV2 (the only one this release knows). */
export const PROFILE_CONTAINER_SCHEMA = 1;

export const isObj = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === "object" && !Array.isArray(x);
const goodTime = (t: unknown): t is number =>
  typeof t === "number" && Number.isFinite(t) && t >= 0 && t <= 1e14;
const ADV = /^adv-[a-z0-9]{6}$/;

/** Maps non-"adv-" canonical ids to unused synthetic "adv-" ids across every id-bearing v2 field; null when an id is invalid. */
function remapIds(core: Record<string, unknown>): Record<string, unknown> | null {
  const used = new Set<string>();
  const map = new Map<string, string>();
  let bad = false;
  const collect = (id: unknown) => {
    if (typeof id !== "string" || !CANON_RE.test(id)) return void (bad = true);
    if (ADV.test(id)) used.add(id);
  };
  const keysOf = (o: unknown): string[] => (isObj(o) ? Object.keys(o) : []);
  const setKeys = (s: unknown) => {
    if (isObj(s)) for (const k of ["added", "removed"]) keysOf(s[k]).forEach(collect);
  };
  for (const k of ["done", "favorites", "saved"]) setKeys(core[k]);
  for (const k of ["memories", "repeats", "feedback"]) keysOf(core[k]).forEach(collect);
  if (isObj(core["starter"])) collect(core["starter"]["id"]);
  const cols = core["collections"];
  if (isObj(cols))
    for (const c of Object.values(cols)) {
      if (!isObj(c)) continue;
      setKeys(c["items"]);
      const o = c["order"];
      if (isObj(o) && Array.isArray(o["v"])) o["v"].forEach(collect);
    }
  if (bad) return null;
  let n = 0;
  const fresh = (): string => {
    for (;;) {
      const id = `adv-zz${(n++).toString(36).padStart(4, "0")}`;
      if (!used.has(id)) return id;
    }
  };
  const m = (id: string): string => {
    if (ADV.test(id)) return id;
    let r = map.get(id);
    if (!r) map.set(id, (r = fresh()));
    return r;
  };
  const rk = (o: unknown): unknown =>
    isObj(o) ? Object.fromEntries(Object.entries(o).map(([k, v]) => [m(k), v])) : o;
  const rs = (s: unknown): unknown =>
    isObj(s) ? { ...s, added: rk(s["added"]), removed: rk(s["removed"]) } : s;
  const out: Record<string, unknown> = { ...core };
  for (const k of ["done", "favorites", "saved"]) if (k in out) out[k] = rs(out[k]);
  for (const k of ["memories", "repeats", "feedback"]) if (k in out) out[k] = rk(out[k]);
  if (isObj(out["starter"]))
    out["starter"] = { ...out["starter"], id: m(String(out["starter"]["id"])) };
  if (isObj(cols))
    out["collections"] = Object.fromEntries(
      Object.entries(cols).map(([id, c]) => {
        if (!isObj(c)) return [id, c];
        const o = c["order"];
        return [
          id,
          {
            ...c,
            items: rs(c["items"]),
            order:
              isObj(o) && Array.isArray(o["v"])
                ? { ...o, v: (o["v"] as unknown[]).map((x) => m(String(x))) }
                : o,
          },
        ];
      }),
    );
  return out;
}

/** Validates the v2 part of a save (any id style). Memories are checked here because the v2 size cap would count their mirror. */
export function validateCore(core: Record<string, unknown>): string | null {
  const mem = core["memories"];
  if (!isObj(mem)) return "bad memories";
  for (const [id, m] of Object.entries(mem)) {
    if (!CANON_RE.test(id)) return "bad id";
    if (!isObj(m) || typeof m["text"] !== "string" || !goodTime(m["at"])) return "bad memory";
    if (m["text"].length > MAX_ENTRY_TEXT) return "memory too long";
  }
  const remapped = remapIds({ ...core, memories: {} });
  if (!remapped) return "bad id";
  return validateSave({ ...remapped, v: 2 });
}

function validateJournal(j: unknown): string | null {
  if (!isObj(j)) return "bad journal";
  const entries = Object.entries(j);
  if (entries.length > MAX_JOURNAL_RECORDS) return "journal too large";
  let live = 0;
  const allowed = [
    "id",
    "adventure",
    "edition",
    "kind",
    "text",
    "created",
    "edited",
    "deleted",
    "keepsake",
  ];
  for (const [key, e] of entries) {
    if (!isObj(e) || Object.keys(e).some((k) => !allowed.includes(k))) return "bad journal entry";
    if (e["id"] !== key || !MEMORY_ID_RE.test(key)) return "bad memory id";
    if (typeof e["adventure"] !== "string" || !CANON_RE.test(e["adventure"])) return "bad id";
    const lm = /^m-legacy-(.+?)(?:-r\d+)?$/.exec(key);
    if (lm && lm[1] !== e["adventure"]) return "bad memory id";
    if (
      "edition" in e &&
      (typeof e["edition"] !== "string" || !/^lib-[a-z0-9-]{3,90}$/.test(e["edition"]))
    )
      return "bad edition";
    if (e["kind"] !== "memory" && e["kind"] !== "repeat") return "bad journal kind";
    if (typeof e["text"] !== "string" || e["text"].length > MAX_ENTRY_TEXT)
      return "memory too long";
    if (e["kind"] === "memory" && key.startsWith("m-legacy-") && /-r\d+$/.test(key))
      return "bad memory id";
    if (!goodTime(e["created"]) || !goodTime(e["edited"]) || !goodTime(e["deleted"]))
      return "bad time";
    if ("keepsake" in e) {
      const k = e["keepsake"];
      if (
        !isObj(k) ||
        Object.keys(k).some((x) => !["family", "theme", "at"].includes(x)) ||
        typeof k["family"] !== "string" ||
        k["family"].length > 40 ||
        typeof k["theme"] !== "string" ||
        k["theme"].length > 60 ||
        !goodTime(k["at"])
      )
        return "bad keepsake marker";
    }
    if (isLive(e as never)) live++;
  }
  return live > MAX_JOURNAL_LIVE ? "too many memories" : null;
}

function validateEarned(x: unknown): string | null {
  if (!isObj(x) || x["v"] !== 1 || !goodTime(x["computedAt"])) return "bad earned";
  if (typeof x["legacyLibrary"] !== "string" || x["legacyLibrary"].length > 40) return "bad earned";
  if (
    Object.keys(x).some(
      (k) =>
        !["v", "stamps", "milestones", "collections", "computedAt", "legacyLibrary"].includes(k),
    )
  )
    return "bad earned";
  for (const k of ["stamps", "milestones", "collections"]) {
    const r = x[k];
    if (!isObj(r) || Object.keys(r).length > 100) return "bad earned";
    for (const [id, t] of Object.entries(r))
      if (!/^[a-z0-9-]{1,60}$/.test(id) || !goodTime(t)) return "bad earned";
  }
  return null;
}

/** Returns a message, or null when the save is a valid v3 record within the size limits. */
export function validateSaveV3(s: unknown): string | null {
  if (!isObj(s)) return "not an object";
  if (s["v"] !== 3) return "unknown version";
  const allowed = new Set<string>(["v", ...V2_KEYS, ...V3_KEYS]);
  if (Object.keys(s).some((k) => !allowed.has(k))) return "unknown field";
  const core: Record<string, unknown> = {};
  for (const k of V2_KEYS) if (k in s) core[k] = s[k];
  const err = validateCore(core);
  if (err) return err;
  const jerr = validateJournal(s["journal"]);
  if (jerr) return jerr;
  if ("earned" in s && validateEarned(s["earned"])) return "bad earned";
  if ("legacy" in s) {
    const l = s["legacy"];
    if (!isObj(l) || !Number.isInteger(l["appliedMap"]) || !goodTime(l["migratedAt"]))
      return "bad legacy marker";
  }
  if ("profileV2" in s) {
    const p = s["profileV2"];
    // Schema 1 is the Phase 6 ProfileV2 (src/passport/v2/profile.ts): the SAME strict zod definition the preview endpoint and the
    // engine use, so client, Save and server agree on one validated shape. Bump PROFILE_CONTAINER_SCHEMA with any incompatible
    // change to that schema; a schema number this reader does not know passes through unvalidated (N-1 rule).
    if (isObj(p) && p["schema"] === PROFILE_CONTAINER_SCHEMA && isObj(p["data"])) {
      if (!ProfileSchema.safeParse(upgradeLegacyProfile(p["data"])).success)
        return "bad profile container";
    }
    if (
      !isObj(p) ||
      !Number.isInteger(p["schema"]) ||
      (p["schema"] as number) < 1 ||
      (p["schema"] as number) > 99 ||
      !goodTime(p["at"]) ||
      !isObj(p["data"]) ||
      JSON.stringify(p["data"]).length > MAX_PROFILE_CONTAINER_CHARS
    )
      return "bad profile container";
  }
  if (JSON.stringify(s).length > MAX_RECORD_CHARS_V3) return "record too large";
  return null;
}
