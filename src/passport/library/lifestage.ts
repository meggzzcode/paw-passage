// Life-stage normalization: customer options (Prompt 07) to the editorial eligibility values. Exact, never collapsed.
//   puppy        -> editorial puppy                      (direct)
//   young_adult  -> editorial young_adult                (direct)
//   adult        -> editorial adult (direct); editorial mature (conditional: ask whether the dog is in later adult years)
//   senior       -> editorial senior                     (direct)
//   unknown      -> qualifies only when the edition lists all five editorial stages (no life-stage dependency); otherwise ask
// An unknown life stage is never treated as any particular stage, and `mature` is never inferred from age alone.
import { LIFE_STAGES } from "./vocab.ts";
import type { CustomerLifeStage, LifeStage } from "./vocab.ts";

export type StageMatch = "direct" | "conditional" | "no";
export type UnknownStage = "qualifies" | "ask";
export interface LifeStageMatch {
  puppy: StageMatch;
  young_adult: StageMatch;
  adult: StageMatch;
  senior: StageMatch;
  unknown: UnknownStage;
}
export function lifeStageMatch(stages: readonly LifeStage[]): LifeStageMatch {
  const has = (s: LifeStage) => stages.includes(s);
  return {
    puppy: has("puppy") ? "direct" : "no",
    young_adult: has("young_adult") ? "direct" : "no",
    adult: has("adult") ? "direct" : has("mature") ? "conditional" : "no",
    senior: has("senior") ? "direct" : "no",
    unknown: stages.length > 0 && LIFE_STAGES.every((s) => has(s)) ? "qualifies" : "ask",
  };
}
export function matchFor(m: LifeStageMatch, stage: CustomerLifeStage): StageMatch | UnknownStage {
  return m[stage];
}
