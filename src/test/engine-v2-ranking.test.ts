import { describe, expect, it } from "vitest";
import { findAnother, recommend } from "../passport/v2/index";
import { ADULT, NOW, core, lib, profile } from "./engine-v2-fixture";

const run = (
  l: ReturnType<typeof lib>,
  p: ReturnType<typeof profile>,
  o: Record<string, unknown> = {},
) => recommend(l, { profile: p.profile, today: p.today, now: NOW, ...o });
const names = (r: ReturnType<typeof run>) => r.ranked.map((c) => c.coreId.slice(4));

describe("priority order", () => {
  const l = lib(
    core("learn-only", "A01", [{}], { experienceType: "learning" }),
    core("enjoyed-only", "A02", [{}], { enjoyedMatches: ["sniffing"] }),
    core("neither", "A03", [{}]),
  );
  it("today's intention outranks an enjoyed-activity match", () => {
    const p = profile({ ...ADULT, enjoy: ["enjoy.sniffing"] }, { intention: "learn" });
    expect(names(run(l, p))[0]).toBe("learn-only");
  });
  it("without an intention the enjoyed match leads", () => {
    const p = profile({ ...ADULT, enjoy: ["enjoy.sniffing"] });
    expect(names(run(l, p))[0]).toBe("enjoyed-only");
  });
  it("compatible motivators count; a restricted diet voids a food motivator", () => {
    const l2 = lib(
      core("food", "A04", [{ rewards: ["food_usual"] }]),
      core("plain", "A05", [{ rewards: ["companionship"] }]),
    );
    const p = profile({ ...ADULT, motivators: ["motivators.usual_food"] });
    expect(names(run(l2, p))[0]).toBe("food");
    const d = profile({ ...ADULT, motivators: ["motivators.usual_food"] }, {}, (q) => ({
      ...q,
      concerns: { ...q.concerns, dietary: "yes" },
    }));
    expect(run(l2, d).ranked.find((c) => c.coreId === "lib-food")?.tuple[2]).toBe(0);
  });
  it("is stable across renders and identical inputs", () => {
    const many = lib(...Array.from({ length: 12 }, (_, i) => core(`c${i}`, `A${10 + i}`, [{}])));
    const p = profile(ADULT);
    expect(names(run(many, p))).toEqual(names(run(many, p)));
    expect(new Set(names(run(many, p))).size).toBe(12);
  });
});

describe("feedback and repeats", () => {
  const l = lib(core("a", "A01", [{}]), core("b", "A02", [{}]), core("c", "A03", [{}]));
  const p = profile(ADULT);
  it("not for us: suppressed from ordinary results, browsable, cleared by removing it", () => {
    const r = run(l, p, { history: { notForUs: ["lib-a"] } });
    expect(names(r)).not.toContain("a");
    expect(r.suppressed.map((c) => c.coreId)).toEqual(["lib-a"]);
    const browse = run(l, p, { history: { notForUs: ["lib-a"] }, mode: "browse" });
    expect(browse.ranked.find((c) => c.coreId === "lib-a")?.flag).toBe("not_for_us");
    expect(names(run(l, p, { history: { notForUs: [] } }))).toContain("a");
  });
  it("completed adventures go to Do it again, not the default match; when only repeats remain the state says so", () => {
    const r = run(l, p, { history: { done: ["lib-a", "lib-b"] } });
    expect(names(r)).toEqual(["c"]);
    expect(r.repeatable.map((c) => c.coreId).sort()).toEqual(["lib-a", "lib-b"]);
    expect(run(l, p, { history: { done: ["lib-a", "lib-b", "lib-c"] } }).state).toBe(
      "only_repeats",
    );
    expect(
      run(l, p, { history: { done: ["lib-a"] }, mode: "repeat" }).ranked.map((c) => c.coreId),
    ).toEqual(["lib-a"]);
  });
  it("saved or started compatible cores lead the default list; liked outranks neutral on a tie", () => {
    expect(names(run(l, p, { history: { started: ["lib-c"] } }))[0]).toBe("c");
    const t = lib(core("x", "A01", [{}]), core("y", "A02", [{}]));
    expect(names(run(t, p, { history: { liked: ["lib-y"] } }))[0]).toBe("y");
  });
  it("find another excludes the shown candidate and reports honestly when none remains", () => {
    const one = lib(core("solo", "A01", [{}]));
    const first = run(one, p);
    expect(first.state).toBe("match");
    const next = findAnother(one, { profile: p.profile, today: p.today, now: NOW }, "lib-solo");
    expect(next.state).toBe("no_match");
    expect(next.reason).toBe("no_alternative");
    const r = run(l, p);
    expect(
      findAnother(l, { profile: p.profile, today: p.today, now: NOW }, r.match!.coreId).match
        ?.coreId,
    ).not.toBe(r.match!.coreId);
  });
});

describe("clarification, relaxation and no-match", () => {
  it("asks at most two questions and stops after two clarification screens", () => {
    const l = lib(
      core("q", "A01", [
        {
          exclusions: ["crowd_sensitive", "unfamiliar_dog_reactive", "unfamiliar_person_reactive"],
        },
      ]),
    );
    const p = profile(ADULT);
    const r = run(l, p);
    expect(r.state).toBe("needs_clarification");
    expect(r.ask.length).toBe(2);
    const stop = run(l, p, { clarifyScreensShown: 2 });
    expect(stop.state).toBe("no_match");
    expect(stop.reason).toBe("clarification_limit");
  });
  it("an independently compatible alternative beats repeated clarification", () => {
    const l = lib(core("q", "A01", [{ exclusions: ["crowd_sensitive"] }]), core("ok", "A02", [{}]));
    const r = run(l, profile(ADULT));
    expect(r.state).toBe("match");
    expect(r.match?.coreId).toBe("lib-ok");
    expect(r.ask).toEqual([]);
  });
  it("no incompatible base fallback: a core whose every edition is incompatible is never returned", () => {
    const l = lib(core("bad", "A01", [{ lifeStages: ["senior"] }, { lifeStages: ["puppy"] }]));
    const r = run(l, profile(ADULT));
    expect(r.state).toBe("no_match");
    expect(r.ranked).toEqual([]);
    expect(r.incompatible[0]?.coreId).toBe("lib-bad");
  });
  it("filters-too-narrow lists the relaxable filter; relaxing it yields a match", () => {
    const l = lib(core("long", "A01", [{ durationMin: [30, 60] }]));
    const p = profile(ADULT, { time: "lt15" });
    const r = run(l, p);
    expect(r.state).toBe("no_match");
    expect(r.reason).toBe("filters_too_narrow");
    expect(r.relax).toEqual(["time"]);
    expect(run(l, profile(ADULT, { time: "flexible" })).state).toBe("match");
  });
  it("held, pending and invisible content is never recommended", () => {
    const l = lib(
      core("hidden", "A01", [{}], { customerVisible: false }),
      core("held", "A02", [{ availability: "held" }]),
    );
    expect(run(l, profile(ADULT)).state).toBe("no_match");
  });
});

describe("reasons are factual", () => {
  it("at most three, each from a defined source, none from unknown fields, no enjoyment claims", () => {
    const l = lib(
      core("r", "A01", [{ setting: "indoor", rewards: ["toy"], sitterOk: true, costUsd: [0, 0] }], {
        enjoyedMatches: ["toy_play"],
      }),
    );
    const p = profile(
      { ...ADULT, enjoy: ["enjoy.toys"], motivators: ["motivators.toys"] },
      {
        intention: "fun_home",
        time: "15_30",
        spend: "none",
        caregiver: "sitter",
        setting: "indoor",
      },
    );
    const m = run(l, p, { history: { done: [], liked: ["lib-r"] } }).match!;
    expect(m.reasons.length).toBe(3);
    for (const r of m.reasons) {
      expect(r.source).toMatch(/^(profile|today|history)\./);
      expect(r.text).not.toMatch(/love|perfect|guarantee|safe|will enjoy/i);
    }
    const bare = run(l, profile(ADULT)).match!;
    expect(bare.reasons).toEqual([]); // nothing was stated, so nothing is claimed
  });
});
