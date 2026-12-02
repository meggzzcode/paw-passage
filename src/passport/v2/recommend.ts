// Recommendation pipeline (Prompt 09 section 14). Order: exclude unavailable; evaluate each EDITION independently; hard
// conditions; eligible / conditional / incompatible; group by core; rank versions; choose the best version; rank cores;
// factual reasons; clarification or honest no-match. A core is never recommended through an incompatible base version.
import { MAX_CLARIFY_SCREENS, MAX_QUESTIONS_PER_SCREEN } from "./clarify.ts";
import { evaluateEdition, relaxableKeys } from "./eligibility.ts";
import type { EditionEval, RelaxKey } from "./eligibility.ts";
import type { EngineCore, EngineEdition, EngineLibrary } from "./library.ts";
import type { ProfileV2, TodayV2 } from "./profile.ts";
import {
  buildConditions,
  buildReasons,
  chooseEdition,
  cmpDesc,
  coreTuple,
  rankSeed,
  tieHash,
} from "./rank.ts";
import type { History, Reason, Tuple } from "./rank.ts";

export type Mode = "default" | "repeat" | "browse";
export interface RecommendInput {
  profile: ProfileV2;
  today: TodayV2;
  now: number;
  history?: History;
  /** "Find another": core ids already shown; never returned again */
  exclude?: string[];
  mode?: Mode;
  /** a number that only varies a "surprise" ordering; part of the stable seed */
  rotation?: number;
  /** clarification screens already shown in this flow: after MAX_CLARIFY_SCREENS the engine stops asking */
  clarifyScreensShown?: number;
  /** restrict to these core refs (the preview pool) */
  restrictRefs?: readonly string[];
}
export interface Candidate {
  coreId: string;
  ref: string;
  title: string;
  editionId: string;
  editionName: string;
  tuple: Tuple;
  reasons: Reason[];
  conditions: string[];
  eval: EditionEval;
  /** other eligible versions of the same core, best first */
  alternativeEditionIds: string[];
  /** only in browse mode: why an ordinary recommendation would hide it */
  flag?: "not_for_us" | "completed";
}
export interface ConditionalCore {
  coreId: string;
  ref: string;
  editionId: string;
  ask: string[];
}
export interface IncompatibleCore {
  coreId: string;
  ref: string;
  reasons: string[];
}
export type State = "match" | "needs_clarification" | "only_repeats" | "no_match";
export interface RecommendResult {
  state: State;
  match: Candidate | null;
  ranked: Candidate[];
  /** eligible cores the owner already completed: shown in "Do it again" contexts, never the default match */
  repeatable: Candidate[];
  /** eligible cores marked "not for us": excluded from ordinary results, still browsable */
  suppressed: Candidate[];
  conditional: ConditionalCore[];
  incompatible: IncompatibleCore[];
  /** at most MAX_QUESTIONS_PER_SCREEN keys for ONE screen */
  ask: string[];
  relax: RelaxKey[];
  reason?:
    | "none_eligible"
    | "filters_too_narrow"
    | "no_alternative"
    | "clarification_limit"
    | "only_repeats";
  counts: { cores: number; eligible: number; conditional: number; incompatible: number };
  alternativesRemaining: number;
  /** editions that failed or needed asks, for diagnostics and the simulations */
  editionCounts: { eligible: number; conditional: number; incompatible: number };
}

export function recommend(lib: EngineLibrary, input: RecommendInput): RecommendResult {
  const { profile: p, today: t } = input;
  const h = input.history ?? {};
  const mode = input.mode ?? "default";
  const exclude = input.exclude ?? [];
  const seed = rankSeed(p, t, exclude, input.rotation ?? 0);
  const cores = lib.cores.filter(
    (c) => c.customerVisible && (!input.restrictRefs || input.restrictRefs.includes(c.ref)),
  );
  const evalIn = { profile: p, today: t, now: input.now };

  const eligible: Candidate[] = [];
  const conditional: ConditionalCore[] = [];
  const conditionalTuples = new Map<string, Tuple>();
  const incompatible: IncompatibleCore[] = [];
  const nearMiss: { e: EngineEdition; core: EngineCore }[] = [];
  const ec = { eligible: 0, conditional: 0, incompatible: 0 };

  for (const core of cores) {
    const evals = core.editions.map((e) => ({ e, ev: evaluateEdition(e, core, evalIn) }));
    for (const x of evals) ec[x.ev.verdict]++;
    const ok = evals.filter((x) => x.ev.verdict === "eligible");
    for (const x of evals)
      if (x.ev.verdict === "incompatible" && x.ev.bad.length > 0 && x.ev.bad.every((b) => b.relax))
        nearMiss.push({ e: x.e, core });
    if (ok.length) {
      const best = chooseEdition(core, ok, p, t, seed);
      const others = ok
        .filter((x) => x.e.id !== best.e.id)
        .map((x) => ({ id: x.e.id, tup: chooseEdition(core, [x], p, t, seed).tuple }))
        .sort(
          (a, b) =>
            cmpDesc(a.tup, b.tup) ||
            tieHash(seed, a.id) - tieHash(seed, b.id) ||
            a.id.localeCompare(b.id),
        )
        .map((x) => x.id);
      eligible.push({
        coreId: core.id,
        ref: core.ref,
        title: core.title,
        editionId: best.e.id,
        editionName: best.e.name,
        tuple: coreTuple(best.tuple, core.id, h),
        reasons: buildReasons(core, best.e, best.ev, p, t, h),
        conditions: buildConditions(best.ev),
        eval: best.ev,
        alternativeEditionIds: others,
      });
      continue;
    }
    const cond = evals.filter((x) => x.ev.verdict === "conditional");
    if (cond.length) {
      // the version needing the fewest questions is the one worth asking about
      const pick = [...cond].sort(
        (a, b) => a.ev.ask.length - b.ev.ask.length || a.e.id.localeCompare(b.e.id),
      )[0]!;
      conditional.push({ coreId: core.id, ref: core.ref, editionId: pick.e.id, ask: pick.ev.ask });
      conditionalTuples.set(
        core.id,
        coreTuple(chooseEdition(core, [pick], p, t).tuple, core.id, h),
      );
    } else {
      incompatible.push({
        coreId: core.id,
        ref: core.ref,
        reasons: [...new Set(evals.flatMap((x) => x.ev.bad.map((b) => b.code)))].sort(),
      });
    }
  }

  const byRank = (a: Candidate, b: Candidate) =>
    cmpDesc(a.tuple, b.tuple) ||
    tieHash(seed, a.coreId) - tieHash(seed, b.coreId) ||
    a.coreId.localeCompare(b.coreId);
  eligible.sort(byRank);

  const ranked: Candidate[] = [];
  const repeatable: Candidate[] = [];
  const suppressed: Candidate[] = [];
  let excludedEligible = 0;
  for (const c of eligible) {
    if (exclude.includes(c.coreId)) {
      excludedEligible++;
      continue; // "find another" excludes what was shown
    }
    const notForUs = !!h.notForUs?.includes(c.coreId);
    const done = !!h.done?.includes(c.coreId);
    if (mode === "browse") {
      ranked.push(notForUs ? { ...c, flag: "not_for_us" } : done ? { ...c, flag: "completed" } : c);
    } else if (mode === "repeat") {
      if (done && !notForUs) ranked.push(c);
    } else if (notForUs) suppressed.push(c);
    else if (done) repeatable.push(c);
    else ranked.push(c);
  }
  // saved or started compatible cores may be resumed: they lead the default list
  if (mode === "default") {
    const resume = (c: Candidate) =>
      h.started?.includes(c.coreId) ? 2 : h.saved?.includes(c.coreId) ? 1 : 0;
    ranked.sort((a, b) => resume(b) - resume(a) || byRank(a, b));
  }

  const condSorted = [...conditional]
    .filter((c) => !exclude.includes(c.coreId) && !h.notForUs?.includes(c.coreId))
    .sort(
      (a, b) =>
        a.ask.length - b.ask.length ||
        cmpDesc(conditionalTuples.get(a.coreId) ?? [], conditionalTuples.get(b.coreId) ?? []) ||
        tieHash(seed, a.coreId) - tieHash(seed, b.coreId) ||
        a.coreId.localeCompare(b.coreId),
    );
  const clarifyBudgetLeft = (input.clarifyScreensShown ?? 0) < MAX_CLARIFY_SCREENS;
  const counts = {
    cores: cores.length,
    eligible: eligible.length,
    conditional: conditional.length,
    incompatible: incompatible.length,
  };
  const base = {
    ranked,
    repeatable,
    suppressed,
    conditional: condSorted,
    incompatible,
    counts,
    editionCounts: ec,
    alternativesRemaining: Math.max(0, ranked.length - 1),
  };

  if (ranked.length > 0) return { ...base, state: "match", match: ranked[0]!, ask: [], relax: [] };

  if (mode === "default" && condSorted.length > 0 && clarifyBudgetLeft) {
    const ask = condSorted[0]!.ask.slice(0, MAX_QUESTIONS_PER_SCREEN);
    return { ...base, state: "needs_clarification", match: null, ask, relax: [] };
  }
  if (mode === "default" && repeatable.length > 0)
    return {
      ...base,
      state: "only_repeats",
      match: null,
      ask: [],
      relax: [],
      reason: "only_repeats",
    };

  const relax = relaxableKeys(nearMiss, evalIn);
  const reason: RecommendResult["reason"] =
    excludedEligible > 0 && condSorted.length === 0
      ? "no_alternative"
      : condSorted.length > 0 && !clarifyBudgetLeft
        ? "clarification_limit"
        : relax.length > 0
          ? "filters_too_narrow"
          : "none_eligible";
  return { ...base, state: "no_match", match: null, ask: [], relax, reason };
}

/** "Find another": the same call with the shown core excluded. */
export function findAnother(
  lib: EngineLibrary,
  input: RecommendInput,
  shownCoreId: string,
): RecommendResult {
  return recommend(lib, { ...input, exclude: [...(input.exclude ?? []), shownCoreId] });
}
