// Rewards for the screens: the forward derivation of src/passport/save-v3/rewards.ts (computed on read, never stored, so it cannot
// be double awarded), fed from the local Save. The local Save keeps the v2 memory MIRROR (one text per adventure), which is turned
// into journal-shaped rows here so Memory Maker counts distinct completed adventures with a written memory.
import type { Save } from "@/passport/progress";
import { getWireSave } from "@/passport/local-store";
import {
  LADDER,
  computeEarned,
  type CoreInfo,
  type EarnedView,
  type RewardContext,
} from "@/passport/save-v3/rewards";
import type { SaveV3 } from "@/passport/save-v3/types";
import type { PremiumCore } from "./api";

export { LADDER };

export function rewardContextFrom(premium: readonly PremiumCore[]): RewardContext {
  const cores: CoreInfo[] = premium.map((c) => ({
    id: c.id,
    stamps: c.stamps ?? [],
    collection: c.collection,
    counted: true,
  }));
  return { cores, cutoverAt: Number.MAX_SAFE_INTEGER };
}

export function asSaveV3(save: Save): SaveV3 {
  const wire = getWireSave() as unknown as Partial<SaveV3>;
  const journal: SaveV3["journal"] = { ...(wire.journal ?? {}) };
  if (Object.keys(journal).length === 0) {
    for (const [adv, m] of Object.entries(save.memories)) {
      const id = `m-mirror-${adv}`.slice(0, 40);
      journal[id] = {
        id,
        adventure: adv,
        kind: "memory",
        text: m.text,
        created: m.at,
        edited: m.at,
        deleted: 0,
      } as SaveV3["journal"][string];
    }
  }
  return {
    ...(save as unknown as SaveV3),
    v: 3,
    journal,
    ...(wire.earned ? { earned: wire.earned } : {}),
  } as SaveV3;
}

export function earnedFor(save: Save, premium: readonly PremiumCore[]): EarnedView {
  return computeEarned(asSaveV3(save), rewardContextFrom(premium));
}

/** What a completion changed, from two derivations: nothing is invented, and a repeat shows no new credit. */
export function newlyEarned(
  before: EarnedView,
  after: EarnedView,
): { stamps: string[]; milestones: number[] } {
  return {
    stamps: after.stamps.filter((s) => !before.stamps.includes(s)),
    milestones: after.milestones.filter((m) => !before.milestones.includes(m)),
  };
}
