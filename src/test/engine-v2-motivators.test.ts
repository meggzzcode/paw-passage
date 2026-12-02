// Do stated motivators select between materially different versions of the SAME adventure? Real library, local only (skipped when
// absent). Set ENGINE_MOTIVATOR_OUT to write the evidence. Safety and prerequisites remain hard gates: only eligible versions rank.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  applyQuiz,
  buildEngineLibrary,
  cmpDesc,
  editionTuple,
  emptyProfile,
  evaluateEdition,
  motivatorMatches,
  recommend,
} from "../passport/v2/index";
import type { ProfileV2, QuizSelections } from "../passport/v2/index";
import type { CoreRecord, EditionRecord } from "../passport/library/types";

const DIR = ".private/library-v2/generated/";
const HAVE = existsSync(DIR + "cores.json") && existsSync(DIR + "editions.json");
const NOW = Date.UTC(2026, 11, 2);
const read = <T>(f: string) => JSON.parse(readFileSync(DIR + f, "utf8")) as T;
const BASE: QuizSelections = {
  lifeStage: ["lifeStage.adult"],
  recent: ["recent.not_recent"],
  ability: ["ability.full"],
  concerns: ["concerns.none"],
  "comfort.unfamiliarPeople": ["comfort.unfamiliarPeople.comfortable"],
  "comfort.unfamiliarDogs": ["comfort.unfamiliarDogs.comfortable"],
  "comfort.busierPlaces": ["comfort.busierPlaces.comfortable"],
  "comfort.familiarIndoor": ["comfort.familiarIndoor.comfortable"],
  "comfort.quietOutdoor": ["comfort.quietOutdoor.comfortable"],
};
const MOT: Record<string, string[] | undefined> = {
  "toy-motivated": ["motivators.toys"],
  "food-motivated": ["motivators.usual_food"],
  "sniff/search-motivated": ["motivators.sniffing_exploring"],
  "unknown motivators": ["motivators.unsure"],
  "nothing stated": undefined,
};
const mkp = (m: string[] | undefined): ProfileV2 =>
  applyQuiz(emptyProfile(), {}, { ...BASE, ...(m ? { motivators: m } : {}) }, NOW).profile;
const cls = (r: string[]) => ({
  food: r.some((x) => x === "food_usual" || x === "food_treat"),
  toy: r.includes("toy"),
  sniff: r.some((x) => x === "sniffing" || x === "exploring"),
});

describe.skipIf(!HAVE)(
  "engine v2: stated motivators select between materially different versions",
  () => {
    const lib = buildEngineLibrary(
      read<CoreRecord[]>("cores.json"),
      read<EditionRecord[]>("editions.json"),
    );
    it("measures real examples", () => {
      const profiles = Object.fromEntries(Object.entries(MOT).map(([k, v]) => [k, mkp(v)]));
      const examples: Record<string, unknown>[] = [];
      let influenced = 0,
        wrongWinner = 0,
        cases = 0;
      for (const core of lib.cores) {
        const base = profiles["nothing stated"]!;
        const ok = core.editions.filter(
          (e) =>
            evaluateEdition(e, core, { profile: base, today: {}, now: NOW }).verdict === "eligible",
        );
        if (ok.length < 2) continue;
        const sig = ok.map((e) => JSON.stringify(cls(e.rewards)));
        const differs =
          new Set(sig).size > 1 &&
          ok.some(
            (e) =>
              cls(e.rewards).food !== cls(ok[0]!.rewards).food ||
              cls(e.rewards).toy !== cls(ok[0]!.rewards).toy ||
              cls(e.rewards).sniff !== cls(ok[0]!.rewards).sniff,
          );
        if (!differs) continue;
        const row: Record<string, unknown> = {
          core: core.title,
          versions: ok.map((e) => ({ id: e.id.split("-V-")[1], rewards: e.rewards })),
          winners: {},
        };
        for (const [name, p] of Object.entries(profiles)) {
          const input = { profile: p, today: {}, now: NOW, restrictRefs: [core.ref] };
          const r = recommend(lib, input);
          const evs = ok
            .map((e) => ({ e, ev: evaluateEdition(e, core, input) }))
            .filter((x) => x.ev.verdict === "eligible");
          const tuples = evs
            .map((x) => ({ id: x.e.id.split("-V-")[1]!, t: editionTuple(core, x.e, x.ev, p, {}) }))
            .sort((a, b) => cmpDesc(a.t, b.t) || a.id.localeCompare(b.id));
          const win = r.match?.editionId.split("-V-")[1];
          (row["winners"] as Record<string, unknown>)[name] = {
            winner: win,
            t3: Object.fromEntries(tuples.map((x) => [x.id, x.t[2]])),
            top: tuples.slice(0, 3),
          };
          if (name !== "nothing stated" && name !== "unknown motivators") {
            cases++;
            const hasMatch = tuples.some((x) => x.t[2] === 1);
            const winT3 = tuples.find((x) => x.id === win)?.t[2];
            if (hasMatch) {
              if (winT3 === 1) influenced++;
              else wrongWinner++;
            }
          }
        }
        examples.push(row);
      }
      const f = process.env["ENGINE_MOTIVATOR_OUT"];
      if (f)
        writeFileSync(f, JSON.stringify({ examples, cases, influenced, wrongWinner }, null, 1));
      // several stated motivators: the winner serves as many of them as any eligible version of its adventure
      let fewer = 0;
      const combos = [
        ["motivators.toys", "motivators.play_together"],
        ["motivators.usual_food", "motivators.sniffing_exploring"],
        ["motivators.toys", "motivators.usual_food", "motivators.sniffing_exploring"],
        ["motivators.toys", "motivators.play_together", "motivators.sniffing_exploring"],
      ];
      for (const m of combos) {
        const p = mkp(m);
        for (const core of lib.cores) {
          const ok = core.editions.filter(
            (e) =>
              evaluateEdition(e, core, { profile: p, today: {}, now: NOW }).verdict === "eligible",
          );
          if (ok.length < 2) continue;
          const w = recommend(lib, {
            profile: p,
            today: {},
            now: NOW,
            restrictRefs: [core.ref],
          }).match!;
          const cnt = (e: (typeof ok)[number]) => motivatorMatches(e, p).length;
          if (cnt(ok.find((e) => e.id === w.editionId)!) < Math.max(...ok.map(cnt))) fewer++;
        }
      }
      expect(fewer).toBe(0);
      expect(examples.length).toBeGreaterThan(0);
      expect(wrongWinner).toBe(0); // a version whose rewards match a stated motivator always beats one that does not
    });
  },
);
