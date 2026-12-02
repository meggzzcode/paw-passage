import { describe, expect, it } from "vitest";
import { QUIZ_MAPPING, QUIZ_QUESTIONS, applyQuiz, emptyProfile } from "../passport/v2/index";
import { NOW } from "./engine-v2-fixture";

const run = (s: Record<string, string[]>, p = emptyProfile()) => applyQuiz(p, {}, s, NOW);

describe("quiz definition and mapping table", () => {
  it("every option has exactly one mapping row and ids are unique", () => {
    const ids = QUIZ_QUESTIONS.flatMap((q) => q.options.map((o) => o.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(QUIZ_MAPPING.map((r) => r.optionId)).toEqual(ids);
    for (const r of QUIZ_MAPPING) {
      expect(r.hard).toBeTruthy();
      expect(["D", "T"]).toContain(r.kind);
    }
  });
  it("five screens; comfort is one compact grid with three states per dimension", () => {
    expect(new Set(QUIZ_QUESTIONS.map((q) => q.screen))).toEqual(new Set([1, 2, 3, 4, 5]));
    const grid = QUIZ_QUESTIONS.filter((q) => q.group === "comfort");
    expect(grid).toHaveLength(5);
    for (const q of grid)
      expect(q.options.map((o) => o.id.split(".").pop())).toEqual([
        "comfortable",
        "uncomfortable",
        "not_sure",
      ]);
    expect(new Set(grid.map((q) => q.screen))).toEqual(new Set([4]));
  });
  it("durable answers never write today's circumstances and vice versa", () => {
    for (const q of QUIZ_QUESTIONS)
      for (const o of q.options)
        for (const e of o.effects) expect(e.path.startsWith("today.")).toBe(!q.durable);
  });
});

describe("answer semantics", () => {
  it("comfortable and uncomfortable are both expressible per dimension", () => {
    const r = run({
      "comfort.unfamiliarPeople": ["comfort.unfamiliarPeople.uncomfortable"],
      "comfort.quietOutdoor": ["comfort.quietOutdoor.comfortable"],
    });
    expect(r.profile.comfort.unfamiliarPeople).toBe("uncomfortable");
    expect(r.profile.comfort.quietOutdoor).toBe("comfortable");
    expect(r.profile.comfort.busierPlaces).toBe("unknown");
  });
  it("'None that I'm aware of' attests the six concerns only and never sets comfort", () => {
    const r = run({ concerns: ["concerns.none"] });
    expect(r.profile.concerns.dietary).toBe("no");
    expect(r.profile.concerns.noiseSensitive).toBe("no");
    expect(Object.values(r.profile.comfort)).toEqual(Array(5).fill("unknown"));
    expect(r.profile.concerns.heatVulnerable).toBe("unknown");
  });
  it("selected concerns stay yes; unselected ones stay unknown; sensitivity beats a compatible crowd answer", () => {
    const r = run({
      "comfort.busierPlaces": ["comfort.busierPlaces.comfortable"],
      concerns: ["concerns.guarding", "concerns.sensitivity"],
    });
    expect(r.profile.concerns.guarding).toBe("yes");
    expect(r.profile.concerns.chewing).toBe("unknown");
    expect(r.profile.concerns.noiseSensitive).toBe("yes");
    expect(r.profile.comfort.busierPlaces).toBe("uncomfortable");
  });
  it("preferences never establish equipment or dietary suitability", () => {
    const r = run({
      enjoy: ["enjoy.food_puzzles", "enjoy.toys"],
      motivators: ["motivators.usual_food", "motivators.toys"],
    });
    expect(r.profile.concerns.dietary).toBe("unknown");
    expect(r.profile.concerns.chewing).toBe("unknown");
    expect(r.profile.owner.equipment).toEqual({});
  });
  it("editing replaces, 'not sure' clears prior certainty and its clarification, skipping changes nothing", () => {
    const a = run({
      lifeStage: ["lifeStage.adult"],
      concerns: ["concerns.guarding"],
      ability: ["ability.limited"],
    });
    a.profile.clarifications["guarding"] = { a: "compatible", at: NOW };
    const b = applyQuiz(a.profile, {}, { concerns: ["concerns.chewing"] }, NOW + 1);
    expect(b.profile.concerns.guarding).toBe("unknown"); // unselected "yes" is cleared, never turned into "no"
    expect(b.profile.concerns.chewing).toBe("yes");
    expect(b.profile.clarifications["guarding"]).toBeUndefined(); // no stale contradictory fact
    const c = applyQuiz(b.profile, {}, { ability: ["ability.not_sure"] }, NOW + 2);
    expect(c.profile.ability).toBe("unknown");
    const d = applyQuiz(c.profile, {}, {}, NOW + 3);
    expect(d.profile).toEqual(c.profile);
    const e = applyQuiz(c.profile, {}, { concerns: ["concerns.not_sure"] }, NOW + 4);
    expect(e.profile.concerns.chewing).toBe("unknown");
  });
  it("enjoy and motivators: 'unsure' is exclusive and clears; today's answers never enter the profile", () => {
    const a = run({ enjoy: ["enjoy.sniffing", "enjoy.quiet"] });
    expect(a.profile.enjoy).toEqual(["sniffing", "quiet"]);
    const b = applyQuiz(a.profile, {}, { enjoy: ["enjoy.unsure"] }, NOW);
    expect(b.profile.enjoy).toEqual([]);
    expect(b.profile.enjoyUnsure).toBe(true);
    const t = run({
      intention: ["intention.quick"],
      time: ["time.lt15"],
      spend: ["spend.none"],
      caregiver: ["caregiver.sitter"],
    });
    expect(t.today).toEqual({
      intention: "quick",
      time: "lt15",
      spend: "none",
      caregiver: "sitter",
    });
    expect(t.profile).toEqual(emptyProfile());
  });
  it("a changed fact clears its mapped clarification; an unchanged resubmission keeps it", () => {
    const a = run({ concerns: ["concerns.none"] });
    a.profile.clarifications["diet"] = { a: "compatible", at: NOW };
    expect(
      applyQuiz(a.profile, {}, { concerns: ["concerns.none"] }, NOW + 1).profile.clarifications[
        "diet"
      ],
    ).toBeDefined();
    expect(
      applyQuiz(a.profile, {}, { concerns: ["concerns.dietary"] }, NOW + 1).profile.clarifications[
        "diet"
      ],
    ).toBeUndefined();
  });
});
