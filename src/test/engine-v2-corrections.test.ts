// Consultant corrections: owner movement, diet, strict spending, unknown life stage, clarification freshness and completeness.
import { describe, expect, it } from "vitest";
import {
  answerAsk,
  answerTodayAsk,
  emptyProfile,
  evaluateEdition,
  lifeStageDependent,
  recommend,
} from "../passport/v2/index";
import { OWNER_MOVEMENT, ownerRequirements } from "../passport/v2/owner-movement";
import type { EngineEdition } from "../passport/v2/library";
import { ADULT, NOW, core, ed, lib, mat, profile, row } from "./engine-v2-fixture";

const C = core("x", "A90", [{}]);
const ev = (e: Partial<EngineEdition>, p = profile(ADULT)) =>
  evaluateEdition(ed("t", "lib-x", e), C, { profile: p.profile, today: p.today, now: NOW });
const equip = (key: string, o: object = {}) =>
  mat({
    cls: "specialist",
    equipKey: key,
    acquisition: "if_not_owned",
    severity: "safety_critical",
    unknown: "ask_equipment",
    ...o,
  });
const own = (key: string, v: "have" | "none", spend = true, at = NOW) =>
  profile(ADULT, spend ? { spend: "none" } : {}, (q) => ({
    ...q,
    owner: { ...q.owner, equipment: { [key]: v } },
    updated: { ...q.updated, [`equip:${key}`]: at },
  }));

describe("owner movement is read from the resolved edition, not the tier", () => {
  it("a full_only tier does not imply sustained walking; only recorded requirements apply", () => {
    expect(ownerRequirements("lib-a-field-of-our-own-V-bookable-field", "full_only")).toEqual([
      { key: "standing", material: false },
      { key: "brief_walking", material: false },
    ]);
    expect(ownerRequirements("lib-our-first-trail-V-short-flat", "full_only")?.[0]?.key).toBe(
      "sustained_walking",
    );
    expect(ownerRequirements("lib-little-day-trip-V-small-town", "full_only")).toBeNull(); // unresolved
    expect(ownerRequirements("lib-never-seen-V-x", "full_only")).toBeNull(); // unlisted full_only is unresolved, not cleared
    expect(ownerRequirements("lib-never-seen-V-x", "limited_ok")).toEqual([]);
    expect(Object.keys(OWNER_MOVEMENT).length).toBeGreaterThanOrEqual(23);
  });
  it("an owner who cannot walk far can still be offered a brief-walking version; floor-level sitting excludes only on 'no'", () => {
    const brief = {
      ownerMobility: "full_only",
      ownerMovement: [{ key: "brief_walking" as const, material: false }],
    };
    const noFar = profile(ADULT, {}, (p) => ({
      ...p,
      owner: { ...p.owner, movement: { ...p.owner.movement, sustained_walking: "no" } },
    }));
    expect(ev(brief, noFar).verdict).toBe("eligible");
    const floor = { ownerMovement: [{ key: "floor" as const, material: false }] };
    expect(ev(floor).verdict).toBe("eligible");
    expect(ev(floor).needs.some((n) => n.key === "floor")).toBe(true);
  });
});

describe("no extra spending requires an achievable zero-purchase version", () => {
  const spend = profile(ADULT, { spend: "none" });
  it("a cost range starting at zero that needs a purchase is excluded", () => {
    const e = { costUsd: [0, 15] as [number, number], materials: [equip("supportive_harness")] };
    expect(ev(e, own("supportive_harness", "none")).verdict).toBe("incompatible");
    expect(ev(e, own("supportive_harness", "none")).bad[0]?.code).toBe(
      "today_spend:equipment_to_acquire",
    );
  });
  it("owned suitable equipment does not count as spending, whatever its price", () => {
    const e = { costUsd: [0, 200] as [number, number], materials: [equip("supportive_harness")] };
    expect(ev(e, own("supportive_harness", "have")).verdict).toBe("eligible");
  });
  it("optional purchases never exclude (cost range above zero, nothing required to buy)", () => {
    const r = ev({ costUsd: [0, 25] as [number, number], materials: [mat()] }, spend);
    expect(r.verdict).toBe("eligible");
  });
  it("an authored minimum cost excludes", () => {
    expect(ev({ costUsd: [5, 20] as [number, number] }, spend).verdict).toBe("incompatible");
  });
  it("transport: a car the owner has is not an additional purchase; unknown car access asks", () => {
    const car = { transport: "car_required", costUsd: [0, 10] as [number, number] };
    const has = profile(ADULT, { spend: "none", transport: "car" });
    expect(ev(car, has).verdict).toBe("eligible");
    expect(ev(car, spend).ask).toContain("car_available");
  });
  it("venue or entry charges: asked when they may apply; a fee excludes, no fee passes", () => {
    const venue = { setting: "venue", costUsd: [0, 12] as [number, number] };
    expect(ev(venue, spend).ask).toContain("fees");
    const noFee = {
      ...spend,
      profile: answerAsk(spend.profile, "fees", "compatible", NOW, "lib-x-V-t"),
    };
    expect(ev(venue, noFee).verdict).toBe("eligible");
    const fee = {
      ...spend,
      profile: answerAsk(spend.profile, "fees", "incompatible", NOW, "lib-x-V-t"),
    };
    expect(ev(venue, fee).verdict).toBe("incompatible");
    const feeRow = {
      clarify: [
        row({ kind: "precheck_practical", clarifyKey: null, ask: false, rule: "fees-policy" }),
      ],
    };
    expect(ev(feeRow, spend).ask).toContain("fees");
    expect(ev(feeRow, profile(ADULT)).verdict).toBe("eligible"); // spending not restricted: disclosed only
    expect(ev(feeRow, profile(ADULT)).prechecks).toContain("fees_not_included");
  });
  it("a fee confirmation is bound to its edition and never reused for another", () => {
    const venue = { setting: "venue" };
    const other = {
      ...spend,
      profile: answerAsk(spend.profile, "fees", "compatible", NOW, "lib-y-V-other"),
    };
    expect(ev(venue, other).ask).toContain("fees");
  });
  it("an explicit zero-cost alternative in the same core wins over a purchase version", () => {
    const l = lib(
      core("c", "A91", [
        { id: "x-1", costUsd: [0, 20], materials: [equip("tug_toy")] },
        { id: "x-2", costUsd: [0, 0] },
      ]),
    );
    const p = own("tug_toy", "none");
    const r = recommend(l, { profile: p.profile, today: p.today, now: NOW });
    expect(r.match?.editionId.endsWith("x-2")).toBe(true);
    expect(r.match?.reasons.map((x) => x.text)).toContain("No extra cost.");
  });
  it("unknown ownership clarifies (even for a practical item) and is never assumed owned or not owned", () => {
    const e = { materials: [equip("reflective_gear", { severity: "practical" })] };
    expect(ev(e, spend).ask).toContain("equip:reflective_gear");
    expect(ev(e, profile(ADULT)).verdict).toBe("eligible"); // spending unrestricted: disclosed as something to get
  });
  it("owned equipment confirmation goes stale and is re-asked", () => {
    const e = { materials: [equip("supportive_harness")] };
    const old = own("supportive_harness", "have", true, NOW - 400 * 86_400_000);
    expect(ev(e, old).ask).toContain("equip:supportive_harness");
  });
});

describe("diet: usual-food substitution only where the edition allows it", () => {
  const dietYes = profile({ ...ADULT, concerns: ["concerns.dietary"] }, {}, (p) => ({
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
  const food = [
    mat({ cls: "reward", compat: "diet", severity: "safety_critical", unknown: "ask_compat" }),
  ];
  it("prohibited or silent: excluded, a compatible confirmation does not substitute", () => {
    const confirmed = answerAsk(dietYes.profile, "diet", "compatible", NOW);
    expect(ev({ materials: food }, dietYes).verdict).toBe("incompatible");
    expect(ev({ materials: food }, { ...dietYes, profile: confirmed }).verdict).toBe(
      "incompatible",
    );
  });
  it("explicitly allowed: the owner's confirmation clears it; an incompatible answer is never overridden", () => {
    const e = { materials: food, clarify: [row({ clarifyKey: "diet" })] };
    expect(ev(e, dietYes).verdict).toBe("conditional");
    expect(
      ev(e, { ...dietYes, profile: answerAsk(dietYes.profile, "diet", "compatible", NOW) }).verdict,
    ).toBe("eligible");
    expect(
      ev(e, { ...dietYes, profile: answerAsk(dietYes.profile, "diet", "incompatible", NOW) })
        .verdict,
    ).toBe("incompatible");
  });
  it("a non-food version of the same core is preferred for a restricted diet", () => {
    const l = lib(
      core("d", "A92", [
        {
          id: "x-food",
          materials: food,
          clarify: [row({ clarifyKey: "diet" })],
          rewards: ["food_usual"],
        },
        { id: "x-nofood", rewards: ["companionship"] },
      ]),
    );
    const p = { ...dietYes, profile: answerAsk(dietYes.profile, "diet", "compatible", NOW) };
    expect(
      recommend(l, { profile: p.profile, today: p.today, now: NOW }).match?.editionId.endsWith(
        "x-nofood",
      ),
    ).toBe(true);
  });
});

describe("unknown life stage is never cleared by the all-stages label alone", () => {
  const unknown = profile({});
  const base = ed("t", "lib-x");
  it("independent only when indoor, undemanding, no puppy token and no age-dependent text", () => {
    expect(lifeStageDependent(base)).toBe(false);
    expect(ev({}, unknown).verdict).toBe("eligible");
    for (const o of [
      { ageDependent: "puppy session length differs" },
      { setting: "outdoor" },
      { setting: "either" },
      { setting: "venue" },
      { transport: "car_required" },
      { physical: "moderate" },
      { engagement: "active" },
      { dogMobility: "full_only" },
      { exclusions: ["unvaccinated_puppy"] },
    ] as Partial<EngineEdition>[]) {
      const r = ev(o, unknown);
      expect(r.ask, JSON.stringify(o)).toContain("life_stage");
      expect(r.verdict).toBe("conditional");
    }
  });
});

describe("clarification handling", () => {
  const dogs = { exclusions: ["unfamiliar_dog_reactive"] };
  it("skipped / 'not sure' leaves the fact unknown and the version conditional", () => {
    const a = answerAsk(profile(ADULT).profile, "dogs", "compatible", NOW);
    expect(ev(dogs, { profile: a, today: {} }).verdict).toBe("eligible");
    expect(ev(dogs, { profile: answerAsk(a, "dogs", "not_sure", NOW), today: {} }).verdict).toBe(
      "conditional",
    );
  });
  it("a changed answer replaces the old one", () => {
    const a = answerAsk(
      answerAsk(profile(ADULT).profile, "dogs", "compatible", NOW),
      "dogs",
      "incompatible",
      NOW + 1,
    );
    expect(ev(dogs, { profile: a, today: {} }).verdict).toBe("incompatible");
  });
  it("a previously confirmed fact that is now incompatible in the profile blocks (incompatible wins)", () => {
    const confirmed = answerAsk(profile(ADULT).profile, "dogs", "compatible", NOW);
    const edited = {
      ...confirmed,
      comfort: { ...confirmed.comfort, unfamiliarDogs: "uncomfortable" as const },
    };
    expect(ev(dogs, { profile: edited, today: {} }).verdict).toBe("incompatible");
  });
  it("temporary transport availability lives in today, is never stored, and a stored 'yes' for a car goes stale", () => {
    const car = { transport: "car_required" };
    const p = profile(ADULT);
    const today = answerTodayAsk({}, "car_available", "compatible");
    expect(today).toEqual({ transport: "car" });
    expect(ev(car, { profile: p.profile, today }).verdict).toBe("eligible");
    expect(ev(car, { profile: p.profile, today: {} }).ask).toContain("car_available"); // not remembered
    const stale = {
      ...p.profile,
      owner: { ...p.profile.owner, hasCar: "yes" as const },
      updated: { hasCar: NOW - 400 * 86_400_000 },
    };
    expect(ev(car, { profile: stale, today: {} }).ask).toContain("car_available");
    const fresh = { ...stale, updated: { hasCar: NOW - 5 * 86_400_000 } };
    expect(ev(car, { profile: fresh, today: {} }).verdict).toBe("eligible");
    expect(answerTodayAsk({ transport: "car" }, "car_available", "not_sure")).toEqual({});
  });
  it("a stale contextual confirmation is re-asked; an activity confirmation is bound to its edition", () => {
    const e = { clarify: [row({ clarifyKey: "settled" })] };
    const rw = profile({ ...ADULT, recent: ["recent.getting_to_know"] });
    const old = answerAsk(rw.profile, "settled", "compatible", NOW - 45 * 86_400_000);
    expect(ev(e, { profile: old, today: {} }).ask).toContain("settled"); // 30-day window
    const ok = answerAsk(rw.profile, "settled", "compatible", NOW - 5 * 86_400_000);
    expect(ev(e, { profile: ok, today: {} }).verdict).toBe("eligible");
    const sec = { exclusions: ["no_secure_space"] };
    const here = answerAsk(profile(ADULT).profile, "secure_space", "compatible", NOW, "lib-x-V-t");
    const there = answerAsk(
      profile(ADULT).profile,
      "secure_space",
      "compatible",
      NOW,
      "lib-y-V-other",
    );
    expect(ev(sec, { profile: here, today: {} }).verdict).toBe("eligible");
    expect(ev(sec, { profile: there, today: {} }).ask).toContain("secure_space");
  });
  it("no independently compatible alternative: ask (two at most), then stop; an alternative suppresses asking", () => {
    const only = lib(
      core("a", "A01", [
        { exclusions: ["crowd_sensitive", "noise_sensitive", "unfamiliar_dog_reactive"] },
      ]),
    );
    const p = profile(ADULT, {}, (q) => ({
      ...q,
      concerns: { ...q.concerns, noiseSensitive: "unknown" },
    }));
    const r1 = recommend(only, { profile: p.profile, today: {}, now: NOW });
    expect(r1.state).toBe("needs_clarification");
    expect(r1.ask.length).toBeLessThanOrEqual(2);
    expect(
      recommend(only, { profile: p.profile, today: {}, now: NOW, clarifyScreensShown: 2 }).state,
    ).toBe("no_match");
    const withAlt = lib(
      core("a", "A01", [{ exclusions: ["crowd_sensitive"] }]),
      core("b", "A02", [{}]),
    );
    const r2 = recommend(withAlt, { profile: p.profile, today: {}, now: NOW });
    expect(r2.state).toBe("match");
    expect(r2.ask).toEqual([]);
  });
});

describe("serialisation", () => {
  it("the empty profile round-trips through the strict schema", async () => {
    const { parseProfile } = await import("../passport/v2/index");
    expect(parseProfile(emptyProfile()).ok).toBe(true);
    expect(
      parseProfile({ ...emptyProfile(), owner: { ...emptyProfile().owner, mobility: "seated" } })
        .ok,
    ).toBe(false);
  });
});

describe("version choice is not biased to easier versions", () => {
  const demand = (e: string): Partial<EngineEdition> =>
    e === "a"
      ? { physical: "minimal", engagement: "calm" }
      : { physical: "moderate", engagement: "moderate" };
  it("equal versions are separated by the seeded hash, not by alphabetical id (easy 'a-' and demanding 'z-' both win)", () => {
    const cores = Array.from({ length: 16 }, (_, i) =>
      core(`t${i}`, `A${10 + i}`, [
        { id: `a-easy-${i}`, ...demand("a") },
        { id: `z-hard-${i}`, ...demand("z") },
      ]),
    );
    const p = profile(ADULT);
    const r = recommend(lib(...cores), { profile: p.profile, today: p.today, now: NOW });
    const winners = r.ranked.map((c) => c.editionId);
    expect(winners.some((w) => w.startsWith("a-easy"))).toBe(true);
    expect(winners.some((w) => w.startsWith("z-hard"))).toBe(true);
    const again = recommend(lib(...cores), { profile: p.profile, today: p.today, now: NOW });
    expect(again.ranked.map((c) => c.editionId)).toEqual(r.ranked.map((c) => c.editionId)); // still stable
  });
  it("cost ranks versions only when the owner expressed a spending preference", () => {
    const l = lib(
      core("c", "A01", [
        { id: "x-dear", costUsd: [0, 18] },
        { id: "x-cheap", costUsd: [0, 0] },
      ]),
    );
    const none = profile(ADULT);
    const ids = new Set<string>();
    for (const rotation of [0, 1, 2, 3, 4, 5, 6, 7]) {
      ids.add(
        recommend(l, { profile: none.profile, today: none.today, now: NOW, rotation }).match!
          .editionId,
      );
    }
    expect(ids.size).toBe(2); // no spending preference: cheaper is not "better"
    const little = profile(ADULT, { spend: "little" });
    expect(
      recommend(l, {
        profile: little.profile,
        today: little.today,
        now: NOW,
      }).match!.editionId.endsWith("x-cheap"),
    ).toBe(true);
  });
  it("interests and intention are never outranked by an easier version", () => {
    const l = lib(
      core("c", "A01", [
        { id: "x-easy", physical: "minimal", engagement: "calm", rewards: ["companionship"] },
        { id: "x-fit", physical: "low", engagement: "moderate", rewards: ["toy", "play"] },
      ]),
    );
    const p = profile({ ...ADULT, motivators: ["motivators.toys"] });
    expect(
      recommend(l, { profile: p.profile, today: p.today, now: NOW }).match!.editionId.endsWith(
        "x-fit",
      ),
    ).toBe(true);
  });
});

describe("stated motivators select between materially different versions", () => {
  const toyPlay = { rewards: ["toy", "play"] };
  const toyOnly = { rewards: ["toy", "companionship"] };
  const foodSearch = { rewards: ["food_usual", "sniffing"] };
  const pick = (
    l: ReturnType<typeof lib>,
    m: string[],
    extra: (p: ReturnType<typeof profile>["profile"]) => ReturnType<typeof profile>["profile"] = (
      p,
    ) => p,
  ) => {
    const p = profile({ ...ADULT, motivators: m.map((x) => `motivators.${x}`) }, {}, extra);
    return recommend(l, { profile: p.profile, today: p.today, now: NOW }).match!.editionId;
  };
  it("a version serving MORE of the stated motivators beats one serving fewer (a binary match let the hash decide)", () => {
    const l = lib(
      core("m", "A01", [
        { id: "x-toy-only", ...toyOnly },
        { id: "x-toy-play", ...toyPlay },
      ]),
    );
    expect(pick(l, ["toys", "play_together"]).endsWith("x-toy-play")).toBe(true);
  });
  it("toy-motivated and food-motivated owners get different versions of the same adventure", () => {
    const l = lib(
      core("m", "A01", [
        { id: "x-food", ...foodSearch },
        { id: "x-toy", ...toyOnly },
      ]),
    );
    expect(pick(l, ["toys"]).endsWith("x-toy")).toBe(true);
    expect(pick(l, ["usual_food"]).endsWith("x-food")).toBe(true);
  });
  it("a food motivator never selects a food version for a restricted diet; unknown motivators change nothing", () => {
    const l = lib(
      core("m", "A01", [
        { id: "x-food", ...foodSearch, foodFreeOk: true },
        { id: "x-toy", ...toyOnly },
      ]),
    );
    const dietYes = (p: ReturnType<typeof profile>["profile"]) => ({
      ...p,
      concerns: { ...p.concerns, dietary: "yes" as const },
    });
    const p = profile({ ...ADULT, motivators: ["motivators.usual_food"] }, {}, dietYes);
    const r = recommend(l, { profile: p.profile, today: p.today, now: NOW });
    expect(r.ranked[0]!.tuple[2]).toBe(0); // food motivator voided: no tilt toward food
    const a = profile({ ...ADULT, motivators: ["motivators.unsure"] });
    const b = profile(ADULT);
    const ra = recommend(l, { profile: a.profile, today: a.today, now: NOW }).ranked[0]!.tuple;
    const rb = recommend(l, { profile: b.profile, today: b.today, now: NOW }).ranked[0]!.tuple;
    expect(ra).toEqual(rb);
  });
});
