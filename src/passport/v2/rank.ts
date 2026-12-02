// Deterministic, transparent ranking. Hard eligibility (eligibility.ts) always comes first; this file only orders candidates
// that already passed it. Lexicographic tiers, compared in this order (higher wins):
//   T1 today's explicit intention (0..2)   T2 enjoyed-activity matches (0..2)   T3 compatible motivators matched (count)
//   T4 practical fit (0..3)                T5 novelty (1 not completed, 0 completed)   T6 feedback (+1 liked, -1 not for us)
// Ties: fnv1a(seed|coreId) ascending, then coreId. No randomness, no per-render variation.
import type { EditionEval } from "./eligibility.ts";
import { timeCap, usesFood } from "./eligibility.ts";
import type { EngineCore, EngineEdition } from "./library.ts";
import { fnv1a, profileFingerprint } from "./profile.ts";
import type { ProfileV2, TodayV2 } from "./profile.ts";

export interface History {
  done?: string[];
  liked?: string[];
  notForUs?: string[];
  saved?: string[];
  started?: string[];
}
export const ENJOY_EXPAND: Readonly<Record<string, readonly string[]>> = {
  sniffing: ["sniffing", "searching"],
  toys: ["toy_play", "fetch_chase", "tug"],
  learning: ["learning"],
  food_puzzles: ["food_puzzles", "searching"],
  places: ["outings", "exploring", "car_rides"],
  quiet: ["resting", "cuddling"],
};
export const ENJOY_LABEL: Readonly<Record<string, string>> = {
  sniffing: "sniffing and exploring",
  toys: "playing with toys",
  learning: "learning new things",
  food_puzzles: "finding food or solving puzzles",
  places: "going somewhere different",
  quiet: "quiet time together",
};
export const MOTIVE_EXPAND: Readonly<Record<string, readonly string[]>> = {
  usual_food: ["food_usual", "food_treat"],
  toys: ["toy"],
  play_together: ["play"],
  sniffing_exploring: ["exploring", "sniffing"],
  attention: ["companionship", "praise_if_enjoyed"],
};
export const MOTIVE_LABEL: Readonly<Record<string, string>> = {
  usual_food: "usual food or familiar treats",
  toys: "favorite toys",
  play_together: "playing together",
  sniffing_exploring: "exploring and sniffing",
  attention: "attention and companionship",
};

export type Tuple = [number, number, number, number, number, number];
export const TIER_NAMES = [
  "intention",
  "enjoyed",
  "motivators",
  "practical",
  "novelty",
  "feedback",
] as const;

export function intentionScore(core: EngineCore, e: EngineEdition, t: TodayV2): number {
  switch (t.intention) {
    case "fun_home":
      return e.setting === "indoor" ? 2 : e.setting === "either" ? 1 : 0;
    case "outdoor_adventure":
      return e.setting === "outdoor" || e.setting === "venue" ? 2 : e.setting === "either" ? 1 : 0;
    case "quick":
      return e.durationMin[1] <= 25 ? 2 : e.durationMin[1] <= 40 ? 1 : 0;
    case "doggy_date":
      return core.collection === "little-dates-together" || core.experienceType === "date"
        ? 2
        : core.secondary.includes("little-dates-together")
          ? 1
          : 0;
    case "learn":
      return core.experienceType === "learning"
        ? 2
        : core.enjoyedMatches.includes("learning")
          ? 1
          : 0;
    case "gentle_slow":
      return e.engagement === "calm" && e.physical === "minimal"
        ? 2
        : e.engagement === "calm" || e.physical === "minimal"
          ? 1
          : 0;
    case "weekend_plan":
      return e.durationMin[1] >= 120 ||
        core.experienceType === "planning" ||
        core.experienceType === "celebration"
        ? 2
        : core.collection === "days-worth-remembering"
          ? 1
          : 0;
    default:
      return 0; // surprise or no intention: no bonus
  }
}
export function enjoyedMatches(core: EngineCore, p: ProfileV2): string[] {
  const hit: string[] = [];
  for (const k of p.enjoy)
    if (ENJOY_EXPAND[k]?.some((x) => core.enjoyedMatches.includes(x))) hit.push(k);
  return hit;
}
/** Only motivators compatible with the facts count: food needs no dietary restriction, toys no chewing concern. */
export function motivatorMatches(e: EngineEdition, p: ProfileV2): string[] {
  const hit: string[] = [];
  for (const k of p.motivators) {
    if (k === "usual_food" && p.concerns.dietary === "yes") continue;
    if (k === "toys" && p.concerns.chewing === "yes") continue;
    if (MOTIVE_EXPAND[k]?.some((x) => e.rewards.includes(x))) hit.push(k);
  }
  return hit;
}
export function preferredSetting(p: ProfileV2, t: TodayV2): "indoor" | "outdoor" | null {
  if (t.setting) return t.setting;
  if (t.intention === "fun_home") return "indoor";
  if (t.intention === "outdoor_adventure") return "outdoor";
  void p;
  return null;
}
export function practicalFit(e: EngineEdition, ev: EditionEval, p: ProfileV2, t: TodayV2): number {
  let n = 0;
  if (!ev.needs.some((x) => x.kind === "equipment_acquire")) n++;
  if (e.prepMin <= 15) n++;
  const ps = preferredSetting(p, t);
  if (ps && (e.setting === ps || e.setting === "either")) n++;
  if (p.recentlyWelcomed === "getting_to_know" && e.recentlyAdoptedOk) n++;
  // soft effects promised by the quiz mapping: gentler prefers minimal physical demand, very limited prefers calm
  if (p.ability === "gentler" && e.physical === "minimal") n++;
  if (p.ability === "limited" && e.engagement === "calm") n++;
  // a version authored for a recently welcomed dog does not fit a dog that is not recently welcomed
  if (p.recentlyWelcomed === "not_recent" && e.clarify.some((q) => q.clarifyKey === "settled")) n--;
  return Math.max(0, Math.min(3, n));
}
export function editionTuple(
  core: EngineCore,
  e: EngineEdition,
  ev: EditionEval,
  p: ProfileV2,
  t: TodayV2,
): number[] {
  const acq = ev.needs.filter((x) => x.kind === "equipment_acquire").length;
  return [
    intentionScore(core, e, t),
    Math.min(2, enjoyedMatches(core, p).length),
    motivatorMatches(e, p).length, // how many stated, compatible motivators the version serves (not merely "any")
    practicalFit(e, ev, p, t),
    // a restricted diet prefers an independently suitable non-food version of the same core
    p.concerns.dietary === "yes" && usesFood(e) ? -1 : 0,
    -acq,
    // cost only ranks when the owner expressed a spending preference; otherwise cheaper is not "better"
    t.spend === "none" || t.spend === "little" ? -e.costUsd[1] : 0,
  ];
}
export function cmpDesc(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (b[i] ?? 0) - (a[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}
/** Best eligible edition of a core: the edition tuple, then the lowest total cost, then the id. */
export function chooseEdition(
  core: EngineCore,
  evals: { e: EngineEdition; ev: EditionEval }[],
  p: ProfileV2,
  t: TodayV2,
  seed = "",
): { e: EngineEdition; ev: EditionEval; tuple: number[] } {
  const scored = evals.map((x) => ({ ...x, tuple: editionTuple(core, x.e, x.ev, p, t) }));
  // Equal tuples are separated by the seeded hash, NOT by id order: alphabetical ids ("accessible", "gentle", "indoor"...)
  // correlate with the easier versions and would favour them systematically (measured in engine-v2-bias.test.ts).
  scored.sort(
    (a, b) =>
      cmpDesc(a.tuple, b.tuple) ||
      tieHash(seed, a.e.id) - tieHash(seed, b.e.id) ||
      a.e.id.localeCompare(b.e.id),
  );
  return scored[0]!;
}
export function coreTuple(editionTup: number[], coreId: string, h: History): Tuple {
  const novelty = h.done?.includes(coreId) ? 0 : 1;
  const feedback = h.notForUs?.includes(coreId) ? -1 : h.liked?.includes(coreId) ? 1 : 0;
  return [editionTup[0]!, editionTup[1]!, editionTup[2]!, editionTup[3]!, novelty, feedback];
}
export function rankSeed(p: ProfileV2, t: TodayV2, exclude: string[], rotation: number): string {
  return `${profileFingerprint(p)}|${JSON.stringify(t)}|${[...exclude].sort().join(",")}|${rotation}`;
}
export const tieHash = (seed: string, coreId: string) => fnv1a(`${seed}|${coreId}`);

export interface Reason {
  code: string;
  text: string;
  /** the real answer or edition attribute this reason was built from */
  source: string;
}
const INTENTION_TEXT: Record<string, string> = {
  fun_home: "You asked for something fun at home.",
  outdoor_adventure: "You asked for a little outdoor adventure.",
  quick: "You asked for a quick activity.",
  doggy_date: "You asked for a doggy date.",
  learn: "You asked for something new to learn.",
  gentle_slow: "You asked for a gentle, slower experience.",
  weekend_plan: "You asked for something to plan for the weekend.",
};
/** Factual reasons only, at most three, each from a real answer or a real edition attribute. */
export function buildReasons(
  core: EngineCore,
  e: EngineEdition,
  ev: EditionEval,
  p: ProfileV2,
  t: TodayV2,
  h: History,
): Reason[] {
  const r: Reason[] = [];
  if (
    t.intention &&
    t.intention !== "surprise" &&
    intentionScore(core, e, t) === 2 &&
    INTENTION_TEXT[t.intention]
  )
    r.push({ code: "intention", text: INTENTION_TEXT[t.intention]!, source: "today.intention" });
  const en = enjoyedMatches(core, p);
  if (en.length)
    r.push({
      code: "enjoyed",
      text: `You told us your dog enjoys ${ENJOY_LABEL[en[0]!]}.`,
      source: "profile.enjoy",
    });
  const mo = motivatorMatches(e, p);
  if (mo.length)
    r.push({
      code: "motivator",
      text: `It uses ${MOTIVE_LABEL[mo[0]!]}, which you said motivates your dog.`,
      source: "profile.motivators",
    });
  const cap = timeCap(t.time);
  if (cap !== null)
    r.push({
      code: "time",
      text: `It fits your time: up to ${e.durationMin[1]} minutes.`,
      source: "today.time",
    });
  if (t.spend === "none") {
    if (e.costUsd[1] === 0) r.push({ code: "cost", text: "No extra cost.", source: "today.spend" });
    else
      r.push({
        code: "cost",
        text: "Nothing required for it needs to be bought.",
        source: "today.spend",
      });
  }
  if (ev.needs.some((x) => x.kind === "equipment_have"))
    r.push({
      code: "owned_equipment",
      text: "It uses equipment you said you already have.",
      source: "profile.owner.equipment",
    });
  if (t.caregiver === "sitter" && e.sitterOk)
    r.push({
      code: "sitter",
      text: "This version is written for a sitter or caregiver.",
      source: "today.caregiver",
    });
  const ps = t.setting;
  if (ps && (e.setting === ps || e.setting === "either"))
    r.push({
      code: "setting",
      text: ps === "indoor" ? "It works indoors." : "It works outdoors.",
      source: "today.setting",
    });
  if ((p.ability === "gentler" || p.ability === "limited") && e.dogMobility !== "full_only")
    r.push({
      code: "gentle",
      text: "It suits gentler movement, as you told us.",
      source: "profile.ability",
    });
  if (h.liked?.includes(core.id))
    r.push({
      code: "liked",
      text: "You marked this one as a favorite earlier.",
      source: "history.liked",
    });
  if (h.done && !h.done.includes(core.id))
    r.push({ code: "new", text: "It is a new one for you.", source: "history.done" });
  return r.slice(0, 3);
}

export const EQUIP_LABEL: Readonly<Record<string, string>> = {
  low_container: "a shallow rigid container",
  dog_balls: "dog-play balls",
  new_toy: "a new dog toy",
  puzzle_toy: "a commercial dog puzzle toy",
  supportive_harness: "a supportive harness",
  vehicle_restraint: "a vehicle restraint",
  travel_crate: "a travel crate",
  reflective_gear: "reflective accessories",
  tug_toy: "a soft tug toy",
  large_ball: "a large ball",
  duplicate_toy: "a second matching toy",
};
const MOVE_TEXT: Record<string, string> = {
  standing: "This version involves some standing.",
  floor: "This version has you sit or kneel on the floor.",
  brief_walking: "This version involves short stretches of walking.",
  sustained_walking: "This version involves walking at your dog's pace for the whole outing.",
  stairs: "This version involves stairs.",
};
const PRECHECK_TEXT: Record<string, string> = {
  heat_check: "Check the temperature and shade before you start.",
  secure_space_check: "Check that the space is secure before you start.",
  floor_check: "Check the floor is clear and non-slip before you start.",
  weather_check: "Check the weather before you start.",
  materials_check: "Check your leash and gear are in good condition.",
  "row:precheck_safety": "Complete the short safety check listed with this version.",
  "row:owner_ability": "Check the route, seating and surfaces suit you both before you go.",
  fees_not_included: "Entry, parking or booking fees are not included in the activity.",
  "row:precheck_practical": "Confirm the practical details (venue, route, access) before you go.",
};
/** Essential prerequisites shown with a match: structured facts only, never premium text. */
export function buildConditions(ev: EditionEval): string[] {
  const c: string[] = [];
  for (const n of ev.needs) {
    if (n.kind === "car") c.push("A car is needed.");
    if (n.kind === "equipment_acquire") c.push(`You will need ${EQUIP_LABEL[n.key] ?? n.key}.`);
    if (n.kind === "owner_movement" && MOVE_TEXT[n.key]) c.push(MOVE_TEXT[n.key]!);
  }
  for (const k of ev.prechecks) if (PRECHECK_TEXT[k]) c.push(PRECHECK_TEXT[k]!);
  return [...new Set(c)];
}
