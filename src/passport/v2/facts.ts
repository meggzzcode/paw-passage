// Fact resolution: one function per fact key. Absence is unknown, never compatible. An explicit incompatible fact beats
// a compatible one from any source (no stale contradictory fact stays active). Freshness rules live in clarify.ts.
import { DAY_MS, isUsable, policyFor } from "./clarify.ts";
import type { ProfileV2, TodayV2 } from "./profile.ts";

export type FactState = "ok" | "bad" | "unknown";
export interface FactRes {
  state: FactState;
  /** a previously compatible answer exists but has expired: the owner is asked to reconfirm */
  stale: boolean;
}
export interface FactCtx {
  profile: ProfileV2;
  today: TodayV2;
  now: number;
  /** ids an activity-specific confirmation may be scoped to (the edition id and its core id) */
  scopeIds: readonly string[];
}
const R = (state: FactState, stale = false): FactRes => ({ state, stale });
const UNKNOWN = R("unknown");

/** bad wins; else ok; else unknown. */
export function combine(list: FactRes[]): FactRes {
  if (list.some((x) => x.state === "bad")) return R("bad");
  if (list.some((x) => x.state === "ok")) return R("ok");
  return R(
    "unknown",
    list.some((x) => x.stale),
  );
}

function clar(ctx: FactCtx, key: string): FactRes {
  const c = ctx.profile.clarifications[key];
  if (!c) return UNKNOWN;
  if (!isUsable(key, c.a, c.at, ctx.now, c.scope, ctx.scopeIds))
    return R("unknown", c.a === "compatible");
  return R(c.a === "compatible" ? "ok" : "bad");
}
/** A profile value with a last-edit time is subject to the same freshness rule as a clarification. */
function profileFresh(ctx: FactCtx, key: string, state: FactState): FactRes {
  if (state !== "ok") return R(state);
  const at = ctx.profile.updated[key];
  const pol = policyFor(key);
  if (
    pol.ttlDays !== null &&
    pol.cls !== "activity" &&
    at !== undefined &&
    ctx.now - at > pol.ttlDays * DAY_MS
  )
    return R("unknown", true);
  return R("ok");
}
const triOk = (v: "yes" | "no" | "unknown"): FactState =>
  v === "no" ? "ok" : v === "yes" ? "bad" : "unknown";
const comfOk = (v: "comfortable" | "uncomfortable" | "unknown"): FactState =>
  v === "comfortable" ? "ok" : v === "uncomfortable" ? "bad" : "unknown";

export const COMFORT_FACT = {
  crowds: "busierPlaces",
  people: "unfamiliarPeople",
  dogs: "unfamiliarDogs",
} as const;

/** Life stage as a tri-fact: "ok" means known (the stage itself is read from the profile). */
export function lifeStageKnown(ctx: FactCtx): FactRes {
  const ls = ctx.profile.lifeStage;
  if (ls === "unknown") return UNKNOWN;
  if (ls === "puppy") return profileFresh(ctx, "life_stage", "ok");
  return R("ok");
}

export function fact(ctx: FactCtx, key: string): FactRes {
  const p = ctx.profile;
  switch (key) {
    case "crowds":
      return combine([
        profileFresh(ctx, "crowds", comfOk(p.comfort.busierPlaces)),
        clar(ctx, "crowds"),
      ]);
    case "people":
      return combine([
        profileFresh(ctx, "people", comfOk(p.comfort.unfamiliarPeople)),
        clar(ctx, "people"),
      ]);
    case "dogs":
      return combine([
        profileFresh(ctx, "dogs", comfOk(p.comfort.unfamiliarDogs)),
        clar(ctx, "dogs"),
      ]);
    case "noise":
      return combine([
        profileFresh(ctx, "noise", triOk(p.concerns.noiseSensitive)),
        clar(ctx, "noise"),
      ]);
    case "guarding":
      return combine([
        profileFresh(ctx, "guarding", triOk(p.concerns.guarding)),
        clar(ctx, "guarding"),
      ]);
    case "chewing":
      return combine([
        profileFresh(ctx, "chewing", triOk(p.concerns.chewing)),
        clar(ctx, "chewing"),
      ]);
    case "diet": {
      // a restricted diet is not by itself incompatible: where an edition explicitly allows usual-food use the owner can confirm it
      // (eligibility.ts rejects restricted diets for editions that need food and do not allow it); an incompatible answer always wins
      const c = clar(ctx, "diet");
      if (c.state === "bad") return c;
      if (p.concerns.dietary === "yes") return c.state === "ok" ? c : UNKNOWN; // restricted: usual food unconfirmed
      return combine([profileFresh(ctx, "diet", triOk(p.concerns.dietary)), c]);
    }
    case "vet_ok": {
      // health restriction stated: bad unless the vet-advice confirmation is on record
      const c = clar(ctx, "vet_ok");
      if (c.state === "bad") return c;
      if (p.concerns.health === "yes") return c.state === "ok" ? c : R("bad");
      return combine([profileFresh(ctx, "vet_ok", triOk(p.concerns.health)), c]);
    }
    case "ability":
      return p.ability === "unknown" ? UNKNOWN : profileFresh(ctx, "ability", "ok");
    case "heat":
      return combine([
        profileFresh(ctx, "heat", triOk(p.concerns.heatVulnerable)),
        clar(ctx, "heat"),
      ]);
    case "car_ok":
    case "frustration":
    case "separation":
    case "confined":
    case "secure_space":
    case "puppy_clear":
    case "puppy_vacc":
    case "settled":
    case "diet_use":
    case "toy_use":
      return clar(ctx, key);
    default:
      if (key.startsWith("skill:")) {
        const v = p.skills[key.slice(6)];
        return combine([v === "yes" ? R("ok") : v === "no" ? R("bad") : UNKNOWN, clar(ctx, key)]);
      }
      return clar(ctx, key);
  }
}

/** Equipment the owner states: have, none, or unknown (never inferred from a preference). A "have" older than its freshness
 *  window is unknown again: owned equipment can change. */
export function equipmentState(ctx: FactCtx, key: string): "have" | "none" | "unknown" {
  const v = ctx.profile.owner.equipment[key as keyof ProfileV2["owner"]["equipment"]];
  if (!v) return "unknown";
  if (v === "have") {
    const at = ctx.profile.updated[`equip:${key}`];
    const pol = policyFor(`equip:${key}`);
    if (at !== undefined && pol.ttlDays !== null && ctx.now - at > pol.ttlDays * DAY_MS)
      return "unknown";
  }
  return v;
}
/** Car ownership: today's explicit transport choice wins; a stored "yes" expires, a stored "no" stands until edited. */
export function carState(ctx: FactCtx): "yes" | "no" | "unknown" {
  if (ctx.today.transport === "car") return "yes";
  if (ctx.today.transport === "home_walk") return "no";
  const v = ctx.profile.owner.hasCar;
  if (v === "yes") {
    const at = ctx.profile.updated["hasCar"];
    const pol = policyFor("hasCar");
    if (at !== undefined && pol.ttlDays !== null && ctx.now - at > pol.ttlDays * DAY_MS)
      return "unknown";
  }
  return v;
}
/** Owner movement ability: a stored "yes" expires (365 days); "no" stands until edited. */
export function movementState(ctx: FactCtx, key: string): "yes" | "no" | "unknown" {
  const v = ctx.profile.owner.movement[key as keyof ProfileV2["owner"]["movement"]] ?? "unknown";
  if (v === "yes") {
    const at = ctx.profile.updated[`owner_${key}`];
    const pol = policyFor(`owner_${key}`);
    if (at !== undefined && pol.ttlDays !== null && ctx.now - at > pol.ttlDays * DAY_MS)
      return "unknown";
  }
  return v;
}
