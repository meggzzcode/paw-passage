import { describe, expect, it } from "vitest";
import { answerAsk, evaluateEdition, recommend } from "../passport/v2/index";
import type { EngineEdition } from "../passport/v2/library";
import { ADULT, NOW, core, ed, lib, mat, profile, row } from "./engine-v2-fixture";

const C = core("x", "A90", [{}]);
function ev(e: Partial<EngineEdition>, p = profile(ADULT)) {
  const edition = ed("t", "lib-x", e);
  return evaluateEdition(edition, C, { profile: p.profile, today: p.today, now: NOW });
}

describe("life stage", () => {
  it("unknown stage: conditional only where the edition depends on life stage", () => {
    const p = profile({});
    expect(ev({ lifeStages: ["adult", "senior"] }, p).verdict).toBe("conditional");
    expect(ev({ lifeStages: ["adult", "senior"] }, p).ask).toContain("life_stage");
    expect(ev({}, p).verdict).toBe("eligible"); // lists every stage, no puppy token: no dependency
    expect(ev({ exclusions: ["puppy_before_vet_clearance"] }, p).verdict).toBe("conditional");
  });
  it("known stage not listed is incompatible; mature is accepted for an adult", () => {
    expect(ev({ lifeStages: ["senior"] }).verdict).toBe("incompatible");
    expect(ev({ lifeStages: ["mature", "senior"] }).verdict).toBe("eligible");
    const y = profile({ lifeStage: ["lifeStage.young_adult"] });
    expect(ev({ lifeStages: ["adult", "mature", "senior"] }, y).verdict).toBe("incompatible");
  });
  it("puppy outdoors needs the individual outdoor clearance; stale clearance is re-asked; incompatible never expires", () => {
    const pup = profile({
      lifeStage: ["lifeStage.puppy"],
      concerns: ["concerns.none"],
      ability: ["ability.full"],
    });
    const out = { setting: "outdoor" };
    expect(ev(out, pup).ask).toContain("puppy_clear");
    const ok = answerAsk(pup.profile, "puppy_clear", "compatible", NOW - 40 * 86_400_000);
    expect(ev(out, { ...pup, profile: ok }).ask).toContain("puppy_clear"); // 30-day freshness
    const fresh = answerAsk(pup.profile, "puppy_clear", "compatible", NOW - 5 * 86_400_000);
    expect(ev(out, { ...pup, profile: fresh }).verdict).toBe("eligible");
    const no = answerAsk(pup.profile, "puppy_clear", "incompatible", NOW - 400 * 86_400_000);
    expect(ev(out, { ...pup, profile: no }).verdict).toBe("incompatible");
    expect(ev({}, pup).verdict).toBe("eligible"); // indoor
  });
});

describe("caregiver, skills, food, mobility, transport", () => {
  it("sitter context excludes non-sitter versions and keeps sitter versions", () => {
    const p = profile(ADULT, { caregiver: "sitter" });
    expect(ev({ sitterOk: false }, p).verdict).toBe("incompatible");
    expect(ev({ sitterOk: true }, p).verdict).toBe("eligible");
  });
  it("required familiar skill: unknown asks, no excludes, yes passes", () => {
    const e = { clarify: [row({ kind: "skill", clarifyKey: "skill:recall" })] };
    expect(ev(e).verdict).toBe("conditional");
    const no = profile(ADULT, {}, (p) => answerAsk(p, "skill:recall", "incompatible", NOW));
    expect(ev(e, no).verdict).toBe("incompatible");
    const yes = profile(ADULT, {}, (p) => answerAsk(p, "skill:recall", "compatible", NOW));
    expect(ev(e, yes).verdict).toBe("eligible");
    const unsure = answerAsk(yes.profile, "skill:recall", "not_sure", NOW);
    expect(ev(e, { ...yes, profile: unsure }).verdict).toBe("conditional");
  });
  it("food: restricted diet excludes ration use unless confirmed; food materials ask for the use confirmation", () => {
    const diet = profile({ ...ADULT, concerns: ["concerns.dietary"] }, {}, (p) => ({
      ...p,
      concerns: {
        ...p.concerns,
        guarding: "no",
        chewing: "no",
        health: "no",
        noiseSensitive: "no",
        newPlacesSensitive: "no",
      },
    }));
    const allows = [row({ kind: "quiz_fact", clarifyKey: "diet" })];
    const tok = { exclusions: ["food_restricted_no_ration_use"], clarify: allows };
    expect(ev(tok, diet).verdict).toBe("conditional"); // the edition itself asks whether usual food may be used
    const confirmed = { ...diet, profile: answerAsk(diet.profile, "diet", "compatible", NOW) };
    expect(ev(tok, confirmed).verdict).toBe("eligible");
    const refused = { ...diet, profile: answerAsk(diet.profile, "diet", "incompatible", NOW) };
    expect(ev(tok, refused).verdict).toBe("incompatible"); // a known incompatible answer is never overridden
    // an edition that needs food and does not allow substitution is incompatible even with a compatible confirmation
    const silent = { exclusions: ["food_restricted_no_ration_use"] };
    expect(ev(silent, diet).verdict).toBe("incompatible");
    expect(ev(silent, confirmed).verdict).toBe("incompatible");
    const m = {
      materials: [
        mat({ cls: "reward", compat: "diet", severity: "safety_critical", unknown: "ask_compat" }),
      ],
    };
    expect(ev({ ...m, clarify: allows }, diet).ask).toContain("diet");
    expect(ev({ ...m, clarify: allows }, diet).verdict).toBe("conditional");
    expect(ev(m, diet).verdict).toBe("incompatible"); // food needed, substitution not allowed
    expect(ev(m, profile(ADULT)).verdict).toBe("eligible");
  });
  it("dog and owner mobility", () => {
    const g = profile({ ...ADULT, ability: ["ability.gentler"] });
    expect(ev({ dogMobility: "full_only" }, g).verdict).toBe("incompatible");
    expect(ev({ dogMobility: "reduced_ok" }, g).verdict).toBe("eligible");
    const l = profile({ ...ADULT, ability: ["ability.limited"] });
    expect(ev({ dogMobility: "reduced_ok" }, l).verdict).toBe("incompatible");
    expect(
      ev({ dogMobility: "reduced_ok" }, profile({ ...ADULT, ability: ["ability.not_sure"] })).ask,
    ).toContain("ability");
    // the coarse tier is NOT read as prolonged walking: only the resolved requirements count
    const unresolved: Partial<EngineEdition> = { ownerMobility: "full_only", ownerMovement: null };
    expect(ev(unresolved).ask).toContain("owner_walking"); // unresolved: never cleared silently
    const set = (k: string, v: "yes" | "no") =>
      profile(ADULT, {}, (p) => ({
        ...p,
        owner: { ...p.owner, movement: { ...p.owner.movement, [k]: v } },
      }));
    expect(ev(unresolved, set("sustained_walking", "no")).verdict).toBe("incompatible");
    expect(ev(unresolved, set("sustained_walking", "yes")).verdict).toBe("eligible");
    const brief: Partial<EngineEdition> = {
      ownerMobility: "full_only",
      ownerMovement: [{ key: "brief_walking" as const, material: false }],
    };
    expect(ev(brief).verdict).toBe("eligible"); // ordinary requirement: disclosed, not asked
    expect(ev(brief).needs.some((n) => n.kind === "owner_movement")).toBe(true);
    expect(ev(brief, set("brief_walking", "no")).verdict).toBe("incompatible");
    expect(ev(brief, set("sustained_walking", "no")).verdict).toBe("eligible"); // cannot walk far, but this version needs only brief walking
    const sustained: Partial<EngineEdition> = {
      ownerMovement: [{ key: "sustained_walking" as const, material: true }],
    };
    expect(ev(sustained).ask).toContain("owner_walking");
    const floor: Partial<EngineEdition> = {
      ownerMovement: [{ key: "floor" as const, material: false }],
    };
    expect(ev(floor, set("floor", "no")).verdict).toBe("incompatible");
    expect(ev({ ownerMobility: "limited_ok" }).verdict).toBe("eligible");
  });
  it("transport", () => {
    const car = { transport: "car_required" };
    expect(
      ev(
        car,
        profile(ADULT, {}, (p) => ({ ...p, owner: { ...p.owner, hasCar: "no" } })),
      ).verdict,
    ).toBe("incompatible");
    const walk = ev(car, profile(ADULT, { transport: "home_walk" }));
    expect(walk.verdict).toBe("incompatible");
    expect(walk.bad[0]?.relax).toBe("transport");
    expect(ev(car).ask).toContain("car_available");
    expect(ev(car, profile(ADULT, { transport: "car" })).verdict).toBe("eligible");
    expect(
      ev({ transport: "optional_car" }, profile(ADULT, { transport: "home_walk" })).verdict,
    ).toBe("eligible");
  });
});

describe("today's filters and equipment", () => {
  it("strict time cap uses the upper duration; a shorter authored edition qualifies", () => {
    const p = profile(ADULT, { time: "lt15" });
    expect(ev({ durationMin: [10, 25] }, p).verdict).toBe("incompatible");
    expect(ev({ durationMin: [10, 25] }, p).bad[0]?.relax).toBe("time");
    expect(ev({ durationMin: [5, 12] }, p).verdict).toBe("eligible");
    expect(ev({ durationMin: [5, 300] }, profile(ADULT, { time: "long" })).verdict).toBe(
      "eligible",
    );
  });
  it("no extra spending excludes purchases but not owned equipment", () => {
    const p = profile(ADULT, { spend: "none" });
    expect(ev({ costUsd: [3, 15] }, p).verdict).toBe("incompatible");
    expect(ev({ costUsd: [0, 15] }, p).verdict).toBe("eligible");
    const eq = {
      costUsd: [0, 0] as [number, number],
      materials: [
        mat({
          cls: "specialist",
          equipKey: "supportive_harness",
          acquisition: "if_not_owned",
          severity: "safety_critical",
          unknown: "ask_equipment",
        }),
      ],
    };
    expect(ev(eq, p).verdict).toBe("conditional"); // ownership unknown: ask
    const own = (v: "have" | "none") =>
      profile(ADULT, { spend: "none" }, (q) => ({
        ...q,
        owner: { ...q.owner, equipment: { supportive_harness: v } },
      }));
    expect(ev(eq, own("have")).verdict).toBe("eligible");
    expect(ev(eq, own("none")).verdict).toBe("incompatible");
    expect(ev(eq, own("none")).bad[0]?.relax).toBe("spend");
  });
  it("optional equipment never excludes a compatible no-equipment version; the lighter version wins", () => {
    const l = lib(
      core("c", "A91", [
        {
          id: "x-1",
          costUsd: [0, 0],
          materials: [
            mat({
              cls: "specialist",
              equipKey: "tug_toy",
              acquisition: "if_not_owned",
              severity: "practical",
            }),
          ],
        },
        { costUsd: [0, 0] },
      ]),
    );
    const p = profile(ADULT, {}, (q) => ({
      ...q,
      owner: { ...q.owner, equipment: { tug_toy: "none" } },
    }));
    const r = recommend(l, { profile: p.profile, today: p.today, now: NOW });
    expect(r.match?.eval.needs.filter((n) => n.kind === "equipment_acquire")).toHaveLength(0);
  });
  it("a specialist item whose existing equipment is not acceptable still needs acquiring", () => {
    const m = {
      materials: [
        mat({
          cls: "specialist",
          equipKey: "large_ball",
          acquisition: "necessary",
          existingAcceptable: false,
          severity: "safety_critical",
        }),
      ],
    };
    const have = profile(ADULT, { spend: "none" }, (q) => ({
      ...q,
      owner: { ...q.owner, equipment: { large_ball: "have" } },
    }));
    expect(ev(m, have).verdict).toBe("incompatible");
  });
});

describe("heat and conditions", () => {
  const h = { exclusions: ["heat_vulnerable"], setting: "outdoor" };
  it("unknown heat gives a pre-start check, not a question; known vulnerability or heat today excludes", () => {
    const r = ev(h);
    expect(r.verdict).toBe("eligible");
    expect(r.prechecks).toContain("heat_check");
    expect(
      ev(
        h,
        profile(ADULT, {}, (p) => ({ ...p, concerns: { ...p.concerns, heatVulnerable: "yes" } })),
      ).verdict,
    ).toBe("incompatible");
    expect(ev(h, profile(ADULT, { weather: "heat" })).verdict).toBe("incompatible");
    expect(ev(h, profile(ADULT, { weather: "heat", intention: "weekend_plan" })).verdict).toBe(
      "eligible",
    ); // a future idea
  });
});

describe("tokens, recently adopted, comfort", () => {
  it("explicit incompatible beats compatible from another source", () => {
    const p = profile(
      { ...ADULT, "comfort.unfamiliarPeople": ["comfort.unfamiliarPeople.uncomfortable"] },
      {},
      (q) => answerAsk(q, "people", "compatible", NOW),
    );
    expect(ev({ exclusions: ["unfamiliar_person_reactive"] }, p).verdict).toBe("incompatible");
  });
  it("recently adopted: individual facts clear it; no waiting period; unknown facts stay conditional", () => {
    const e = {
      exclusions: ["recently_adopted_not_settled", "crowd_sensitive", "unfamiliar_dog_reactive"],
    };
    const unknown = profile({ ...ADULT, recent: ["recent.getting_to_know"] });
    expect(ev(e, unknown).verdict).toBe("conditional");
    expect(ev(e, unknown).ask).toEqual(expect.arrayContaining(["dogs", "crowds"]));
    const known = profile({
      ...ADULT,
      recent: ["recent.getting_to_know"],
      "comfort.busierPlaces": ["comfort.busierPlaces.comfortable"],
      "comfort.unfamiliarDogs": ["comfort.unfamiliarDogs.comfortable"],
    });
    expect(ev(e, known).verdict).toBe("eligible");
    const kc = profile({ ...ADULT, recent: ["recent.known_comfortable"] });
    expect(ev(e, kc).ask).toEqual(expect.arrayContaining(["dogs", "crowds"])); // "I know what they enjoy" confirms no safety fact
    expect(
      ev({ exclusions: ["recently_adopted_not_settled"], recentlyAdoptedOk: true }, unknown)
        .verdict,
    ).toBe("eligible");
  });
  it("setting comfort and high exposure only block on an explicit uncomfortable fact", () => {
    const unc = profile({
      ...ADULT,
      "comfort.quietOutdoor": ["comfort.quietOutdoor.uncomfortable"],
    });
    expect(ev({ setting: "outdoor" }, unc).verdict).toBe("incompatible");
    expect(ev({ setting: "indoor" }, unc).verdict).toBe("eligible");
    expect(ev({ setting: "outdoor" }).verdict).toBe("eligible"); // unknown comfort never blocks
    const ppl = profile({
      ...ADULT,
      "comfort.unfamiliarPeople": ["comfort.unfamiliarPeople.uncomfortable"],
    });
    expect(
      ev({ exposure: { people: "high", dogs: "none", noise: "none", crowds: "none" } }, ppl)
        .verdict,
    ).toBe("incompatible");
  });
});

describe("fail closed", () => {
  it("unmapped material or clarification, unavailable edition, unknown token", () => {
    expect(ev({ materials: [mat({ cls: null })] }).verdict).toBe("incompatible");
    expect(ev({ clarify: [row({ kind: null })] }).verdict).toBe("incompatible");
    expect(ev({ availability: "held" }).verdict).toBe("incompatible");
    expect(ev({ rejected: true }).verdict).toBe("incompatible");
    expect(ev({ exclusions: ["some_new_token"] }).verdict).toBe("incompatible");
  });
});
