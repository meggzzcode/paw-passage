// Quiz state for the five-screen quiz (Prompt 09 section 12). Pure functions over the engine's QUIZ_QUESTIONS: the screen
// renders the same rows applyQuiz() consumes, so what is shown and what is stored cannot drift.
//  - screens 1 to 4 are durable facts about the dog; screen 5 is today's circumstances only (never written to the profile);
//  - the comfort question is ONE compact grid on screen 4 (five dimensions x comfortable / uncomfortable / not sure);
//  - an unanswered question changes nothing (skipping leaves it unknown); "None that I'm aware of" and "Not sure" are exclusive.
import {
  QUIZ_QUESTIONS,
  applyQuiz,
  type QuizQuestion,
  type QuizSelections,
} from "@/passport/v2/quiz";
import { COMFORT_DIMS, emptyProfile, type ProfileV2, type TodayV2 } from "@/passport/v2/profile";

export type QuizAnswers = { name: string; selections: QuizSelections };
export const QUIZ_STEPS = [1, 2, 3, 4, 5] as const;
export type QuizStep = (typeof QUIZ_STEPS)[number];

export const SCREEN_TITLES: Record<QuizStep, string> = {
  1: "About your dog",
  2: "What they enjoy",
  3: "What motivates them",
  4: "Comfort and abilities",
  5: "Today",
};
export const SCREEN_HELP: Record<QuizStep, string> = {
  1: "Everything here is optional. Skip anything you would rather not answer.",
  2: "Pick everything that fits, or say you are still figuring it out.",
  3: "This only helps us pick something they will like. It never says a treat or toy is safe.",
  4: "Anything you leave blank stays unknown to us. We never assume a dog is comfortable.",
  5: "These are for today only. They are not saved to your dog's profile.",
};

export const emptyAnswers = (): QuizAnswers => ({ name: "", selections: {} });

export const questionsFor = (step: QuizStep): QuizQuestion[] =>
  QUIZ_QUESTIONS.filter((q) => q.screen === step && !q.group);
export const comfortQuestions = (): QuizQuestion[] =>
  QUIZ_QUESTIONS.filter((q) => q.group === "comfort");
const byId = new Map(QUIZ_QUESTIONS.map((q) => [q.id, q]));

/** Select (or, for a single choice already selected, unselect) one option. Exclusive options clear the others. */
export function choose(a: QuizAnswers, questionId: string, optionId: string): QuizAnswers {
  const q = byId.get(questionId);
  const o = q?.options.find((x) => x.id === optionId);
  if (!q || !o) return a;
  const cur = a.selections[questionId] ?? [];
  let next: string[];
  if (q.kind === "single") next = cur[0] === optionId ? [] : [optionId];
  else if (cur.includes(optionId)) next = cur.filter((x) => x !== optionId);
  else if (o.exclusive) next = [optionId];
  else next = [...cur.filter((x) => !q.options.find((y) => y.id === x)?.exclusive), optionId];
  const selections = { ...a.selections };
  if (next.length === 0) delete selections[questionId];
  else selections[questionId] = next;
  return { ...a, selections };
}

/** True when the visitor answered at least one thing on a screen (used only to label the primary button; nothing is required). */
export function answeredOn(a: QuizAnswers, step: QuizStep): boolean {
  const ids = [...questionsFor(step), ...(step === 4 ? comfortQuestions() : [])].map((q) => q.id);
  return (
    ids.some((id) => (a.selections[id]?.length ?? 0) > 0) || (step === 1 && a.name.trim() !== "")
  );
}
/** Skipping a screen clears this screen's draft answers so "skip" never leaves something half-set. */
export function skipScreen(a: QuizAnswers, step: QuizStep): QuizAnswers {
  const ids = new Set(
    [...questionsFor(step), ...(step === 4 ? comfortQuestions() : [])].map((q) => q.id),
  );
  const selections = Object.fromEntries(Object.entries(a.selections).filter(([k]) => !ids.has(k)));
  return { name: step === 1 ? "" : a.name, selections };
}

export function compile(
  a: QuizAnswers,
  base: ProfileV2 = emptyProfile(),
  baseToday: TodayV2 = {},
  now: number = Date.now(),
): { profile: ProfileV2; today: TodayV2 } {
  return applyQuiz(base, baseToday, a.selections, now, a.name);
}

const RECENT_ID: Record<string, string> = {
  getting_to_know: "recent.getting_to_know",
  known_comfortable: "recent.known_comfortable",
  not_recent: "recent.not_recent",
};
/** Rebuild answers from a stored draft so "Edit our answers" shows what was chosen. Unknown stays unselected. */
export function answersFromProfile(p: ProfileV2, t: TodayV2 = {}): QuizAnswers {
  const s: QuizSelections = {};
  if (p.lifeStage !== "unknown") s["lifeStage"] = [`lifeStage.${p.lifeStage}`];
  if (RECENT_ID[p.recentlyWelcomed]) s["recent"] = [RECENT_ID[p.recentlyWelcomed]!];
  if (p.enjoyUnsure) s["enjoy"] = ["enjoy.unsure"];
  else if (p.enjoy.length) s["enjoy"] = p.enjoy.map((v) => `enjoy.${v}`);
  if (p.motivatorsUnsure) s["motivators"] = ["motivators.unsure"];
  else if (p.motivators.length) s["motivators"] = p.motivators.map((v) => `motivators.${v}`);
  if (p.ability !== "unknown") s["ability"] = [`ability.${p.ability}`];
  const six = ["dietary", "chewing", "guarding", "health"] as const;
  const picked: string[] = six.filter((k) => p.concerns[k] === "yes").map((k) => `concerns.${k}`);
  if (p.concerns.noiseSensitive === "yes" && p.concerns.newPlacesSensitive === "yes")
    picked.push("concerns.sensitivity");
  if (picked.length) s["concerns"] = picked;
  else if (
    ([...six, "noiseSensitive", "newPlacesSensitive"] as const).every((k) => p.concerns[k] === "no")
  )
    s["concerns"] = ["concerns.none"];
  for (const d of COMFORT_DIMS) {
    const v = p.comfort[d];
    if (v !== "unknown") s[`comfort.${d}`] = [`comfort.${d}.${v}`];
  }
  const tv = (q: string, v: string | undefined) => {
    if (v) s[q] = [`${q}.${v}`];
  };
  tv("intention", t.intention);
  tv("time", t.time);
  tv("spend", t.spend);
  tv("transport", t.transport);
  tv("caregiver", t.caregiver);
  return { name: p.name ?? "", selections: s };
}
