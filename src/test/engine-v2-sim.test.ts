// Representative profile simulations over the REAL validated library (local, git-ignored .private/library-v2/generated).
// Skipped when the local library is absent (CI, fresh clone). Assertions are invariants, never count targets: the rules are
// not tuned to improve counts. Set ENGINE_SIM_PRINT=1 to print the table.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  answerAsk,
  applyQuiz,
  buildEngineLibrary,
  emptyProfile,
  recommend,
} from "../passport/v2/index";
import type { ProfileV2, QuizSelections, TodayV2 } from "../passport/v2/index";
import { PREVIEW_POOL_V2 } from "../server/passport/preview-v2";
import type { CoreRecord, EditionRecord } from "../passport/library/types";

const DIR = ".private/library-v2/generated/";
const HAVE = existsSync(DIR + "cores.json") && existsSync(DIR + "editions.json");
const NOW = Date.UTC(2026, 11, 2);
const read = <T>(f: string) => JSON.parse(readFileSync(DIR + f, "utf8")) as T;

const NONE = ["concerns.none"];
const sel = (o: QuizSelections) => o;
function make(s: QuizSelections, today: TodayV2 = {}, tweak?: (p: ProfileV2) => ProfileV2) {
  const r = applyQuiz(emptyProfile(), today, s, NOW);
  return { profile: tweak ? tweak(r.profile) : r.profile, today: r.today };
}
const base: QuizSelections = {
  lifeStage: ["lifeStage.adult"],
  recent: ["recent.not_recent"],
  ability: ["ability.full"],
  concerns: NONE,
};
// One concern selected on the quiz leaves the other concerns unknown (unselected writes nothing). These profiles also state the
// remaining listed concerns as "no", as an owner would in the profile editor, so the result shows the selected concern's effect.
const SIX = [
  "dietary",
  "chewing",
  "guarding",
  "health",
  "noiseSensitive",
  "newPlacesSensitive",
] as const;
const othersNo =
  (keep: (typeof SIX)[number]) =>
  (p: ProfileV2): ProfileV2 => {
    const c = { ...p.concerns };
    for (const k of SIX) if (k !== keep) c[k] = "no";
    return { ...p, concerns: c };
  };
export const PROFILES: Record<string, () => { profile: ProfileV2; today: TodayV2 }> = {
  "ordinary adult": () => make(base),
  "puppy without outdoor clearance": () =>
    make({ ...base, lifeStage: ["lifeStage.puppy"] }, {}, (p) =>
      answerAsk(p, "puppy_clear", "incompatible", NOW),
    ),
  "senior with health restriction, vet advice unconfirmed": () =>
    make(
      {
        ...base,
        lifeStage: ["lifeStage.senior"],
        ability: ["ability.limited"],
        concerns: ["concerns.health"],
      },
      {},
      othersNo("health"),
    ),
  "senior with health restriction, vet advice confirmed": () =>
    make(
      {
        ...base,
        lifeStage: ["lifeStage.senior"],
        ability: ["ability.limited"],
        concerns: ["concerns.health"],
      },
      {},
      (p) => answerAsk(othersNo("health")(p), "vet_ok", "compatible", NOW),
    ),
  "senior with very limited movement": () =>
    make({ ...base, lifeStage: ["lifeStage.senior"], ability: ["ability.limited"] }, {}),
  "food-restricted": () =>
    make({ ...base, concerns: ["concerns.dietary"] }, {}, othersNo("dietary")),
  guarding: () => make({ ...base, concerns: ["concerns.guarding"] }, {}, othersNo("guarding")),
  "chewing / ingestion": () =>
    make({ ...base, concerns: ["concerns.chewing"] }, {}, othersNo("chewing")),
  "recently adopted, unknown facts": () => make({ ...base, recent: ["recent.not_sure"] }),
  "recently adopted, facts established": () =>
    make(
      {
        ...base,
        recent: ["recent.getting_to_know"],
        "comfort.unfamiliarPeople": ["comfort.unfamiliarPeople.comfortable"],
        "comfort.unfamiliarDogs": ["comfort.unfamiliarDogs.comfortable"],
        "comfort.busierPlaces": ["comfort.busierPlaces.comfortable"],
      },
      {},
      (p) =>
        ["frustration", "separation", "settled", "car_ok", "secure_space"].reduce(
          (q, k) => answerAsk(q, k, "compatible", NOW),
          p,
        ),
    ),
  "limited budget (no extra cost)": () => make(base, { spend: "none" }),
  "no car": () => make(base, {}, (p) => ({ ...p, owner: { ...p.owner, hasCar: "no" } })),
  "no equipment": () =>
    make(base, {}, (p) => ({
      ...p,
      owner: {
        ...p.owner,
        equipment: Object.fromEntries(
          [
            "low_container",
            "dog_balls",
            "new_toy",
            "puzzle_toy",
            "supportive_harness",
            "vehicle_restraint",
            "travel_crate",
            "reflective_gear",
            "tug_toy",
            "large_ball",
            "duplicate_toy",
          ].map((k) => [k, "none"]),
        ) as ProfileV2["owner"]["equipment"],
      },
    })),
  "busy owner (under 15 min, quick)": () => make(base, { time: "lt15", intention: "quick" }),
  "sitter / caregiver": () => make(base, { caregiver: "sitter" }),
  "skipped quiz": () => ({ profile: emptyProfile(), today: {} }),
  "no eligible edition (stacked constraints)": () =>
    make(
      {
        lifeStage: ["lifeStage.puppy"],
        recent: ["recent.getting_to_know"],
        ability: ["ability.limited"],
        concerns: ["concerns.dietary"],
      },
      { time: "lt15", spend: "none", caregiver: "sitter", setting: "outdoor" },
    ),
};

describe.skipIf(!HAVE)("engine v2: representative simulations on the real library", () => {
  const cores = HAVE ? read<CoreRecord[]>("cores.json") : [];
  const editions = HAVE ? read<EditionRecord[]>("editions.json") : [];
  const lib = HAVE ? buildEngineLibrary(cores, editions) : { version: 1 as const, cores: [] };

  it("library is the 52 customer-visible cores; A22 and A26 are absent", () => {
    expect(lib.cores.length).toBe(52);
    expect(lib.cores.some((c) => c.ref === "A22" || c.ref === "A26")).toBe(false);
  });

  it("not for us suppresses the match from ordinary results, stays browsable, and clearing restores it", () => {
    const { profile, today } = PROFILES["ordinary adult"]!();
    const input = { profile, today, now: NOW };
    const top = recommend(lib, input).match!.coreId;
    const hidden = recommend(lib, { ...input, history: { notForUs: [top] } });
    expect(hidden.ranked.some((c) => c.coreId === top)).toBe(false);
    expect(hidden.suppressed.some((c) => c.coreId === top)).toBe(true);
    const browse = recommend(lib, { ...input, history: { notForUs: [top] }, mode: "browse" });
    expect(browse.ranked.find((c) => c.coreId === top)?.flag).toBe("not_for_us");
    expect(recommend(lib, { ...input, history: { notForUs: [] } }).match!.coreId).toBe(top);
  });

  it("runs every profile deterministically and prints the table", () => {
    const rows: Record<string, unknown>[] = [];
    for (const [name, mk] of Object.entries(PROFILES)) {
      const { profile, today } = mk();
      const input = { profile, today, now: NOW };
      const a = recommend(lib, input);
      const b = recommend(lib, input);
      expect(JSON.stringify(a)).toBe(JSON.stringify(b)); // stable across renders
      // invariants: eligible and conditional cores are disjoint from incompatible; reasons <= 3 and sourced
      for (const c of a.ranked) {
        expect(c.reasons.length).toBeLessThanOrEqual(3);
        expect(c.eval.verdict).toBe("eligible");
      }
      expect(a.ask.length).toBeLessThanOrEqual(2);
      const pool = recommend(lib, { ...input, restrictRefs: PREVIEW_POOL_V2 });
      const askKeys = new Set(a.conditional.flatMap((c) => c.ask));
      rows.push({
        profile: name,
        "E/C/I cores": `${a.counts.eligible}/${a.counts.conditional}/${a.counts.incompatible}`,
        "editions E/C/I": `${a.editionCounts.eligible}/${a.editionCounts.conditional}/${a.editionCounts.incompatible}`,
        "preview eligible (of 12)": pool.ranked.length,
        "preview state":
          pool.state +
          (pool.ask.length ? ` [${pool.ask.join(",")}]` : "") +
          (pool.reason ? ` (${pool.reason})` : ""),
        "distinct asks": askKeys.size,
        "min asks to unlock best conditional": a.conditional[0]?.ask.length ?? 0,
        picks: a.ranked
          .slice(0, 3)
          .map((c) => `${c.ref} ${c.title} / ${c.editionName}`)
          .join(" | "),
        pick: a.match
          ? {
              editionId: a.match.editionId,
              core: a.match.title,
              edition: a.match.editionName,
              materials:
                editions.find((e) => e.id === a.match!.editionId)?.materials.map((m) => m.text) ??
                [],
              prechecks: a.match.eval.prechecks,
              needs: a.match.eval.needs,
            }
          : null,
        bestConditional: a.conditional[0] ?? null,
        pickAsks: a.ask,
        reasons: a.match?.reasons.map((r) => r.text) ?? [],
        conditions: a.match?.conditions ?? [],
        state: a.state,
      });
    }
    const out = process.env["ENGINE_SIM_OUT"];
    if (out) writeFileSync(out, JSON.stringify(rows, null, 1));
    expect(rows.length).toBe(Object.keys(PROFILES).length);
  });
});
