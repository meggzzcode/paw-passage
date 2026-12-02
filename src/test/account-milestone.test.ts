// Milestone 40 "Seasoned Explorer": the logic is live and tested now; the badge ART is a missing asset dependency, so display is gated
// by an explicit asset-pending flag and renders the milestone as TEXT with no badge (no placeholder art, no new subsystem).
import { describe, expect, it } from "vitest";
import {
  LADDER,
  LADDER_THRESHOLDS,
  computeEarned,
  type RewardContext,
} from "../passport/save-v3/rewards";
import { emptySaveV3 } from "../passport/save-v3/upgrade";
import { add } from "../passport/progress";
import { MILESTONE_ART, milestoneDisplay } from "../passport/milestone-assets";

const ctx = (n: number): RewardContext => ({
  cores: Array.from({ length: n }, (_, i) => ({
    id: `lib-t${String(i).padStart(3, "0")}`,
    stamps: [],
    collection: "c",
    counted: true,
  })),
  cutoverAt: Number.MAX_SAFE_INTEGER,
});
const withDone = (n: number) => {
  let s = emptySaveV3();
  for (let i = 0; i < n; i++)
    s = { ...s, done: add(s.done, `lib-t${String(i).padStart(3, "0")}`, 1000 + i) };
  return s;
};

describe("milestone 40", () => {
  it("is on the ladder between 30 and 50 and keeps its title", () => {
    expect(LADDER_THRESHOLDS).toEqual([1, 5, 10, 20, 30, 40, 50]);
    expect(LADDER.find((l) => l.t === 40)?.title).toBe("Seasoned Explorer");
  });
  it("is earned at exactly 40 completions, not at 39, and the next step then points at 50", () => {
    expect(computeEarned(withDone(39), ctx(60)).milestones).not.toContain(40);
    const e = computeEarned(withDone(40), ctx(60));
    expect(e.milestones).toContain(40);
    expect(e.next).toBe(50);
  });
  it("is derived, so it comes back from the synced record (done set) on any device without being stored", () => {
    const wire = JSON.parse(JSON.stringify(withDone(40)));
    expect(wire.earned).toBeUndefined();
    expect(computeEarned(wire, ctx(60)).milestones).toContain(40);
  });
  it("shows as text only while the art is pending: no badge source, explicit flag, no placeholder", () => {
    expect(MILESTONE_ART.find((m) => m.threshold === 40)).toEqual({
      threshold: 40,
      art: null,
      assetPending: true,
    });
    expect(milestoneDisplay(40)).toEqual({
      threshold: 40,
      title: "Seasoned Explorer",
      badgeSrc: null,
      textOnly: true,
    });
  });
  it("other milestones are not gated by the 40 flag", () => {
    expect(milestoneDisplay(30)?.textOnly).toBe(false);
    expect(milestoneDisplay(41)).toBeNull();
  });
});
