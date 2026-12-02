// Clarification keys, canonical question copy and freshness rules (Prompt 09 sections 13 and 14).
// Answers are stored as suitability ("compatible" / "incompatible"), so one canonical wording per key is enough and the
// polarity of an edition's own question text never matters. Copy here is engine-authored, not library text.
import type { ProfileV2, TodayV2 } from "./profile.ts";

export const DAY_MS = 86_400_000;
/** Never more than this many questions on one screen, and never more than this many clarification screens in a row. */
export const MAX_QUESTIONS_PER_SCREEN = 2;
export const MAX_CLARIFY_SCREENS = 2;

export type FactClass =
  | "durable" // stays until edited
  | "restriction" // an individual restriction or ability: an incompatible answer stands until edited; a compatible one expires
  | "state" // changes quickly (puppy clearance, settling in): a compatible answer expires fast
  | "activity" // confirms one activity (scoped to an edition): short life, never reused for another
  | "temporary"; // today's circumstance: never persisted (TodayV2)

export interface Policy {
  cls: FactClass;
  /** days a COMPATIBLE answer stays usable; null = no expiry. Incompatible answers never expire silently. */
  ttlDays: number | null;
}
const P = (cls: FactClass, ttlDays: number | null): Policy => ({ cls, ttlDays });

export const FRESHNESS: Readonly<Record<string, Policy>> = {
  life_stage: P("state", 120), // a puppy answer goes stale as the dog grows; other stages are re-checked yearly
  recentlyWelcomed: P("state", 60),
  ability: P("restriction", 180),
  hasCar: P("restriction", 180),
  fees: P("activity", 14),
  car_available: P("temporary", 0),
  diet: P("restriction", 180),
  vet_ok: P("restriction", 180),
  chewing: P("durable", null),
  guarding: P("durable", null),
  people: P("durable", null),
  dogs: P("durable", null),
  crowds: P("durable", null),
  noise: P("durable", null),
  frustration: P("durable", null),
  separation: P("durable", null),
  car_ok: P("durable", null),
  confined: P("durable", null),
  heat: P("durable", null),
  puppy_clear: P("state", 30),
  puppy_vacc: P("state", 30),
  settled: P("state", 30),
  secure_space: P("activity", 14),
  diet_use: P("activity", 14),
  toy_use: P("activity", 14),
};
export function policyFor(key: string): Policy {
  if (key.startsWith("skill:")) return P("restriction", 180);
  if (key.startsWith("equip:")) return P("restriction", 180);
  if (key.startsWith("owner_")) return P("restriction", 365);
  return FRESHNESS[key] ?? P("restriction", 180); // an unknown key fails toward re-asking
}

/** Whether a stored answer may still be used. Incompatible answers are never expired by time (safe direction). */
export function isUsable(
  key: string,
  answer: "compatible" | "incompatible",
  at: number | undefined,
  now: number,
  scope: string | undefined,
  scopeIds: readonly string[],
): boolean {
  const pol = policyFor(key);
  if (pol.cls === "temporary") return false; // never reused from storage
  if (pol.cls === "activity" && (!scope || !scopeIds.includes(scope))) return false;
  if (answer === "incompatible") return pol.cls !== "activity" || scopeIds.includes(scope ?? "");
  if (pol.ttlDays === null || at === undefined) return true;
  return now - at <= pol.ttlDays * DAY_MS;
}

export interface ClarifyCopy {
  question: string;
  /** option labels in UI order; "Not sure" is always offered and leaves the fact unknown */
  options: { value: string; label: string }[];
}
const YN = (yes: string, no: string) => [
  { value: "compatible", label: yes },
  { value: "incompatible", label: no },
  { value: "not_sure", label: "Not sure" },
];
export const CLARIFY_COPY: Readonly<Record<string, ClarifyCopy>> = {
  life_stage: {
    question: "How old is your dog?",
    options: [
      { value: "puppy", label: "Puppy, under one" },
      { value: "young_adult", label: "Young adult, about 1 to 4" },
      { value: "adult", label: "Adult" },
      { value: "senior", label: "Senior" },
    ],
  },
  ability: {
    question: "How much movement suits your dog?",
    options: [
      { value: "full", label: "Everyday movement is fine" },
      { value: "gentler", label: "Gentler activities" },
      { value: "limited", label: "Very limited movement" },
      { value: "not_sure", label: "Not sure" },
    ],
  },
  owner_sustained_walking: {
    question: "Can you walk comfortably at your dog's pace for the length of this outing?",
    options: YN("Yes", "No"),
  },
  owner_walking: {
    question: "Can you walk comfortably at your dog's pace for the length of this outing?",
    options: YN("Yes", "No"),
  },
  owner_brief_walking: {
    question: "Are short stretches of walking comfortable for you?",
    options: YN("Yes", "No"),
  },
  owner_standing: {
    question: "Is standing for a while comfortable for you?",
    options: YN("Yes", "No"),
  },
  owner_floor: {
    question: "Is sitting or kneeling on the floor comfortable for you?",
    options: YN("Yes", "No"),
  },
  owner_stairs: { question: "Are stairs comfortable for you?", options: YN("Yes", "No") },
  fees: {
    question: "Is there no entry, parking or booking fee?",
    options: YN("Yes, no fee", "No, there is a fee"),
  },
  car_available: { question: "Can you use a car today?", options: YN("Yes", "No") },
  diet: {
    question: "Can part of your dog's usual food be used for this?",
    options: YN("Yes", "No"),
  },
  diet_use: {
    question: "Is the usual food or ration fine to use for this activity?",
    options: YN("Yes", "No"),
  },
  toy_use: {
    question: "Is a familiar, inspected toy fine for your dog?",
    options: YN("Yes", "No"),
  },
  chewing: {
    question: "Does your dog tend to chew or swallow things they should not?",
    options: [
      { value: "incompatible", label: "Yes" },
      { value: "compatible", label: "No" },
      { value: "not_sure", label: "Not sure" },
    ],
  },
  guarding: {
    question: "Does your dog guard toys, food or a favorite spot?",
    options: [
      { value: "incompatible", label: "Yes" },
      { value: "compatible", label: "No" },
      { value: "not_sure", label: "Not sure" },
    ],
  },
  people: { question: "Is your dog comfortable meeting new people?", options: YN("Yes", "No") },
  dogs: {
    question: "Is your dog comfortable around unfamiliar dogs at a distance?",
    options: YN("Yes", "No"),
  },
  crowds: { question: "Is your dog comfortable in busier places?", options: YN("Yes", "No") },
  noise: { question: "Is your dog comfortable with everyday noise?", options: YN("Yes", "No") },
  vet_ok: {
    question: "Has your vet said gentle activities like this are fine?",
    options: YN("Yes", "No"),
  },
  frustration: {
    question: "Does your dog settle easily after exciting play?",
    options: YN("Yes", "No"),
  },
  separation: {
    question: "Is your dog fine when you step into another room?",
    options: YN("Yes", "No"),
  },
  car_ok: { question: "Is your dog comfortable riding in the car?", options: YN("Yes", "No") },
  secure_space: { question: "Is the space you would use fully secure?", options: YN("Yes", "No") },
  puppy_clear: {
    question: "Has your vet cleared your puppy for outdoor places?",
    options: YN("Yes", "No"),
  },
  puppy_vacc: {
    question: "Is your puppy's vaccination series complete as your vet advises?",
    options: YN("Yes", "No"),
  },
  confined: {
    question: "Is your dog comfortable being kept in a small space for a while?",
    options: YN("Yes", "No"),
  },
  settled: {
    question: "Is your dog settled at home, eating and resting normally?",
    options: YN("Yes", "No"),
  },
  heat: { question: "Is your dog fine in warm weather?", options: YN("Yes", "No") },
};
export function copyFor(key: string): ClarifyCopy {
  if (CLARIFY_COPY[key]) return CLARIFY_COPY[key];
  if (key.startsWith("skill:"))
    return { question: "Does your dog already do this reliably?", options: YN("Yes", "No") };
  if (key.startsWith("equip:"))
    return {
      question: "Do you already have the suitable equipment for this?",
      options: YN("Yes", "No"),
    };
  return { question: "Is this suitable for your dog?", options: YN("Yes", "No") };
}

/** Profile-backed asks write the profile field; every other key writes a clarification entry. */
const PROFILE_BACKED = new Set(["life_stage", "ability"]);
/** Where an answer is written. Today's car availability is a temporary circumstance (TodayV2), never stored in the profile. */
export const ASK_TARGET = (key: string): "profile" | "today" =>
  key === "car_available" ? "today" : "profile";
/** Today's temporary answer to an ask (car availability). Pure. */
export function answerTodayAsk(today: TodayV2, key: string, answer: string): TodayV2 {
  if (key === "car_available" && answer === "compatible") return { ...today, transport: "car" };
  if (key === "car_available" && answer === "incompatible")
    return { ...today, transport: "home_walk" };
  if (key === "car_available") {
    const { transport: _t, ...rest } = today;
    return rest;
  }
  return today;
}

/** Record the owner's answer to one ask. "not_sure" clears prior certainty (never writes a guess). Pure: returns a new profile. */
export function answerAsk(
  profile: ProfileV2,
  key: string,
  answer: string,
  now: number,
  scope?: string,
): ProfileV2 {
  const p: ProfileV2 = JSON.parse(JSON.stringify(profile));
  if (PROFILE_BACKED.has(key)) {
    const unknown = answer === "not_sure";
    if (key === "life_stage")
      p.lifeStage = unknown ? "unknown" : (answer as ProfileV2["lifeStage"]);
    else if (key === "ability") p.ability = unknown ? "unknown" : (answer as ProfileV2["ability"]);
    p.updated[key === "life_stage" ? "lifeStage" : key] = now;
    return p;
  }
  if (key.startsWith("owner_")) {
    const mk = (
      key === "owner_walking" ? "sustained_walking" : key.slice(6)
    ) as keyof ProfileV2["owner"]["movement"];
    if (mk in p.owner.movement) {
      p.owner.movement[mk] =
        answer === "compatible" ? "yes" : answer === "incompatible" ? "no" : "unknown";
      p.updated[`owner_${mk}`] = now;
    }
    return p;
  }
  if (key.startsWith("equip:")) {
    const ek = key.slice(6) as keyof ProfileV2["owner"]["equipment"];
    if (answer === "not_sure") delete p.owner.equipment[ek];
    else if (answer === "compatible" || answer === "incompatible")
      p.owner.equipment[ek] = answer === "compatible" ? "have" : "none";
    p.updated[key] = now;
    return p;
  }
  if (key.startsWith("skill:")) {
    const slug = key.slice(6);
    if (answer === "not_sure") {
      delete p.skills[slug];
      delete p.updated[key];
    } else if (answer === "compatible" || answer === "incompatible") {
      p.skills[slug] = answer === "compatible" ? "yes" : "no";
      p.updated[key] = now;
    }
    return p;
  }
  if (answer === "not_sure") {
    delete p.clarifications[key];
    delete p.updated[key];
    return p;
  }
  if (answer !== "compatible" && answer !== "incompatible") return p; // ignore an invalid value, never guess
  p.clarifications[key] = {
    a: answer,
    at: now,
    ...(policyFor(key).cls === "activity" && scope ? { scope } : {}),
  };
  p.updated[key] = now;
  return p;
}
