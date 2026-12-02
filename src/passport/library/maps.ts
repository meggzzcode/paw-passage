// Reviewed normalization maps (Prompt 09 section 13). Every material string and every clarification string of the source library
// receives an explicit disposition. The maps are ordered keyword rules (generic equipment and question vocabulary, no adventure
// instructions) plus an override table keyed by the string's stable hash. A string no rule or override covers is `unmapped`: the
// edition that uses it is NOT released (pending_verification, with the exact issue recorded), never silently ignored.
import { createHash } from "node:crypto";

export function normText(s: string): string {
  return s.trim().replace(/\s+/g, " ").toLowerCase();
}
/** Stable 10-hex key of a normalized string: lets committed tables and docs refer to a string without quoting it. */
export function textKey(s: string): string {
  return createHash("sha256").update(normText(s)).digest("hex").slice(0, 10);
}

// ----------------------------------------------------------------------------------------------------------------- materials
export type SupplyClass =
  | "household" // ordinary household supply (towel, bowl, chair)
  | "dog_owned" // an item the dog or owner already uses (bed, leash, harness, mat)
  | "reward" // usual food, treat or toy used as the reward
  | "toy" // a familiar or inspected toy
  | "specialist" // equipment that may need buying or must be individually suitable
  | "space" // a floor, surface or room condition
  | "vehicle" // car or vehicle restraint
  | "personal" // familiar activities, people, items the owner chooses
  | "none";
export type EquipmentKey =
  | "low_container"
  | "dog_balls"
  | "new_toy"
  | "puzzle_toy"
  | "supportive_harness"
  | "vehicle_restraint"
  | "travel_crate"
  | "reflective_gear"
  | "tug_toy"
  | "large_ball"
  | "duplicate_toy";
export interface MaterialDisposition {
  cls: SupplyClass;
  existingAcceptable: boolean;
  /** none: nothing to buy; if_not_owned: buy only if the owner has none; necessary: must be obtained. */
  acquisition: "none" | "if_not_owned" | "necessary";
  severity: "safety_critical" | "practical";
  equipKey: EquipmentKey | null;
  /** Clarification key whose answer can make this requirement incompatible (explicit compatibility requirement). */
  compat: string | null;
  /** How it is disclosed to the customer before purchase. */
  disclosure: "none" | "practical_list" | "equipment_line";
  /** What happens when the owner's answer is unknown. */
  unknown: "disclose_only" | "ask_equipment" | "ask_compat" | "precheck";
  rule: string;
}
const P = (
  cls: SupplyClass,
  o: Partial<MaterialDisposition> & { rule: string },
): MaterialDisposition => ({
  cls,
  existingAcceptable: true,
  acquisition: "none",
  severity: "practical",
  equipKey: null,
  compat: null,
  disclosure: "practical_list",
  unknown: "disclose_only",
  ...o,
});
const SPEC = (key: EquipmentKey, rule: string, o: Partial<MaterialDisposition> = {}) =>
  P("specialist", {
    rule,
    equipKey: key,
    acquisition: "if_not_owned",
    severity: "safety_critical",
    disclosure: "equipment_line",
    unknown: "ask_equipment",
    ...o,
  });

type MatRule = [RegExp, (s: string) => MaterialDisposition];
const MATERIAL_RULES: MatRule[] = [
  [/^none$/, () => P("none", { rule: "none", disclosure: "none" })],
  [
    /large (inflatable )?ball/,
    () => SPEC("large_ball", "large-ball", { existingAcceptable: false, acquisition: "necessary" }),
  ],
  [
    /shallow rigid container|open lidless container/,
    () => SPEC("low_container", "low-container", { compat: "chewing" }),
  ],
  [
    /dog-specific balls|dog-play ball/,
    () => SPEC("dog_balls", "dog-balls", { compat: "chewing", acquisition: "if_not_owned" }),
  ],
  [/new toy|pet-shop toy/, () => SPEC("new_toy", "new-toy", { compat: "chewing" })],
  [
    /commercial dog puzzle toy/,
    () => SPEC("puzzle_toy", "puzzle-toy", { compat: "skill:puzzle", acquisition: "if_not_owned" }),
  ],
  [/supportive harness/, () => SPEC("supportive_harness", "supportive-harness")],
  [/vehicle restraint/, () => SPEC("vehicle_restraint", "vehicle-restraint", { compat: "car_ok" })],
  [
    /travel crate/,
    () => SPEC("travel_crate", "travel-crate", { acquisition: "none", compat: "car_ok" }),
  ],
  [
    /reflective accessories/,
    () => SPEC("reflective_gear", "reflective", { severity: "practical", compat: null }),
  ],
  [/soft tug toy/, () => SPEC("tug_toy", "tug-toy", { compat: "chewing" })],
  [
    /second identical|second familiar toy|second toy/,
    () => SPEC("duplicate_toy", "duplicate-toy", { severity: "practical", compat: "chewing" }),
  ],
  [/closed food container/, () => P("household", { rule: "food-container" })],
  [
    /from that time|favorite toy or favorite place|two familiar conditions/,
    () => P("personal", { rule: "personal-familiar", compat: "familiar", unknown: "ask_compat" }),
  ],
  [
    /prescribed diet/,
    () =>
      P("reward", {
        rule: "prescribed-diet",
        severity: "safety_critical",
        compat: "diet",
        unknown: "ask_compat",
      }),
  ],
  [
    /food|ration|meal|treat|reward|portion/,
    () =>
      P("reward", {
        rule: "reward-food",
        severity: "safety_critical",
        compat: "diet",
        unknown: "ask_compat",
      }),
  ],
  [
    /toy|ball|inspected|enrichment|chew|puzzle|objects?$|two or three familiar items/,
    () =>
      P("toy", {
        rule: "familiar-toy",
        severity: "safety_critical",
        compat: "chewing",
        unknown: "ask_compat",
      }),
  ],
  [
    /vehicle|^car$/,
    () => P("vehicle", { rule: "vehicle", compat: "car_ok", unknown: "ask_compat" }),
  ],
  [
    /leash|lead|harness|collar/,
    () =>
      P("dog_owned", { rule: "leash-harness", severity: "safety_critical", unknown: "precheck" }),
  ],
  [/^pen$/, () => P("household", { rule: "writing-pen" })],
  [
    /non-slip (rug|mat|blanket)/,
    () =>
      P("household", { rule: "non-slip-mat", severity: "safety_critical", unknown: "precheck" }),
  ],
  [
    /floor|space|surface|room|garden|rug pad|doorways/,
    () => P("space", { rule: "space", severity: "safety_critical", unknown: "precheck" }),
  ],
  [
    /two (familiar|calm)|familiar (items|activity|people|zones|places|settling)|second familiar adult|owner-approved|items you own|regular equipment/,
    () => P("personal", { rule: "personal-familiar", compat: "familiar", unknown: "ask_compat" }),
  ],
  [
    /t-shirt|cardboard|paper bag/,
    () =>
      P("household", {
        rule: "tearable-fabric-paper",
        severity: "safety_critical",
        compat: "chewing",
        unknown: "ask_compat",
      }),
  ],
  [
    /bed|mat|blanket|towel|bowl|chair|seat|bench|cushion|tray|cup|spoon|bag|pouch|book|notebook|phone|device|thermos|travel mug|music|water|container|stations|usual bowl|computer/,
    () => P("household", { rule: "household" }),
  ],
];
const MATERIAL_OVERRIDES: Record<string, MaterialDisposition> = {};

export function classifyMaterial(raw: string): MaterialDisposition | null {
  const k = textKey(raw);
  const o = MATERIAL_OVERRIDES[k];
  if (o) return o;
  const s = normText(raw);
  for (const [re, f] of MATERIAL_RULES) if (re.test(s)) return f(s);
  return null;
}

// ------------------------------------------------------------------------------------------------------------ clarifications
export const CLARIFY_KEYS = [
  "ability", // dog mobility, stairs, surfaces, comfortable distance
  "vet_ok", // veterinary activity limits
  "diet", // diet, ration, feeding instruction
  "guarding",
  "chewing", // chews, swallows, scavenges, mouths
  "frustration",
  "separation",
  "car_ok",
  "secure_space",
  "crowds",
  "noise",
  "people",
  "dogs",
  "heat",
  "puppy_clear",
  "puppy_vacc",
  "confined",
  "settled", // settled in the home, eating and resting normally (recently adopted dogs)
] as const;
export type ClarifyKey = (typeof CLARIFY_KEYS)[number];

export type ClarifyKind =
  | "quiz_fact" // a profile or clarification fact that decides eligibility (key set)
  | "skill" // an established behaviour the edition requires (skill:<slug>)
  | "equipment" // an equipment question (equip:<key>)
  | "precheck_safety" // owner checks a safety-relevant condition before starting; printed with the edition
  | "precheck_practical" // owner checks a practical condition (venue policy, parking, fees, weather)
  | "owner_ability" // the owner's own mobility or capacity; disclosed, never silently blocks
  | "preference"; // reflective or personalisation prompt: no eligibility effect
export interface ClarifyDisposition {
  kind: ClarifyKind;
  /** ClarifyKey for quiz_fact; `skill:<slug>` for skill; `equip:<key>` for equipment; null otherwise. */
  key: string | null;
  /** Further quiz facts the same question also establishes (a question about food AND activity limits). */
  also: string[];
  severity: "safety_critical" | "practical";
  /** Whether the quiz or clarification screen may ask it (false for prechecks and preferences). */
  ask: boolean;
  /** unknown answer: conditional (edition stays Conditional), precheck (owner confirms at the time), none. */
  unknown: "conditional" | "precheck" | "none";
  /** The customer sees the edition's own wording (always true here; the default key sentence is only a fallback). */
  wording: "edition_text";
  rule: string;
}
const Q = (
  kind: ClarifyKind,
  key: string | null,
  rule: string,
  o: Partial<ClarifyDisposition> = {},
): ClarifyDisposition => ({
  kind,
  key,
  also: [],
  severity: kind === "quiz_fact" || kind === "precheck_safety" ? "safety_critical" : "practical",
  ask: kind === "quiz_fact" || kind === "skill" || kind === "equipment",
  unknown:
    kind === "quiz_fact" || kind === "skill" || kind === "equipment"
      ? "conditional"
      : kind === "preference"
        ? "none"
        : "precheck",
  wording: "edition_text",
  rule,
  ...o,
});

type QRule = [RegExp, () => ClarifyDisposition];
const CLARIFY_RULES: QRule[] = [
  // fees and policy (practical)
  [
    /fees? vary|confirm the fee|policy and fees|policy in writing/,
    () => Q("precheck_practical", null, "fees-policy"),
  ],
  // equipment
  [
    /vehicle restraint|secure your dog in the vehicle/,
    () => Q("equipment", "equip:vehicle_restraint", "equip-vehicle"),
  ],
  [
    /commercial puzzle|this puzzle before|used to your (mobility )?equipment/,
    () => Q("skill", "skill:equipment_familiar", "skill-equipment", { severity: "practical" }),
  ],
  // preferences and prompts (no eligibility effect)
  [
    /^what (did|do|does|kind|contact|is your dog's usual|they)|^which (favorite|game|interaction|local|season|toy and game|activity does|room or window)|^who else|^will a helper|^how much of the day|^what time|^where does your dog (choose|like)|enjoy most|^which food portion|^which food, if any|^what is the approved|^what is your dog's usual|interaction optional|^which (familiar toys|toys|toy|reward|contact|two|search|cards|cues|hard-wearing)/,
    () => Q("preference", null, "preference-prompt"),
  ],
  // dietary and feeding (before vet, before guard)
  [
    /diet|\brations?\b|food portion|approved food|feeding|feed\b|fed\b|usual dinner|fixed feeding|usual meal|usual food (be used|part|as a)|may usual food|may the dog's usual food|part of the daily|part of the usual|prescribed|the food must|about activity or food/,
    () => Q("quiz_fact", "diet", "diet"),
  ],
  // veterinary activity limits and individual advice
  [/vet|shelter|adoption provider/, () => Q("quiz_fact", "vet_ok", "vet-advice")],
  // pain or illness
  [/pain|hurt|illness/, () => Q("quiz_fact", "vet_ok", "pain-illness")],
  // guarding and sharing
  [/guard|share toys|welcome you near their bed/, () => Q("quiz_fact", "guarding", "guarding")],
  // letting go, trade, release (explicit familiar skill)
  [
    /hand over|let go|release|give up a toy|drop a toy|trade toys|for a swap|hand touch|touch your hand/,
    () => Q("skill", "skill:release_or_touch", "skill-release"),
  ],
  [/recall reliable|recall is reliable/, () => Q("skill", "skill:recall", "skill-recall")],
  // chewing, swallowing, scavenging
  [
    /chew|swallow|shred|bite or pull|grab or mouth|grab things|eat or shred|eats? plants|scaveng|snatch|gulping|gagging|non-food|come apart|dig\?|tolerate food on the ground/,
    () => Q("quiz_fact", "chewing", "chewing-swallowing"),
  ],
  // frustration, arousal, settling after play
  [
    /frustrat|overexcited|worked up|set off barking|settle within|relaxed after play|get excited|unsettle|upset your dog|a large object/,
    () => Q("quiz_fact", "frustration", "arousal-frustration"),
  ],
  // separation, accompanying
  [/step into another room/, () => Q("quiz_fact", "separation", "separation")],
  [
    /stay with you for the whole break|calm outside in the evening/,
    () => Q("precheck_practical", null, "accompany-evening"),
  ],
  // car and travel
  [
    /\bcar\b|ride|drive|vehicle|trip length|how long can your dog ride/,
    () => Q("quiz_fact", "car_ok", "car-travel"),
  ],
  // crowds, noise, people, dogs
  [
    /noisy room|neighbours' sounds|noisy events|fireworks|music is comfortable|is music comfortable/,
    () => Q("quiz_fact", "noise", "noise"),
  ],
  [/crowd|sidewalk foot traffic|passing traffic|joggers/, () => Q("quiz_fact", "crowds", "crowds")],
  [/helper been told/, () => Q("precheck_practical", null, "helper-briefed")],
  [
    /strangers|unfamiliar person|new people|both people|around your hands|hand near|know and trust|comfortable around both|helper|second person|second adult|dog likes this|caregiver/,
    () => Q("quiz_fact", "people", "people"),
  ],
  [
    /other dogs|unfamiliar dog|free of dogs or distractions|areas where dogs are kept apart|other (pets|animals)|separate/,
    () => Q("quiz_fact", "dogs", "other-dogs-pets"),
  ],
  [
    /public (outdoor )?(places|spaces)|off-peak|outdoor public|longer outings|new indoor places|quiet green|quiet public|leash near homes|used to the market|resting or sniffing in a quiet/,
    () => Q("quiz_fact", "crowds", "public-comfort"),
  ],
  // secure space and fences
  [
    /fenc|fully secure|already secure|secure for your dog|garden fully|dog-safe room/,
    () => Q("quiz_fact", "secure_space", "secure-space"),
  ],
  // heat and weather
  [
    /shade|cool|forecast|weather|sunny patch|paving shaded|how long does it last|stay outside/,
    () => Q("precheck_safety", "heat", "heat-weather", { ask: false }),
  ],
  [
    /^are stairs or slippery floors difficult/,
    () => Q("quiz_fact", "ability", "dog-comfort-mobility"),
  ],
  [/^was the place/, () => Q("preference", null, "preference-prompt")],
  [
    /settled (and comfortable )?in (the|your) home|explore the room on their own|eating normally|eating, resting and toileting|usually relaxed in their own corner/,
    () => Q("quiz_fact", "settled", "settled-at-home"),
  ],
  // hazards the owner checks before starting
  [
    /clear (patch|space)|square meter|used on the garden|products been used|toxic|hazard|chemical|compost|pond|products have been used|products used|plants or products|de-icer|ice, salt|livestock|grazing|window secure|blind cords|decorations|beds contain|shelves sit|cracks|sharp edges|plants, leaves|garden plants|parasite|tick|chair.*stable|wheels locked|stable chair|surface is stable|floor (clean|is clean|give good traction|non-slip|clear)|non-slip|slippery|traction|stable for your chair/,
    () => Q("precheck_safety", null, "hazard-check"),
  ],
  // dog mobility and comfort
  [
    /longest walk|stairs|mobility|walk comfortably|how far|stand|distance|surface|curb|step over|step out|move comfortably|lie comfortably|reach forward|turn (their )?head|rest comfortably|activity level|limits? on activity|comfortably (go|walk|ride|stay)|manage comfortably|settle on a mat|settle on their|settle at windows|eating normally|eating, resting|settled in the home|settled and comfortable|settled in your home|rest well|explore the room|which floors|floors or rooms|rooms or floors|move between|comfortable (on|doing|walking|playing|holding|resting|in a quiet|with an unfamiliar)|comfortable on this/,
    () => Q("quiz_fact", "ability", "dog-comfort-mobility"),
  ],
  // owner capacity
  [
    /hold the (lead|leash)|your chair|aisles wide|route free of stairs|step-free|wide enough|can you (both )?manage|suit you both|comfortable for you both|comfortable for your dog and you|for you both/,
    () => Q("owner_ability", null, "owner-capacity"),
  ],
  // established skills and familiarity
  [
    /already (know|do|touch|use|like|play|use both)|reliably|recall|which cues|which cards|play happily|like (a|any|at least)|like carrying|enjoy a familiar|enjoy looking|work for|happy to work|take food or toy|come back to|do the two toys|look and feel|have you played|dog like|rest comfortably on a mat|know well|familiar to your dog|helper been told/,
    () => Q("skill", "skill:familiar_activity", "skill-familiar", { severity: "practical" }),
  ],
  [
    /already experiences at home/,
    () => Q("skill", "skill:familiar_activity", "skill-familiar", { severity: "practical" }),
  ],
  [/suitable for your dog today/, () => Q("precheck_practical", null, "today-suitability")],
  // venue, route and practical conditions
  [
    /allow|permit|dog-friendly|welcome|open to dogs|dog-welcoming|quiet|parking|park\b|bench|seat|seating|route|aisle|within|nearby|destination|event|venue|cache|market|trail|shop|boutique|farm|time|place|path|floor|room|window|space|patch|corner|area|spot|yard|garden|outdoor|supervis|calm|street|wood|paved|edge|shopping|exit|season/,
    () => Q("precheck_practical", null, "venue-practical"),
  ],
];
const CLARIFY_OVERRIDES: Record<string, ClarifyDisposition> = {};

export function classifyClarify(raw: string): ClarifyDisposition | null {
  const k = textKey(raw);
  const o = CLARIFY_OVERRIDES[k];
  if (o) return o;
  const s = normText(raw);
  let first: ClarifyDisposition | null = null;
  for (const [re, f] of CLARIFY_RULES) {
    if (!re.test(s)) continue;
    const d = f();
    if (!first) first = d;
    else if (
      first.kind === "quiz_fact" &&
      d.kind === "quiz_fact" &&
      d.key &&
      d.key !== "ability" &&
      d.key !== "settled" &&
      d.key !== first.key &&
      !first.also.includes(d.key)
    )
      first.also.push(d.key);
  }
  return first;
}
