// Edition-level eligibility (Prompt 09 section 14). Each EDITION is evaluated independently against the profile and today's
// circumstances; a core is never approximated. Result: eligible / conditional / incompatible, with structured reasons and the
// minimal clarification keys. Pure and deterministic. The pseudocode of the architecture is NOT followed where it conflicts:
// every life-stage branch is braced, caregiver context really excludes, required skills, environment, food, mobility,
// transport and equipment are all evaluated against the resolved edition.
import { fact, equipmentState, lifeStageKnown } from "./facts.ts";
import type { FactCtx, FactRes } from "./facts.ts";
import type { EngineCore, EngineEdition } from "./library.ts";
import type { ProfileV2, TodayV2 } from "./profile.ts";

export type Verdict = "eligible" | "conditional" | "incompatible";
export type RelaxKey = "time" | "spend" | "transport" | "setting";
export interface Bad {
  code: string;
  /** set when the only cause is one of today's relaxable filters */
  relax?: RelaxKey;
}
export interface Need {
  kind: "equipment_acquire" | "equipment_have" | "car" | "owner_walking";
  key: string;
}
export interface EditionEval {
  editionId: string;
  coreId: string;
  verdict: Verdict;
  bad: Bad[];
  /** minimal clarification keys, in asking priority order */
  ask: string[];
  /** concise pre-start checks (codes): never make an edition conditional */
  prechecks: string[];
  needs: Need[];
  staleKeys: string[];
}
export interface EvalInput {
  profile: ProfileV2;
  today: TodayV2;
  now: number;
}

export const ASK_PRIORITY = [
  "life_stage",
  "ability",
  "vet_ok",
  "puppy_clear",
  "puppy_vacc",
  "settled",
  "diet",
  "diet_use",
  "guarding",
  "chewing",
  "toy_use",
  "frustration",
  "separation",
  "confined",
  "people",
  "dogs",
  "crowds",
  "noise",
  "car_ok",
  "car_available",
  "secure_space",
  "owner_mobility",
];
const askRank = (k: string) => {
  const i = ASK_PRIORITY.indexOf(k);
  return i >= 0 ? i : k.startsWith("skill:") ? 100 : k.startsWith("equip:") ? 110 : 120;
};

const ALL_STAGES = ["puppy", "young_adult", "adult", "mature", "senior"];
/** Library stage labels a profile life stage accepts. "mature" is an adult not yet senior, so an adult dog accepts it. */
export function acceptedLabels(ls: ProfileV2["lifeStage"]): string[] {
  if (ls === "puppy") return ["puppy"];
  if (ls === "young_adult") return ["young_adult"];
  if (ls === "adult") return ["adult", "mature"];
  if (ls === "senior") return ["senior"];
  return [];
}
/** An edition depends on life stage unless it explicitly lists every stage and carries no puppy token. */
export function lifeStageDependent(e: EngineEdition): boolean {
  const all = ALL_STAGES.every((s) => e.lifeStages.includes(s as never));
  const puppyToken =
    e.exclusions.includes("puppy_before_vet_clearance") ||
    e.exclusions.includes("unvaccinated_puppy");
  return !all || puppyToken;
}

const OWNER_LEVEL = { seated: 0, "minimal-walking": 1, "short-walk": 2, "long-walk": 3 } as const;
/** Time cap in minutes on the resolved edition's UPPER expected duration; null = no cap. */
export function timeCap(t: TodayV2["time"]): number | null {
  return t === "lt15" ? 15 : t === "15_30" ? 30 : t === "30_60" ? 60 : null;
}
const SPEND_CAP: Record<string, number | null> = {
  none: 0,
  little: 20,
  special: null,
  flexible: null,
};

const RECENT_FACT_TOKENS = new Set([
  "crowd_sensitive",
  "noise_sensitive",
  "unfamiliar_person_reactive",
  "unfamiliar_dog_reactive",
  "resource_guarding",
  "mouthing_swallowing_risk",
  "food_restricted_no_ration_use",
  "frustration_prone",
  "separation_distress",
  "car_distress",
  "no_secure_space",
  "being_confined",
]);
const TOKEN_FACT: Record<string, string> = {
  crowd_sensitive: "crowds",
  noise_sensitive: "noise",
  unfamiliar_person_reactive: "people",
  unfamiliar_dog_reactive: "dogs",
  resource_guarding: "guarding",
  mouthing_swallowing_risk: "chewing",
  food_restricted_no_ration_use: "diet",
  mobility_limited_full_only: "ability",
  pain_or_illness_without_vet_advice: "vet_ok",
  frustration_prone: "frustration",
  separation_distress: "separation",
  car_distress: "car_ok",
  no_secure_space: "secure_space",
  being_confined: "confined",
};

export function evaluateEdition(
  e: EngineEdition,
  core: EngineCore,
  input: EvalInput,
  ignore: ReadonlySet<RelaxKey> = new Set(),
): EditionEval {
  const { profile: p, today, now } = input;
  const ctx: FactCtx = { profile: p, today, now, scopeIds: [e.id, core.id] };
  const bad: Bad[] = [];
  const ask = new Set<string>();
  const prechecks = new Set<string>();
  const needs: Need[] = [];
  const stale = new Set<string>();
  const out = (verdict: Verdict): EditionEval => ({
    editionId: e.id,
    coreId: core.id,
    verdict,
    bad,
    ask: [...ask].sort((a, b) => askRank(a) - askRank(b) || a.localeCompare(b)),
    prechecks: [...prechecks].sort(),
    needs,
    staleKeys: [...stale].sort(),
  });
  const need = (key: string, r: FactRes) => {
    if (r.stale) stale.add(key);
  };
  /** ok -> nothing; bad -> incompatible; unknown -> ask */
  const requireFact = (key: string, codeOnBad: string): FactState3 => {
    const r = fact(ctx, key);
    need(key, r);
    if (r.state === "bad") bad.push({ code: codeOnBad });
    else if (r.state === "unknown") ask.add(key);
    return r.state;
  };

  // 1. availability (defensive: unavailable content never enters the library, but a stray record must not be eligible)
  if (e.availability !== "available" || e.rejected || !core.customerVisible) {
    bad.push({ code: "not_available" });
    return out("incompatible");
  }
  // unmapped material or clarification: fail closed, record the exact issue
  for (const m of e.materials) if (m.cls === null) bad.push({ code: `unmapped_material:${m.key}` });
  for (const q of e.clarify)
    if (q.kind === null) bad.push({ code: `unmapped_clarification:${q.key}` });
  if (bad.length) return out("incompatible");

  // 2. life stage
  const ls = p.lifeStage;
  if (ls !== "unknown") {
    const stage = lifeStageKnown(ctx);
    need("life_stage", stage);
    if (stage.state === "unknown") {
      ask.add("life_stage"); // a stale puppy answer is re-confirmed
    } else if (!acceptedLabels(ls).some((l) => e.lifeStages.includes(l as never))) {
      bad.push({ code: "life_stage" });
    }
  } else {
    if (lifeStageDependent(e)) {
      ask.add("life_stage");
    }
    // else: the edition lists every stage and has no developmental token: it does not depend on life stage
  }
  const isPuppy = ls === "puppy" && !ask.has("life_stage");

  // 3. dog mobility (the resolved edition's requirement)
  if (e.dogMobility === "full_only" && (p.ability === "gentler" || p.ability === "limited"))
    bad.push({ code: "dog_mobility" });
  else if (e.dogMobility !== "any" && p.ability === "limited") bad.push({ code: "dog_mobility" });
  else if (e.dogMobility !== "any") {
    const a = fact(ctx, "ability");
    need("ability", a);
    if (a.state === "unknown") ask.add("ability");
  }

  // 4. owner mobility: unknown never blocks an ordinary edition; a full_only edition is not presented as accessible without it
  const om = p.owner.mobility;
  if (e.ownerMobility === "full_only") {
    if (om === "unknown") ask.add("owner_mobility");
    else if (OWNER_LEVEL[om] < OWNER_LEVEL["long-walk"]) bad.push({ code: "owner_mobility" });
    else needs.push({ kind: "owner_walking", key: "longer_walking" });
  }

  // 5. transport
  if (e.transport === "car_required") {
    if (p.owner.hasCar === "no") bad.push({ code: "transport_no_car" });
    else if (today.transport === "home_walk" && !ignore.has("transport"))
      bad.push({ code: "transport_today", relax: "transport" });
    else if (p.owner.hasCar !== "yes" && today.transport !== "car") ask.add("car_available");
    needs.push({ kind: "car", key: "car" });
  }

  // 6. caregiver: a sitter's session only uses versions written for it
  if (today.caregiver === "sitter" && !e.sitterOk)
    bad.push({ code: "caregiver_not_sitter_compatible" });

  // 7. exclusion tokens
  const tokenState: Record<string, FactRes> = {};
  for (const t of e.exclusions) {
    if (t === "puppy_before_vet_clearance" || t === "unvaccinated_puppy") {
      if (ls === "unknown") {
        ask.add("life_stage");
      } else if (isPuppy && !(t === "puppy_before_vet_clearance" && e.puppyBeforeVetClearanceOk)) {
        const k = t === "puppy_before_vet_clearance" ? "puppy_clear" : "puppy_vacc";
        requireFact(k, `token:${t}`);
      }
      continue;
    }
    if (t === "heat_vulnerable") {
      const h = fact(ctx, "heat");
      need("heat", h);
      const weatherHeat = today.weather === "heat" && today.intention !== "weekend_plan";
      if (h.state === "bad") bad.push({ code: "token:heat_vulnerable" });
      else if (weatherHeat) bad.push({ code: "heat_conditions_today" });
      else prechecks.add("heat_check"); // unknown is NOT conditional: a concise pre-start check, no weather requirement
      continue;
    }
    if (t === "recently_adopted_not_settled") continue; // handled after the fact tokens
    if (t === "mobility_limited_full_only") {
      if (p.ability === "full") continue;
      if (p.ability === "gentler" || p.ability === "limited") bad.push({ code: `token:${t}` });
      else ask.add("ability");
      continue;
    }
    const key = TOKEN_FACT[t];
    if (!key) {
      bad.push({ code: `unmapped_token:${t}` }); // an unknown token fails closed
      continue;
    }
    tokenState[t] = fact(ctx, key);
    need(key, tokenState[t]!);
    if (tokenState[t]!.state === "bad") bad.push({ code: `token:${t}` });
    else if (tokenState[t]!.state === "unknown") ask.add(key);
  }

  // 8. recently welcomed dogs: individual facts, no waiting period, no vet requirement of its own
  if (e.exclusions.includes("recently_adopted_not_settled") && !e.recentlyAdoptedOk) {
    const rw = p.recentlyWelcomed;
    if (rw !== "not_recent" && rw !== "known_comfortable") {
      const others = e.exclusions.filter((t) => RECENT_FACT_TOKENS.has(t));
      const allOk = others.length > 0 && others.every((t) => tokenState[t]?.state === "ok");
      if (!allOk) {
        const s = fact(ctx, "settled");
        need("settled", s);
        if (s.state === "bad") bad.push({ code: "token:recently_adopted_not_settled" });
        else if (s.state === "unknown" && others.length === 0) ask.add("settled");
        // with fact tokens present their own unknowns are already asked individually
      }
    }
    // "I know what they enjoy" (known_comfortable) clears only this token: every other safety fact above is still required
  }

  // 9. environment: setting comfort and exposure (only an explicit uncomfortable / sensitive fact blocks)
  const c = p.comfort;
  if (e.setting === "indoor" && c.familiarIndoor === "uncomfortable")
    bad.push({ code: "setting_comfort_indoor" });
  if (e.setting === "outdoor" && c.quietOutdoor === "uncomfortable")
    bad.push({ code: "setting_comfort_outdoor" });
  if (
    e.setting === "either" &&
    c.familiarIndoor === "uncomfortable" &&
    c.quietOutdoor === "uncomfortable"
  )
    bad.push({ code: "setting_comfort_any" });
  if (e.exposure) {
    const hi = (v: string) => v === "moderate" || v === "high";
    if (hi(e.exposure.people) && fact(ctx, "people").state === "bad")
      bad.push({ code: "exposure_people" });
    if (hi(e.exposure.dogs) && fact(ctx, "dogs").state === "bad")
      bad.push({ code: "exposure_dogs" });
    if (hi(e.exposure.crowds) && fact(ctx, "crowds").state === "bad")
      bad.push({ code: "exposure_crowds" });
    if (hi(e.exposure.noise) && fact(ctx, "noise").state === "bad")
      bad.push({ code: "exposure_noise" });
  }
  // a puppy outdoors needs the individual outdoor clearance (applies even when no token is authored)
  if (
    isPuppy &&
    (e.setting === "outdoor" || e.setting === "venue" || e.transport === "car_required")
  ) {
    if (!(e.puppyBeforeVetClearanceOk && e.setting !== "venue"))
      requireFact("puppy_clear", "puppy_outdoor");
  }
  for (const r of e.environmentRequirements) {
    const s = r.toLowerCase();
    if (/shade|warm weather|cool/.test(s)) prechecks.add("heat_check");
    if (/secure|fenced/.test(s)) prechecks.add("secure_space_check");
    if (/non-slip|floor/.test(s)) prechecks.add("floor_check");
    if (/weather/.test(s)) prechecks.add("weather_check");
  }

  // 10. required materials: food, toys, vehicle, specialist equipment (acquisition, existing equipment, compatibility)
  const compatSeen = new Set<string>();
  const acquire: string[] = [];
  for (const m of e.materials) {
    if (m.equipKey) {
      const own = equipmentState(ctx, m.equipKey);
      const notAcceptable = m.existingAcceptable === false;
      if (own === "have" && !notAcceptable) needs.push({ kind: "equipment_have", key: m.equipKey });
      else if (own === "unknown" && m.severity === "safety_critical" && !notAcceptable)
        ask.add(`equip:${m.equipKey}`);
      else if (own === "none" || notAcceptable || own === "unknown") {
        if (m.acquisition !== "none" || own === "none") {
          needs.push({ kind: "equipment_acquire", key: m.equipKey });
          acquire.push(m.equipKey);
        }
      }
    }
    if (m.unknown === "precheck") prechecks.add("materials_check");
    if (m.compat && !compatSeen.has(m.compat)) {
      compatSeen.add(m.compat);
      const k = m.compat;
      if (k === "diet") {
        const r = fact(ctx, "diet");
        need("diet", r);
        if (r.state === "unknown") ask.add("diet");
        else if (r.state === "bad") materialConfirm("diet_use");
      } else if (k === "chewing") {
        const r = fact(ctx, "chewing");
        need("chewing", r);
        if (r.state === "unknown") ask.add("chewing");
        else if (r.state === "bad") materialConfirm("toy_use");
      } else if (k === "car_ok") {
        const r = fact(ctx, "car_ok");
        need("car_ok", r);
        if (r.state === "bad") bad.push({ code: "car_distress_vehicle_material" });
        else if (r.state === "unknown") ask.add("car_ok");
      } else if (k.startsWith("skill:")) {
        requireFact(k, `skill_missing:${k}`);
      }
    }
  }
  function materialConfirm(key: string) {
    const r = fact(ctx, key);
    need(key, r);
    if (r.state === "bad") bad.push({ code: `material_not_suitable:${key}` });
    else if (r.state === "unknown") ask.add(key);
  }
  // 11. clarification rows that are actual requirements (quiz facts, established skills, equipment)
  for (const q of e.clarify) {
    if (q.kind === "quiz_fact" || q.kind === "skill") {
      const keys = [q.clarifyKey, ...q.also].filter((x): x is string => !!x);
      for (const k of keys) {
        if (k === "ability") {
          if (fact(ctx, "ability").state === "unknown") ask.add("ability");
          continue;
        }
        if (k === "settled") {
          const rw = p.recentlyWelcomed;
          if (rw === "not_recent" || rw === "known_comfortable") continue;
          requireFact("settled", "settled_at_home");
          continue;
        }
        requireFact(k, q.kind === "skill" ? `skill_missing:${k}` : `clarify:${k}`);
      }
    } else if (q.kind === "equipment" && q.clarifyKey?.startsWith("equip:")) {
      const ek = q.clarifyKey.slice(6);
      const own = equipmentState(ctx, ek);
      if (own === "unknown") ask.add(q.clarifyKey);
      else if (own === "none" && !acquire.includes(ek)) {
        needs.push({ kind: "equipment_acquire", key: ek });
        acquire.push(ek);
      }
    } else if (q.kind === "precheck_safety" || q.kind === "precheck_practical")
      prechecks.add(`row:${q.kind}`);
  }

  // 12. today's strict filters (explicit, non-flexible values only). Upper expected duration for the time cap.
  const cap = timeCap(today.time);
  if (cap !== null && e.durationMin[1] > cap && !ignore.has("time"))
    bad.push({ code: "today_time", relax: "time" });
  if (today.spend && !ignore.has("spend")) {
    const sc = SPEND_CAP[today.spend] ?? null;
    if (sc === 0) {
      // no extra spending: a mandatory cost or an item still to be acquired. Owned equipment never counts.
      if (e.costUsd[0] > 0 || acquire.length > 0) bad.push({ code: "today_spend", relax: "spend" });
    } else if (sc !== null && e.costUsd[1] > sc) {
      bad.push({ code: "today_spend", relax: "spend" });
    }
  }
  if (today.setting && !ignore.has("setting")) {
    const ok =
      today.setting === "indoor"
        ? e.setting === "indoor" || e.setting === "either"
        : e.setting === "outdoor" || e.setting === "venue" || e.setting === "either";
    if (!ok) bad.push({ code: "today_setting", relax: "setting" });
  }

  if (bad.length) return out("incompatible");
  return out(ask.size ? "conditional" : "eligible");
}
type FactState3 = "ok" | "bad" | "unknown";

/** Relax hints: which of today's filters, dropped one at a time, would make at least one edition eligible. */
export function relaxableKeys(
  eds: { e: EngineEdition; core: EngineCore }[],
  input: EvalInput,
): RelaxKey[] {
  const counts: [RelaxKey, number][] = [];
  for (const k of ["time", "spend", "transport", "setting"] as RelaxKey[]) {
    const has =
      k === "time"
        ? input.today.time
        : k === "spend"
          ? input.today.spend
          : k === "transport"
            ? input.today.transport
            : input.today.setting;
    if (!has) continue;
    let n = 0;
    for (const { e, core } of eds)
      if (evaluateEdition(e, core, input, new Set([k])).verdict === "eligible") n++;
    if (n > 0) counts.push([k, n]);
  }
  return counts.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map((x) => x[0]);
}
