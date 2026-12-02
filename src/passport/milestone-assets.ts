// Milestone badge art registry. The ladder and the earning logic (src/passport/save-v3/rewards.ts) are complete, including 40
// "Seasoned Explorer". The BADGE ART for 40 does not exist yet: it is a missing asset dependency. Until it does, the milestone is
// earned and shown as TEXT ONLY: no placeholder or borrowed artwork is ever rendered as the final badge. When the art is delivered,
// set `art` to its path and `assetPending` to false; nothing else changes.
import { LADDER } from "./save-v3/rewards";

export type MilestoneArt = { threshold: number; art: string | null; assetPending: boolean };

export const MILESTONE_ART: readonly MilestoneArt[] = [
  { threshold: 40, art: null, assetPending: true },
];

export type MilestoneDisplay = {
  threshold: number;
  title: string;
  badgeSrc: string | null;
  textOnly: boolean;
};

export function milestoneDisplay(threshold: number): MilestoneDisplay | null {
  const step = LADDER.find((l) => l.t === threshold);
  if (!step) return null;
  const reg = MILESTONE_ART.find((m) => m.threshold === threshold);
  const pending = reg?.assetPending === true || (reg !== undefined && !reg.art);
  return {
    threshold,
    title: step.title,
    badgeSrc: pending ? null : (reg?.art ?? null),
    textOnly: pending,
  };
}
