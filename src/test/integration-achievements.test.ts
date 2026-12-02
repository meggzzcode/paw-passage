// content/achievements.yml after the Phase 6 ladder decision. The live ladder (cutover flag off) is unchanged and is still pinned by
// passport-content.test.ts; here the NEW-library ladder, the retired 75 entry and the approved reward rules are pinned, and the
// yml is cross-checked against the derivation in save-v3/rewards.ts so the two cannot drift.
import { describe, expect, it } from "vitest";
import {
  achievements,
  allAchievements,
  ladderFor,
  retiredFor,
  rewardRules,
  stamps,
} from "../passport/content";
import { LADDER, HISTORICAL_MILESTONES, HISTORICAL_ONLY_STAMPS } from "../passport/save-v3/rewards";

const counts = (l: typeof allAchievements) =>
  l.filter((a) => a.kind === "count").map((a) => a.threshold);

describe("achievement ladders", () => {
  it("with the cutover flag off the active ladder is exactly the live one (default: no behavior change)", () => {
    expect(counts(achievements)).toEqual([1, 5, 10, 20, 30, 50, 75]);
    expect(achievements).toHaveLength(8);
  });
  it("the new-library ladder is 1, 5, 10, 20, 30, 40, 50 with Seasoned Explorer at 40 and Collection Complete", () => {
    const v2 = ladderFor(allAchievements, true);
    expect(counts(v2)).toEqual([1, 5, 10, 20, 30, 40, 50]);
    expect(v2.find((a) => a.threshold === 40)?.title).toBe("Seasoned Explorer");
    expect(v2.some((a) => a.kind === "collection-complete")).toBe(true);
  });
  it("matches the derivation in rewards.ts (same thresholds and titles)", () => {
    const v2 = ladderFor(allAchievements, true).filter((a) => a.kind === "count");
    expect(v2.map((a) => [a.threshold, a.title])).toEqual(LADDER.map((l) => [l.t, l.title]));
  });
  it("Passport Master (75) is retired after cutover but stays readable, with its derivation entry", () => {
    const retired = retiredFor(allAchievements, true);
    expect(retired.map((a) => [a.threshold, a.title])).toEqual(
      HISTORICAL_MILESTONES.map((m) => [m.t, m.title]),
    );
    expect(retiredFor(allAchievements, false)).toEqual([]);
    expect(allAchievements.some((a) => a.threshold === 75)).toBe(true);
  });
});

describe("approved reward rules", () => {
  it("define Memory Maker, Adventure Legend and the historical-holder-only Beach Explorer", () => {
    expect(rewardRules.map((r) => [r.slug, r.kind])).toEqual([
      ["memory-maker", "automatic"],
      ["adventure-legend", "automatic"],
      ["beach-explorer", "historical"],
    ]);
    const slugs = new Set(stamps.map((s) => s.slug));
    for (const r of rewardRules) expect(slugs.has(r.slug)).toBe(true);
    for (const s of HISTORICAL_ONLY_STAMPS)
      expect(rewardRules.find((r) => r.slug === s)?.kind).toBe("historical");
    expect(rewardRules[1]!.rule).toContain("40");
    for (const r of rewardRules) expect(r.rule).not.toMatch(/must|have to|required to/i); // never an obligation
  });
});
