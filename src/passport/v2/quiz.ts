// The five-screen quiz as DATA plus the exact answer-mapping table. The UI renders QUIZ_QUESTIONS; applyQuiz() is driven by the
// same rows, so the table cannot drift from behaviour (a test asserts every option has exactly one mapping row).
// Rules enforced here (Prompt 09 section 12):
//  - the comfort question is one compact grid, three states per dimension (comfortable / uncomfortable / not sure);
//  - "None that I'm aware of" attests only the listed concerns and never touches social comfort;
//  - a preference (enjoy, motivators) never establishes equipment or dietary suitability;
//  - editing replaces, "not sure" clears prior certainty (and the matching clarification), skipping changes nothing;
//  - an explicit incompatible answer in the same submission beats a compatible one.
import { COMFORT_DIMS, emptyProfile } from "./profile.ts";
import type { ProfileV2, TodayV2 } from "./profile.ts";

export type Effect =
  | { op: "set"; path: string; value: string }
  | { op: "add"; path: string; value: string }
  | { op: "clear"; path: string };
export interface QuizOption {
  id: string;
  label: string;
  effects: Effect[];
  hard: string;
  soft: string;
  clarification: string;
  /** multi-select only: selecting it deselects every other option */
  exclusive?: boolean;
}
export interface QuizQuestion {
  id: string;
  screen: 1 | 2 | 3 | 4 | 5;
  title: string;
  kind: "single" | "multi";
  /** the five comfort dimensions render as ONE compact grid, never as five full screens */
  group?: "comfort";
  durable: boolean;
  skipped: string;
  options: QuizOption[];
}

const opt = (
  q: string,
  v: string,
  label: string,
  effects: Effect[],
  hard = "none",
  soft = "none",
  clarification = "none",
  exclusive = false,
): QuizOption => ({
  id: `${q}.${v}`,
  label,
  effects,
  hard,
  soft,
  clarification,
  ...(exclusive ? { exclusive } : {}),
});
const set = (path: string, value: string): Effect => ({ op: "set", path, value });
const add = (path: string, value: string): Effect => ({ op: "add", path, value });

const COMFORT_LABELS: Record<string, string> = {
  familiarIndoor: "Familiar indoor places",
  quietOutdoor: "Quiet outdoor places",
  unfamiliarPeople: "Unfamiliar people",
  unfamiliarDogs: "Unfamiliar dogs at a distance",
  busierPlaces: "Busier places",
};
const COMFORT_HARD: Record<string, string> = {
  familiarIndoor:
    "uncomfortable: indoor-only editions are incompatible; comfortable: satisfies no other condition",
  quietOutdoor:
    "uncomfortable: outdoor editions are incompatible; comfortable: satisfies the quiet-outdoor condition",
  unfamiliarPeople: "satisfies / fails unfamiliar_person_reactive and high people exposure",
  unfamiliarDogs: "satisfies / fails unfamiliar_dog_reactive and high dog exposure",
  busierPlaces: "satisfies / fails crowd_sensitive and high crowd exposure",
};
const comfortQuestions: QuizQuestion[] = COMFORT_DIMS.map((d) => ({
  id: `comfort.${d}`,
  screen: 4 as const,
  title: COMFORT_LABELS[d]!,
  kind: "single" as const,
  group: "comfort" as const,
  durable: true,
  skipped: "unknown: nothing written",
  options: [
    opt(
      `comfort.${d}`,
      "comfortable",
      "Comfortable",
      [set(`comfort.${d}`, "comfortable")],
      COMFORT_HARD[d]!,
      "none",
      "none",
    ),
    opt(
      `comfort.${d}`,
      "uncomfortable",
      "Uncomfortable",
      [set(`comfort.${d}`, "uncomfortable")],
      COMFORT_HARD[d]!,
      "none",
      "none",
    ),
    opt(
      `comfort.${d}`,
      "not_sure",
      "Not sure",
      [set(`comfort.${d}`, "unknown")],
      "clears prior certainty",
      "none",
      "asked only for an edition that needs it",
    ),
  ],
}));

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: "lifeStage",
    screen: 1,
    title: "How old is your dog?",
    kind: "single",
    durable: true,
    skipped:
      "unknown: editions that depend on life stage are conditional (ask), editions listing every stage stay eligible",
    options: [
      opt(
        "lifeStage",
        "puppy",
        "Puppy, under one",
        [set("lifeStage", "puppy")],
        "editions must list puppy; puppy tokens become conditions",
        "none",
        "outdoor clearance when the edition needs it",
      ),
      opt(
        "lifeStage",
        "young_adult",
        "Young adult, about 1 to 4",
        [set("lifeStage", "young_adult")],
        "editions must list young_adult",
      ),
      opt(
        "lifeStage",
        "adult",
        "Adult",
        [set("lifeStage", "adult")],
        "editions must list adult or mature",
      ),
      opt(
        "lifeStage",
        "senior",
        "Senior",
        [set("lifeStage", "senior")],
        "editions must list senior",
      ),
      opt(
        "lifeStage",
        "not_sure",
        "Not sure",
        [set("lifeStage", "unknown")],
        "clears prior certainty",
        "none",
        "one question: how old is your dog",
      ),
    ],
  },
  {
    id: "recent",
    screen: 1,
    title: "Did your dog join you recently?",
    kind: "single",
    durable: true,
    skipped: "unknown: treated as getting to know",
    options: [
      opt(
        "recent",
        "getting_to_know",
        "Yes, we are still getting to know each other",
        [set("recentlyWelcomed", "getting_to_know")],
        "context only: editions flagged recently_adopted_not_settled need their individual facts established (no waiting period, no vet requirement)",
        "recentlyAdoptedOk +1 practical",
        "the edition's missing facts, individually",
      ),
      opt(
        "recent",
        "known_comfortable",
        "Yes, but I know what they enjoy and are comfortable with",
        [set("recentlyWelcomed", "known_comfortable")],
        "clears only the recently-adopted token; confirms NO other safety fact",
        "none",
        "other tokens still apply",
      ),
      opt(
        "recent",
        "not_recent",
        "No",
        [set("recentlyWelcomed", "not_recent")],
        "clears only recently_adopted_not_settled",
      ),
      opt(
        "recent",
        "not_sure",
        "Not sure",
        [set("recentlyWelcomed", "unknown")],
        "as getting_to_know",
        "none",
        "individual facts",
      ),
    ],
  },
  {
    id: "enjoy",
    screen: 2,
    title: "What does your dog enjoy?",
    kind: "multi",
    durable: true,
    skipped: "neutral",
    options: [
      opt(
        "enjoy",
        "sniffing",
        "Sniffing and exploring",
        [add("enjoy", "sniffing")],
        "none (never evidence a food or toy is safe)",
        "matches sniffing, searching",
      ),
      opt(
        "enjoy",
        "toys",
        "Playing with toys",
        [add("enjoy", "toys")],
        "none (not toy safety)",
        "matches toy_play, fetch_chase, tug",
      ),
      opt(
        "enjoy",
        "learning",
        "Learning new things",
        [add("enjoy", "learning")],
        "none",
        "matches learning",
      ),
      opt(
        "enjoy",
        "food_puzzles",
        "Finding food or solving puzzles",
        [add("enjoy", "food_puzzles")],
        "none (not dietary clearance)",
        "matches food_puzzles, searching",
      ),
      opt(
        "enjoy",
        "places",
        "Going somewhere different",
        [add("enjoy", "places")],
        "none",
        "matches outings, exploring, car_rides",
      ),
      opt(
        "enjoy",
        "quiet",
        "Spending quiet time together",
        [add("enjoy", "quiet")],
        "none",
        "matches resting, cuddling",
      ),
      opt(
        "enjoy",
        "unsure",
        "Still figuring that out",
        [set("enjoyUnsure", "true")],
        "none",
        "none",
        "none",
        true,
      ),
    ],
  },
  {
    id: "motivators",
    screen: 3,
    title: "What makes your dog's tail wag?",
    kind: "multi",
    durable: true,
    skipped: "neutral",
    options: [
      opt(
        "motivators",
        "usual_food",
        "Usual food or familiar treats",
        [add("motivators", "usual_food")],
        "none (dietary facts govern; never confirms a food is safe)",
        "rewards food_usual, food_treat (only if no dietary restriction)",
      ),
      opt(
        "motivators",
        "toys",
        "Favorite toys",
        [add("motivators", "toys")],
        "none",
        "rewards toy (only if no chewing concern)",
      ),
      opt(
        "motivators",
        "play_together",
        "Playing together",
        [add("motivators", "play_together")],
        "none",
        "rewards play",
      ),
      opt(
        "motivators",
        "sniffing_exploring",
        "Exploring and sniffing",
        [add("motivators", "sniffing_exploring")],
        "none",
        "rewards exploring, sniffing",
      ),
      opt(
        "motivators",
        "attention",
        "Attention or companionship",
        [add("motivators", "attention")],
        "none",
        "rewards companionship, praise_if_enjoyed",
      ),
      opt(
        "motivators",
        "unsure",
        "It depends / not sure yet",
        [set("motivatorsUnsure", "true")],
        "none",
        "none",
        "none",
        true,
      ),
    ],
  },
  {
    id: "ability",
    screen: 4,
    title: "How much movement suits your dog?",
    kind: "single",
    durable: true,
    skipped: "unknown: editions with dogMobility other than any are conditional (ask)",
    options: [
      opt(
        "ability",
        "full",
        "Comfortable with everyday movement",
        [set("ability", "full")],
        "every dogMobility passes",
      ),
      opt(
        "ability",
        "gentler",
        "Prefers gentler activities",
        [set("ability", "gentler")],
        "excludes dogMobility full_only",
        "prefers minimal physical demand",
      ),
      opt(
        "ability",
        "limited",
        "Needs very limited movement",
        [set("ability", "limited")],
        "only dogMobility any passes (reduced_ok means reduced, not very limited)",
        "prefers calm",
      ),
      opt(
        "ability",
        "not_sure",
        "Not sure",
        [set("ability", "unknown")],
        "clears prior certainty",
        "none",
        "how much movement suits them",
      ),
    ],
  },
  ...comfortQuestions,
  {
    id: "concerns",
    screen: 4,
    title: "Anything we should keep in mind?",
    kind: "multi",
    durable: true,
    skipped: "unknown: editions with the matching tokens are conditional",
    options: [
      opt(
        "concerns",
        "dietary",
        "Food or dietary restrictions",
        [set("concerns.dietary", "yes")],
        "excludes editions that use the ration (food_restricted_no_ration_use) or cannot be food-free; other food use needs the owner's confirmation",
        "prefers foodFreeOk",
      ),
      opt(
        "concerns",
        "chewing",
        "Chewing or swallowing concerns",
        [set("concerns.chewing", "yes")],
        "excludes mouthing_swallowing_risk; toy materials need confirmation",
      ),
      opt(
        "concerns",
        "guarding",
        "Toy or food guarding",
        [set("concerns.guarding", "yes")],
        "excludes resource_guarding",
      ),
      opt(
        "concerns",
        "health",
        "Mobility or health restrictions",
        [set("concerns.health", "yes")],
        "excludes pain_or_illness_without_vet_advice unless vet advice is confirmed; mobility_limited_full_only",
        "none",
        "has your vet said gentle activities are fine",
      ),
      opt(
        "concerns",
        "sensitivity",
        "Sensitivity to unfamiliar places, sounds or crowds",
        [
          set("concerns.noiseSensitive", "yes"),
          set("concerns.newPlacesSensitive", "yes"),
          set("comfort.busierPlaces", "uncomfortable"),
        ],
        "excludes noise_sensitive, crowd_sensitive and high noise or crowd exposure",
      ),
      opt(
        "concerns",
        "none",
        "None that I'm aware of",
        [],
        "owner-attested absence of the SIX LISTED concerns only; never sets social comfort or any comfort field",
        "none",
        "none",
        true,
      ),
      opt(
        "concerns",
        "not_sure",
        "Not sure",
        [],
        "all six concern facts cleared to unknown",
        "none",
        "asked per edition, minimum",
        true,
      ),
    ],
  },
  {
    id: "intention",
    screen: 5,
    title: "What are you in the mood for today?",
    kind: "single",
    durable: false,
    skipped: "no intention bonus",
    options: [
      opt(
        "intention",
        "fun_home",
        "Something fun at home",
        [set("today.intention", "fun_home")],
        "none",
        "indoor +2, either +1",
      ),
      opt(
        "intention",
        "outdoor_adventure",
        "A little outdoor adventure",
        [set("today.intention", "outdoor_adventure")],
        "none",
        "outdoor or venue +2, either +1",
      ),
      opt(
        "intention",
        "quick",
        "A quick activity together",
        [set("today.intention", "quick")],
        "none",
        "upper duration <= 25 +2, <= 40 +1",
      ),
      opt(
        "intention",
        "doggy_date",
        "A doggy date",
        [set("today.intention", "doggy_date")],
        "none",
        "Little Dates Together or date +2",
      ),
      opt(
        "intention",
        "learn",
        "Something new to learn",
        [set("today.intention", "learn")],
        "none",
        "learning +2, enjoyed learning +1",
      ),
      opt(
        "intention",
        "gentle_slow",
        "A gentle, slower experience",
        [set("today.intention", "gentle_slow")],
        "none",
        "calm and minimal +2",
      ),
      opt(
        "intention",
        "weekend_plan",
        "Something to plan for the weekend",
        [set("today.intention", "weekend_plan")],
        "no weather requirement is applied (a future idea)",
        "long, planning or celebration +2",
      ),
      opt(
        "intention",
        "surprise",
        "Surprise us",
        [set("today.intention", "surprise")],
        "none",
        "no bonus",
      ),
    ],
  },
  {
    id: "time",
    screen: 5,
    title: "How much time do you have?",
    kind: "single",
    durable: false,
    skipped: "no cap",
    options: [
      opt(
        "time",
        "lt15",
        "Under 15 minutes",
        [set("today.time", "lt15")],
        "strict: the edition's UPPER expected duration must be <= 15 (relaxable)",
      ),
      opt(
        "time",
        "15_30",
        "15 to 30 minutes",
        [set("today.time", "15_30")],
        "strict: upper duration <= 30 (relaxable)",
      ),
      opt(
        "time",
        "30_60",
        "30 to 60 minutes",
        [set("today.time", "30_60")],
        "strict: upper duration <= 60 (relaxable)",
      ),
      opt("time", "long", "Longer", [set("today.time", "long")], "no cap"),
      opt("time", "flexible", "Flexible", [set("today.time", "flexible")], "no cap"),
    ],
  },
  {
    id: "spend",
    screen: 5,
    title: "Is there a budget for today?",
    kind: "single",
    durable: false,
    skipped: "no cap",
    options: [
      opt(
        "spend",
        "none",
        "No extra cost",
        [set("today.spend", "none")],
        "excludes editions with a mandatory cost or equipment still to be acquired; owned equipment never counts (relaxable)",
      ),
      opt(
        "spend",
        "little",
        "A little",
        [set("today.spend", "little")],
        "strict: upper cost <= 20 (relaxable)",
      ),
      opt("spend", "special", "Something special", [set("today.spend", "special")], "no cap"),
      opt("spend", "flexible", "Flexible", [set("today.spend", "flexible")], "no cap"),
    ],
  },
  {
    id: "transport",
    screen: 5,
    title: "How are you getting around?",
    kind: "single",
    durable: false,
    skipped: "no filter",
    options: [
      opt(
        "transport",
        "home_walk",
        "Home or walking",
        [set("today.transport", "home_walk")],
        "excludes car_required (relaxable); optional_car stays",
      ),
      opt(
        "transport",
        "car",
        "Car",
        [set("today.transport", "car")],
        "satisfies a car requirement for today",
      ),
      opt("transport", "flexible", "Flexible", [set("today.transport", "flexible")], "none"),
    ],
  },
  {
    id: "caregiver",
    screen: 5,
    title: "Who is doing this?",
    kind: "single",
    durable: false,
    skipped: "the owner is assumed",
    options: [
      opt("caregiver", "owner", "Me", [set("today.caregiver", "owner")]),
      opt(
        "caregiver",
        "sitter",
        "A sitter or caregiver",
        [set("today.caregiver", "sitter")],
        "excludes every edition not written for a sitter (sitterOk false)",
      ),
    ],
  },
];

export interface QuizRow {
  screen: number;
  question: string;
  optionId: string;
  label: string;
  stored: string;
  kind: "D" | "T";
  hard: string;
  soft: string;
  unknown: string;
  clarification: string;
}
const effText = (e: Effect) =>
  e.op === "clear" ? `clear ${e.path}` : `${e.op} ${e.path}=${e.value}`;
/** The exact answer-mapping table, derived from the same rows the UI renders. */
export const QUIZ_MAPPING: QuizRow[] = QUIZ_QUESTIONS.flatMap((q) =>
  q.options.map((o) => ({
    screen: q.screen,
    question: q.id,
    optionId: o.id,
    label: o.label,
    stored: o.effects.length
      ? o.effects.map(effText).join("; ")
      : o.id === "concerns.none"
        ? "concerns.* = no (six listed, see rule)"
        : "concerns.* = unknown (six listed)",
    kind: q.durable ? ("D" as const) : ("T" as const),
    hard: o.hard,
    soft: o.soft,
    unknown: q.skipped,
    clarification: o.clarification,
  })),
);

/** Fact key (updated map) and clarification keys cleared when a fact changes. */
const CLEARS: Record<string, string[]> = {
  lifeStage: ["puppy_clear", "puppy_vacc"],
  ability: ["ability"],
  "concerns.dietary": ["diet", "diet_use"],
  "concerns.chewing": ["chewing", "toy_use"],
  "concerns.guarding": ["guarding"],
  "concerns.health": ["vet_ok"],
  "concerns.noiseSensitive": ["noise"],
  "concerns.heatVulnerable": ["heat"],
  "comfort.unfamiliarPeople": ["people"],
  "comfort.unfamiliarDogs": ["dogs"],
  "comfort.busierPlaces": ["crowds"],
  recentlyWelcomed: ["settled"],
};
const FACT_KEY: Record<string, string> = {
  lifeStage: "life_stage",
  ability: "ability",
  "concerns.dietary": "diet",
  "concerns.chewing": "chewing",
  "concerns.guarding": "guarding",
  "concerns.health": "vet_ok",
  "concerns.noiseSensitive": "noise",
  "concerns.heatVulnerable": "heat",
  "comfort.unfamiliarPeople": "people",
  "comfort.unfamiliarDogs": "dogs",
  "comfort.busierPlaces": "crowds",
  recentlyWelcomed: "recentlyWelcomed",
};
function getPath(o: Record<string, unknown>, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>((a, k) => (a as Record<string, unknown> | undefined)?.[k], o);
}
function setPath(o: Record<string, unknown>, path: string, v: unknown): void {
  const ks = path.split(".");
  let cur = o;
  for (let i = 0; i < ks.length - 1; i++) cur = cur[ks[i]!] as Record<string, unknown>;
  cur[ks[ks.length - 1]!] = v;
}
/** Set one durable fact. A change clears the mapped clarification (no stale contradictory fact stays active). */
function setFact(p: ProfileV2, path: string, value: string, now: number): void {
  const prev = getPath(p as unknown as Record<string, unknown>, path);
  setPath(p as unknown as Record<string, unknown>, path, value);
  if (prev !== value) {
    for (const c of CLEARS[path] ?? []) {
      delete p.clarifications[c];
      delete p.updated[c];
    }
    const fk = FACT_KEY[path];
    if (fk) p.updated[fk] = now;
  }
}

const SIX = [
  "dietary",
  "chewing",
  "guarding",
  "health",
  "noiseSensitive",
  "newPlacesSensitive",
] as const;
export type QuizSelections = Partial<Record<string, string[]>>;
export interface QuizResult {
  profile: ProfileV2;
  today: TodayV2;
}

/** Apply a submission. `selections` maps a question id to the selected option ids; an absent (skipped) question changes nothing. */
export function applyQuiz(
  profile: ProfileV2,
  today: TodayV2,
  selections: QuizSelections,
  now: number,
  name?: string,
): QuizResult {
  const p: ProfileV2 = JSON.parse(JSON.stringify(profile));
  const t: TodayV2 = { ...today };
  if (name !== undefined) {
    const n = name.trim().slice(0, 60);
    if (n) p.name = n;
    else delete p.name;
  }
  const byQ = new Map(QUIZ_QUESTIONS.map((q) => [q.id, q]));
  const applyEffects = (effects: Effect[]) => {
    for (const e of effects) {
      if (e.op === "set" && e.path.startsWith("today.")) {
        (t as Record<string, unknown>)[e.path.slice(6)] = e.value;
      } else if (e.op === "set" && (e.path === "enjoyUnsure" || e.path === "motivatorsUnsure")) {
        (p as unknown as Record<string, unknown>)[e.path] = e.value === "true";
      } else if (e.op === "set") {
        setFact(p, e.path, e.value, now);
      }
    }
  };
  // comfort grid first, so an explicit sensitivity answer in the same submission wins over a compatible grid answer
  const order = [...Object.keys(selections)].sort(
    (a, b) => Number(a === "concerns") - Number(b === "concerns"),
  );
  for (const qid of order) {
    const q = byQ.get(qid);
    const sel = (selections[qid] ?? []).filter((id) => q?.options.some((o) => o.id === id));
    if (!q || sel.length === 0) continue; // unknown question or skipped: nothing changes
    if (qid === "enjoy" || qid === "motivators") {
      const key = qid as "enjoy" | "motivators";
      const unsureKey = key === "enjoy" ? "enjoyUnsure" : "motivatorsUnsure";
      const unsureId = `${qid}.unsure`;
      if (sel.includes(unsureId)) {
        p[key] = [];
        p[unsureKey] = true;
      } else {
        const values = sel.map((id) => id.slice(qid.length + 1));
        p[key] = [...new Set(values)] as never;
        p[unsureKey] = false;
      }
      p.updated[qid] = now;
      continue;
    }
    if (qid === "concerns") {
      const selected = new Set(sel.map((id) => id.slice("concerns.".length)));
      const hadSensitivity =
        p.concerns.noiseSensitive === "yes" && p.concerns.newPlacesSensitive === "yes";
      if (selected.has("not_sure")) {
        for (const k of SIX) setFact(p, `concerns.${k}`, "unknown", now);
      } else if (selected.has("none")) {
        for (const k of SIX) setFact(p, `concerns.${k}`, "no", now);
      } else {
        for (const k of SIX) {
          const chosen =
            selected.has(k) ||
            (selected.has("sensitivity") && (k === "noiseSensitive" || k === "newPlacesSensitive"));
          if (chosen) setFact(p, `concerns.${k}`, "yes", now);
          else if (p.concerns[k] === "yes") setFact(p, `concerns.${k}`, "unknown", now); // unselected: certainty cleared, never "no"
        }
        if (selected.has("sensitivity"))
          applyEffects(q.options.find((o) => o.id === "concerns.sensitivity")!.effects);
        else if (
          hadSensitivity &&
          p.comfort.busierPlaces === "uncomfortable" &&
          selections["comfort.busierPlaces"] === undefined
        )
          setFact(p, "comfort.busierPlaces", "unknown", now);
      }
      continue;
    }
    const o = q.options.find((x) => x.id === sel[0])!;
    applyEffects(o.effects);
  }
  return { profile: p, today: t };
}

export { emptyProfile };
