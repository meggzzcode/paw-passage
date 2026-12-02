// Pure logic for the paid Explore screen and the adventure version list. Runs the v2 engine against the engine facts the entitled
// endpoint returns (no instructions). Nothing here reads storage; callers pass the profile, today's mood and the Save.
import { members, type Save } from "@/passport/progress";
import { evaluateEdition, type EditionEval } from "@/passport/v2/eligibility";
import type { EngineCore, EngineEdition, EngineLibrary } from "@/passport/v2/library";
import type { History } from "@/passport/v2/rank";
import { chooseEdition } from "@/passport/v2/rank";
import { recommend, type RecommendResult } from "@/passport/v2/recommend";
import type { ProfileV2, TodayV2 } from "@/passport/v2/profile";
import { costLabel, minutesLabel, prepLabel, settingLabel } from "./wording";

export const MOODS: readonly { id: NonNullable<TodayV2["intention"]>; label: string }[] = [
  { id: "fun_home", label: "Something fun at home" },
  { id: "outdoor_adventure", label: "A little outdoor adventure" },
  { id: "quick", label: "A quick activity" },
  { id: "doggy_date", label: "A doggy date" },
  { id: "learn", label: "Something new to learn" },
  { id: "gentle_slow", label: "A gentle, slower day" },
  { id: "weekend_plan", label: "Something to plan for the weekend" },
  { id: "surprise", label: "Surprise us" },
];

/** What the engine may use from the Save: real synchronized data only (done, saved, favorites, feedback). */
export function historyFromSave(save: Save): History {
  const done = members(save.done);
  const saved = [...new Set([...members(save.saved), ...members(save.favorites)])];
  const liked = Object.entries(save.feedback)
    .filter(([, f]) => f.value === "liked")
    .map(([id]) => id);
  const notForUs = Object.entries(save.feedback)
    .filter(([, f]) => f.value === "not-for-us")
    .map(([id]) => id);
  return { done, saved, liked, notForUs };
}

export function pickForToday(
  engine: EngineLibrary,
  profile: ProfileV2,
  today: TodayV2,
  save: Save,
  opts: { exclude?: string[]; rotation?: number; now?: number } = {},
): RecommendResult {
  return recommend(engine, {
    profile,
    today,
    now: opts.now ?? Date.now(),
    history: historyFromSave(save),
    exclude: opts.exclude ?? [],
    rotation: opts.rotation ?? 0,
  });
}

export type PracticalFacts = {
  duration: string;
  setting: string;
  cost: string;
  preparation: string;
};
export function practicalOf(e: EngineEdition): PracticalFacts {
  return {
    duration: minutesLabel(e.durationMin),
    setting: settingLabel(e.setting),
    cost: costLabel(e.costUsd),
    preparation: prepLabel(e.prepMin),
  };
}

export type VersionOption = {
  editionId: string;
  name: string;
  verdict: EditionEval["verdict"];
  ask: string[];
  facts: PracticalFacts;
  edition: EngineEdition;
};
export type VersionList = {
  /** ok: at least one fully compatible version; check: only versions that need a quick question first; none: no suitable version */
  state: "ok" | "check" | "none";
  best: string | null;
  options: VersionOption[];
  evals: Map<string, EditionEval>;
};

/** Compatible versions of one adventure for this dog today, best first. Incompatible versions are never listed. */
export function versionsFor(
  core: EngineCore,
  profile: ProfileV2,
  today: TodayV2,
  now: number = Date.now(),
): VersionList {
  const input = { profile, today, now };
  const evals = core.editions.map((e) => ({ e, ev: evaluateEdition(e, core, input) }));
  const map = new Map(evals.map((x) => [x.e.id, x.ev] as const));
  const ok = evals.filter((x) => x.ev.verdict === "eligible");
  const cond = evals.filter((x) => x.ev.verdict === "conditional");
  const toOpt = (x: { e: EngineEdition; ev: EditionEval }): VersionOption => ({
    editionId: x.e.id,
    name: x.e.name,
    verdict: x.ev.verdict,
    ask: x.ev.ask,
    facts: practicalOf(x.e),
    edition: x.e,
  });
  if (ok.length) {
    const best = chooseEdition(core, ok, profile, today).e.id;
    const options = ok
      .map(toOpt)
      .sort((a, b) =>
        a.editionId === best
          ? -1
          : b.editionId === best
            ? 1
            : a.editionId.localeCompare(b.editionId),
      );
    return { state: "ok", best, options, evals: map };
  }
  if (cond.length) {
    const best = chooseEdition(core, cond, profile, today).e.id;
    return { state: "check", best, options: cond.map(toOpt), evals: map };
  }
  return { state: "none", best: null, options: [], evals: map };
}
