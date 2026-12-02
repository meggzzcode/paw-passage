// Anonymous draft and checkout continuity (Prompt 09 section 21). A draft is the visitor's own, device-local, bounded record:
// profile facts, today's circumstances, the selected core/edition and approved referral context. It never holds entitlement,
// credentials, email, payment or purchase identifiers (the schema is strict: unknown keys are rejected).
// Merge into a verified profile is explicit: never into an unrelated account, never a silent overwrite of a materially
// different established profile, and consume-once idempotent.
import { z } from "zod";
import { DAY_MS } from "./clarify.ts";
import { ProfileSchema, TodaySchema, isEmptyProfile } from "./profile.ts";
import type { ProfileV2, TodayV2 } from "./profile.ts";

export const DRAFT_KEY = "pp.draft.v2";
export const DRAFT_MAX_CHARS = 4096;
export const DRAFT_TTL_MS = 30 * DAY_MS;

export const DraftSchema = z
  .object({
    v: z.literal(1),
    created: z.number().int().nonnegative(),
    updated: z.number().int().nonnegative(),
    consumedAt: z.number().int().nonnegative().optional(),
    profile: ProfileSchema,
    today: TodaySchema.optional(),
    selection: z
      .object({
        coreId: z
          .string()
          .regex(/^lib-[a-z0-9]+(?:-[a-z0-9]+)*$/)
          .max(100),
        editionId: z
          .string()
          .regex(/^lib-[a-z0-9]+(?:-[a-z0-9]+)*-V-[a-z0-9]+(?:-[a-z0-9]+)*$/)
          .max(140)
          .optional(),
        shownAt: z.number().int().nonnegative(),
      })
      .strict()
      .optional(),
    /** only approved referral context (the analytics allow-list), never a purchase or user identifier */
    ref: z
      .object({
        partner: z
          .string()
          .regex(/^[a-z0-9_-]{1,40}$/)
          .optional(),
        campaign: z
          .string()
          .regex(/^[a-z0-9_-]{1,60}$/)
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type Draft = z.infer<typeof DraftSchema>;

export function newDraft(profile: ProfileV2, now: number, today?: TodayV2): Draft {
  return { v: 1, created: now, updated: now, profile, ...(today ? { today } : {}) };
}

export type DraftCheck =
  | { ok: true; draft: Draft }
  | { ok: false; error: "too_large" | "invalid" | "expired" | "consumed" | "future" };

/** Revalidate a stored draft (string or parsed). Fail closed: anything unexpected is dropped by the caller. */
export function validateDraft(raw: unknown, now: number): DraftCheck {
  let value = raw;
  if (typeof raw === "string") {
    if (raw.length > DRAFT_MAX_CHARS) return { ok: false, error: "too_large" };
    try {
      value = JSON.parse(raw);
    } catch {
      return { ok: false, error: "invalid" };
    }
  } else if (JSON.stringify(raw ?? null).length > DRAFT_MAX_CHARS)
    return { ok: false, error: "too_large" };
  const r = DraftSchema.safeParse(value);
  if (!r.success) return { ok: false, error: "invalid" };
  const d = r.data;
  if (d.created > now + DAY_MS) return { ok: false, error: "future" };
  if (now - d.updated > DRAFT_TTL_MS) return { ok: false, error: "expired" };
  if (d.consumedAt !== undefined) return { ok: false, error: "consumed" };
  return { ok: true, draft: d };
}

export type Section =
  "dog" | "comfort" | "concerns" | "owner" | "preferences" | "skills" | "clarifications";
export interface Difference {
  section: Section;
  field: string;
  account: string;
  draft: string;
}
type Entry = [Section, string, string];
/** Flatten a profile to comparable (section, field, value) entries. "unknown" / absent is recorded as "unknown". */
function entries(p: ProfileV2): Entry[] {
  const e: Entry[] = [
    ["dog", "lifeStage", p.lifeStage],
    ["dog", "recentlyWelcomed", p.recentlyWelcomed],
    ["dog", "ability", p.ability],
    ...Object.entries(p.owner.movement).map(([k, v]): Entry => ["owner", `owner.movement.${k}`, v]),
    ["owner", "owner.hasCar", p.owner.hasCar],
    ["preferences", "enjoy", p.enjoy.length ? [...p.enjoy].sort().join(",") : "unknown"],
    [
      "preferences",
      "motivators",
      p.motivators.length ? [...p.motivators].sort().join(",") : "unknown",
    ],
  ];
  for (const [k, v] of Object.entries(p.comfort)) e.push(["comfort", `comfort.${k}`, v]);
  for (const [k, v] of Object.entries(p.concerns)) e.push(["concerns", `concerns.${k}`, v]);
  for (const [k, v] of Object.entries(p.owner.equipment))
    e.push(["owner", `owner.equipment.${k}`, v]);
  for (const [k, v] of Object.entries(p.skills)) e.push(["skills", `skills.${k}`, v]);
  for (const [k, v] of Object.entries(p.clarifications))
    e.push(["clarifications", `clarifications.${k}`, v.a]);
  return e;
}
/** Material = both sides know a value and the values differ. A draft value that is unknown never overrides; an account value
 *  that is unknown may be filled. */
export function materialDifferences(account: ProfileV2, draft: ProfileV2): Difference[] {
  const a = new Map(entries(account).map(([s, f, v]) => [f, { s, v }]));
  const out: Difference[] = [];
  for (const [section, field, dv] of entries(draft)) {
    if (dv === "unknown") continue;
    const av = a.get(field)?.v ?? "unknown";
    if (av !== "unknown" && av !== dv) out.push({ section, field, account: av, draft: dv });
  }
  return out;
}

function copy<T>(x: T): T {
  return JSON.parse(JSON.stringify(x)) as T;
}
/** Fill the account's unknown fields from the draft; never touches a known account value. Returns the changed fields. */
function fill(account: ProfileV2, draft: ProfileV2): { profile: ProfileV2; filled: string[] } {
  const p = copy(account);
  const filled: string[] = [];
  const unk = (v: string) => v === "unknown";
  const setIf = <K extends "lifeStage" | "recentlyWelcomed" | "ability">(k: K) => {
    if (unk(p[k]) && !unk(draft[k])) {
      p[k] = draft[k];
      filled.push(k);
    }
  };
  setIf("lifeStage");
  setIf("recentlyWelcomed");
  setIf("ability");
  for (const k of Object.keys(draft.owner.movement) as (keyof ProfileV2["owner"]["movement"])[])
    if (unk(p.owner.movement[k]) && !unk(draft.owner.movement[k])) {
      p.owner.movement[k] = draft.owner.movement[k];
      filled.push(`owner.movement.${k}`);
    }
  if (unk(p.owner.hasCar) && !unk(draft.owner.hasCar)) {
    p.owner.hasCar = draft.owner.hasCar;
    filled.push("owner.hasCar");
  }
  for (const k of Object.keys(draft.comfort) as (keyof ProfileV2["comfort"])[])
    if (unk(p.comfort[k]) && !unk(draft.comfort[k])) {
      p.comfort[k] = draft.comfort[k];
      filled.push(`comfort.${k}`);
    }
  for (const k of Object.keys(draft.concerns) as (keyof ProfileV2["concerns"])[])
    if (unk(p.concerns[k]) && !unk(draft.concerns[k])) {
      p.concerns[k] = draft.concerns[k];
      filled.push(`concerns.${k}`);
    }
  for (const [k, v] of Object.entries(draft.owner.equipment))
    if (!(k in p.owner.equipment)) {
      (p.owner.equipment as Record<string, string>)[k] = v;
      filled.push(`owner.equipment.${k}`);
    }
  if (p.enjoy.length === 0 && draft.enjoy.length) {
    p.enjoy = [...draft.enjoy];
    p.enjoyUnsure = false;
    filled.push("enjoy");
  }
  if (p.motivators.length === 0 && draft.motivators.length) {
    p.motivators = [...draft.motivators];
    p.motivatorsUnsure = false;
    filled.push("motivators");
  }
  for (const [k, v] of Object.entries(draft.skills))
    if (!(k in p.skills)) {
      p.skills[k] = v;
      filled.push(`skills.${k}`);
    }
  for (const [k, v] of Object.entries(draft.clarifications))
    if (!(k in p.clarifications)) {
      p.clarifications[k] = copy(v);
      filled.push(`clarifications.${k}`);
    }
  if (!p.name && draft.name) p.name = draft.name;
  for (const f of filled) {
    const key = f.split(".").pop()!;
    if (draft.updated[key] !== undefined) p.updated[key] = draft.updated[key]!;
  }
  return { profile: p, filled };
}

export type AccountRelation = "same_account" | "unrelated" | "unknown";
export type MergeResult =
  | { status: "refused"; reason: "account_not_linked" }
  | { status: "invalid"; reason: string }
  | { status: "already_consumed" }
  | {
      status: "adopted";
      profile: ProfileV2;
      consumed: Draft;
      today?: TodayV2;
      selection?: Draft["selection"];
    }
  | {
      status: "merged";
      profile: ProfileV2;
      filled: string[];
      consumed: Draft;
      today?: TodayV2;
      selection?: Draft["selection"];
    }
  | {
      status: "conflict";
      /** the account profile is returned unchanged: nothing is overwritten until the owner chooses per section */
      profile: ProfileV2;
      conflicts: Difference[];
      draft: Draft;
    };

/** Merge a draft into the verified profile the session names. `relation` must come from the verified session (device-owner
 *  claim), never from the draft. Temporary circumstances and the selection are returned, never written into the profile. */
export function mergeDraft(
  account: ProfileV2 | null,
  rawDraft: unknown,
  opts: { now: number; relation: AccountRelation },
): MergeResult {
  if (opts.relation !== "same_account") return { status: "refused", reason: "account_not_linked" };
  const d0 = (rawDraft as { consumedAt?: unknown } | null)?.consumedAt;
  if (d0 !== undefined && d0 !== null) return { status: "already_consumed" };
  const chk = validateDraft(rawDraft, opts.now);
  if (!chk.ok)
    return chk.error === "consumed"
      ? { status: "already_consumed" }
      : { status: "invalid", reason: chk.error };
  const draft = chk.draft;
  const consumed: Draft = { ...draft, consumedAt: opts.now };
  const carry = {
    ...(draft.today ? { today: draft.today } : {}),
    ...(draft.selection ? { selection: draft.selection } : {}),
  };
  if (!account || isEmptyProfile(account))
    return { status: "adopted", profile: copy(draft.profile), consumed, ...carry };
  const conflicts = materialDifferences(account, draft.profile);
  if (conflicts.length > 0) return { status: "conflict", profile: account, conflicts, draft };
  const { profile, filled } = fill(account, draft.profile);
  return { status: "merged", profile, filled, consumed, ...carry };
}

/** Per-section choice after a conflict. "keep" (the default) keeps the saved profile; "use" takes the draft's known values. */
export function resolveConflict(
  account: ProfileV2,
  draft: Draft,
  choices: Partial<Record<Section, "keep" | "use">>,
  now: number,
): { profile: ProfileV2; consumed: Draft } {
  const diffs = materialDifferences(account, draft.profile);
  let p = copy(account);
  const use = new Set(diffs.filter((x) => choices[x.section] === "use").map((x) => x.field));
  for (const f of use) {
    const dp = draft.profile;
    if (f === "lifeStage") p.lifeStage = dp.lifeStage;
    else if (f === "recentlyWelcomed") p.recentlyWelcomed = dp.recentlyWelcomed;
    else if (f === "ability") p.ability = dp.ability;
    else if (f.startsWith("owner.movement."))
      p.owner.movement[f.slice(15) as keyof ProfileV2["owner"]["movement"]] =
        dp.owner.movement[f.slice(15) as keyof ProfileV2["owner"]["movement"]];
    else if (f === "owner.hasCar") p.owner.hasCar = dp.owner.hasCar;
    else if (f === "enjoy") {
      p.enjoy = [...dp.enjoy];
      p.enjoyUnsure = false;
    } else if (f === "motivators") {
      p.motivators = [...dp.motivators];
      p.motivatorsUnsure = false;
    } else if (f.startsWith("comfort."))
      p.comfort[f.slice(8) as keyof ProfileV2["comfort"]] =
        dp.comfort[f.slice(8) as keyof ProfileV2["comfort"]];
    else if (f.startsWith("concerns."))
      p.concerns[f.slice(9) as keyof ProfileV2["concerns"]] =
        dp.concerns[f.slice(9) as keyof ProfileV2["concerns"]];
    else if (f.startsWith("owner.equipment."))
      (p.owner.equipment as Record<string, string>)[f.slice(16)] = (
        dp.owner.equipment as Record<string, string>
      )[f.slice(16)]!;
    else if (f.startsWith("skills.")) p.skills[f.slice(7)] = dp.skills[f.slice(7)]!;
    else if (f.startsWith("clarifications."))
      p.clarifications[f.slice(15)] = copy(dp.clarifications[f.slice(15)]!);
    p.updated[f.split(".").pop()!] = now;
  }
  p = fill(p, draft.profile).profile; // unknown account fields are filled either way
  return { profile: p, consumed: { ...draft, consumedAt: now } };
}
