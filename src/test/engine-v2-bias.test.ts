// Does the engine systematically favour the least demanding version over expressed interests? Real library, local only (skipped
// when absent). Invariants asserted: hard gates are untouched (every winner is an eligible edition) and a version that matches the
// stated intention or motivators never loses to one that matches less (those tiers precede practical fit). Set ENGINE_BIAS_OUT to
// write the evidence.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  applyQuiz,
  buildEngineLibrary,
  cmpDesc,
  editionTuple,
  emptyProfile,
  evaluateEdition,
  recommend,
} from "../passport/v2/index";
import type { ProfileV2, QuizSelections, TodayV2 } from "../passport/v2/index";
import type { CoreRecord, EditionRecord } from "../passport/library/types";

const DIR = ".private/library-v2/generated/";
const HAVE = existsSync(DIR + "cores.json") && existsSync(DIR + "editions.json");
const NOW = Date.UTC(2026, 11, 2);
const read = <T>(f: string) => JSON.parse(readFileSync(DIR + f, "utf8")) as T;
const COMFORT: QuizSelections = {
  "comfort.unfamiliarPeople": ["comfort.unfamiliarPeople.comfortable"],
  "comfort.unfamiliarDogs": ["comfort.unfamiliarDogs.comfortable"],
  "comfort.busierPlaces": ["comfort.busierPlaces.comfortable"],
  "comfort.familiarIndoor": ["comfort.familiarIndoor.comfortable"],
  "comfort.quietOutdoor": ["comfort.quietOutdoor.comfortable"],
};
const BASE: QuizSelections = {
  lifeStage: ["lifeStage.adult"],
  recent: ["recent.not_recent"],
  ability: ["ability.full"],
  concerns: ["concerns.none"],
  ...COMFORT,
};
const owner =
  (m: Partial<ProfileV2["owner"]["movement"]>) =>
  (p: ProfileV2): ProfileV2 => ({
    ...p,
    owner: { ...p.owner, movement: { ...p.owner.movement, ...m } },
  });
const mk = (s: QuizSelections, today: TodayV2 = {}, tweak?: (p: ProfileV2) => ProfileV2) => {
  const r = applyQuiz(emptyProfile(), today, { ...BASE, ...s }, NOW);
  return { profile: tweak ? tweak(r.profile) : r.profile, today: r.today };
};
const ACTIVE = {
  standing: "yes",
  floor: "yes",
  brief_walking: "yes",
  sustained_walking: "yes",
  stairs: "yes",
} as const;
const RELAXED = {
  standing: "yes",
  floor: "no",
  brief_walking: "yes",
  sustained_walking: "no",
  stairs: "no",
} as const;
const SIMBASE: QuizSelections = {
  lifeStage: ["lifeStage.adult"],
  recent: ["recent.not_recent"],
  ability: ["ability.full"],
  concerns: ["concerns.none"],
};
export const PROFILES: Record<string, () => { profile: ProfileV2; today: TodayV2 }> = {
  "reference adult as simulated in the doc (comfort unknown)": () => {
    const r = applyQuiz(emptyProfile(), {}, SIMBASE, NOW);
    return { profile: r.profile, today: r.today };
  },
  "reference adult (nothing stated)": () => mk({}),
  "searching and sniffing, food-motivated": () =>
    mk({ enjoy: ["enjoy.sniffing", "enjoy.food_puzzles"], motivators: ["motivators.usual_food"] }),
  "play and toys, toy-motivated": () =>
    mk({ enjoy: ["enjoy.toys"], motivators: ["motivators.toys", "motivators.play_together"] }),
  "exploring outings, active owner": () =>
    mk(
      {
        enjoy: ["enjoy.places", "enjoy.sniffing"],
        motivators: ["motivators.sniffing_exploring"],
        intention: ["intention.outdoor_adventure"],
      },
      {},
      owner(ACTIVE),
    ),
  "cozy and quiet, relaxed owner": () =>
    mk(
      {
        enjoy: ["enjoy.quiet"],
        motivators: ["motivators.attention"],
        intention: ["intention.gentle_slow"],
      },
      {},
      owner(RELAXED),
    ),
  "food-motivated, fun at home": () =>
    mk({
      enjoy: ["enjoy.food_puzzles"],
      motivators: ["motivators.usual_food"],
      intention: ["intention.fun_home"],
    }),
  "toy-motivated, outdoor adventure": () =>
    mk(
      {
        enjoy: ["enjoy.toys", "enjoy.places"],
        motivators: ["motivators.toys"],
        intention: ["intention.outdoor_adventure"],
      },
      {},
      owner(ACTIVE),
    ),
};
const PE = { minimal: 0, low: 1, moderate: 2 } as Record<string, number>;
const EN = { calm: 0, moderate: 1, active: 2 } as Record<string, number>;
const NAMES = [
  "intention",
  "enjoyed",
  "motivators",
  "practical",
  "diet",
  "-acquisitions",
  "-costHi",
];

describe.skipIf(!HAVE)("engine v2: no systematic bias to the least demanding version", () => {
  const lib = buildEngineLibrary(
    read<CoreRecord[]>("cores.json"),
    read<EditionRecord[]>("editions.json"),
  );
  it("measures winners against the least demanding compatible version", () => {
    const out: Record<string, unknown>[] = [];
    for (const [name, mkp] of Object.entries(PROFILES)) {
      const { profile: p, today: t } = mkp();
      const input = { profile: p, today: t, now: NOW };
      const r = recommend(lib, input);
      let multi = 0,
        leastUnique = 0,
        leastTied = 0,
        higherMatchLost = 0,
        interestWinsOverEasier = 0,
        notLeastAndEasierExisted = 0;
      const lostCases: string[] = [];
      let tieDecided = 0,
        tieEasier = 0,
        tieHarder = 0,
        tieSame = 0,
        chance = 0;
      for (const core of lib.cores) {
        const ok = core.editions
          .map((e) => ({ e, ev: evaluateEdition(e, core, input) }))
          .filter((x) => x.ev.verdict === "eligible");
        if (ok.length < 2) continue;
        const win =
          r.ranked.find((c) => c.coreId === core.id) ??
          [...r.repeatable, ...r.suppressed].find((c) => c.coreId === core.id);
        if (!win) continue;
        multi++;
        const dem = (e: (typeof ok)[number]["e"]) =>
          PE[e.physical]! * 10 + EN[e.engagement]! * 3 + (e.durationMin[1] > 60 ? 1 : 0);
        const minD = Math.min(...ok.map((x) => dem(x.e)));
        const w = ok.find((x) => x.e.id === win.editionId)!;
        const least = ok.filter((x) => dem(x.e) === minD);
        if (dem(w.e) === minD) {
          leastTied++;
          if (least.length === 1) leastUnique++;
        } else notLeastAndEasierExisted++;
        const wt = editionTuple(core, w.e, w.ev, p, t);
        chance += least.length / ok.length;
        const tied = ok.filter(
          (x) => x.e.id !== w.e.id && editionTuple(core, x.e, x.ev, p, t).join() === wt.join(),
        );
        if (tied.length) {
          tieDecided++;
          const dw = dem(w.e);
          const dt = tied.map((x) => dem(x.e));
          if (dt.every((d) => d === dw)) tieSame++;
          else if (dt.some((d) => d > dw)) tieEasier++;
          else tieHarder++;
        }
        for (const x of ok) {
          if (x.e.id === w.e.id) continue;
          const xt = editionTuple(core, x.e, x.ev, p, t);
          const wi = wt.slice(0, 3),
            xi = xt.slice(0, 3);
          const better =
            xi[0]! > wi[0]! ||
            (xi[0] === wi[0] && xi[1]! > wi[1]!) ||
            (xi[0] === wi[0] && xi[1] === wi[1] && xi[2]! > wi[2]!);
          if (better) {
            higherMatchLost++;
            lostCases.push(`${x.e.id} beat by ${w.e.id}`);
          }
          if (dem(w.e) > dem(x.e) && wt.slice(0, 3).join() > xt.slice(0, 3).join())
            interestWinsOverEasier++;
        }
      }
      const top = r.ranked.slice(0, 3).map((c) => {
        const core = lib.cores.find((x) => x.id === c.coreId)!;
        const vs = core.editions
          .map((e) => ({ e, ev: evaluateEdition(e, core, input) }))
          .filter((x) => x.ev.verdict === "eligible")
          .map((x) => ({
            id: x.e.id,
            tuple: editionTuple(core, x.e, x.ev, p, t),
            demand: `${x.e.physical}/${x.e.engagement}`,
            setting: x.e.setting,
            dur: x.e.durationMin,
            rewards: x.e.rewards,
          }))
          .sort((a, b) => cmpDesc(a.tuple, b.tuple) || a.id.localeCompare(b.id))
          .slice(0, 3);
        return {
          core: c.title,
          winner: c.editionId,
          coreTuple: c.tuple,
          reasons: c.reasons.map((x) => x.text),
          versions: vs,
        };
      });
      out.push({
        profile: name,
        today: t,
        enjoy: p.enjoy,
        motivators: p.motivators,
        movement: p.owner.movement,
        coresWithSeveralEligibleVersions: multi,
        expectedLeastByChance: Math.round(chance * 10) / 10,
        decidedOnlyByIdOrder: tieDecided,
        idWinnerEasierThanATiedVersion: tieEasier,
        idWinnerHarderThanTied: tieHarder,
        idWinnerSameDemand: tieSame,
        winnerIsLeastDemandingTied: leastTied,
        winnerIsUniqueLeast: leastUnique,
        winnerHarderThanAnEligibleAlternative: notLeastAndEasierExisted,
        higherInterestAlternativeLost: higherMatchLost,
        interestWonOverEasier: interestWinsOverEasier,
        lostCases,
        top,
      });
      expect(higherMatchLost).toBe(0); // intention and motivator tiers precede practical fit
      for (const c of r.ranked) expect(c.eval.verdict).toBe("eligible"); // hard gates untouched
    }
    const f = process.env["ENGINE_BIAS_OUT"];
    if (f) writeFileSync(f, JSON.stringify({ NAMES, out }, null, 1));
    expect(out.length).toBe(Object.keys(PROFILES).length);
  });
});
