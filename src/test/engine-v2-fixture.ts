// Synthetic engine fixtures (no real library text). Editions default to a plain, fully compatible indoor version.
import type {
  EngineCore,
  EngineEdition,
  EngineLibrary,
  EngineMaterial,
  EngineClarify,
} from "../passport/v2/library";
import { applyQuiz, emptyProfile } from "../passport/v2/index";
import type { ProfileV2, QuizSelections, TodayV2 } from "../passport/v2/index";

export const NOW = Date.UTC(2026, 11, 2);
export const ALL5 = ["puppy", "young_adult", "adult", "mature", "senior"] as const;
export const mat = (o: Partial<EngineMaterial> = {}): EngineMaterial => ({
  key: "m" + Math.random().toString(36).slice(2, 8),
  cls: "household",
  equipKey: null,
  acquisition: "none",
  existingAcceptable: true,
  compat: null,
  severity: "practical",
  unknown: "disclose_only",
  ...o,
});
export const row = (o: Partial<EngineClarify> = {}): EngineClarify => ({
  key: "q" + Math.random().toString(36).slice(2, 8),
  kind: "quiz_fact",
  clarifyKey: null,
  also: [],
  severity: "safety_critical",
  ask: true,
  unknown: "conditional",
  rule: null,
  ...o,
});
export function ed(id: string, core: string, o: Partial<EngineEdition> = {}): EngineEdition {
  return {
    id: `${core}-V-${id}`,
    core,
    name: `Version ${id}`,
    availability: "available",
    rejected: false,
    lifeStages: [...ALL5],
    dogMobility: "any",
    ownerMobility: "any",
    setting: "indoor",
    transport: "none",
    durationMin: [10, 20],
    prepMin: 5,
    costUsd: [0, 0],
    physical: "minimal",
    engagement: "calm",
    rewards: ["companionship"],
    foodFreeOk: true,
    puppyBeforeVetClearanceOk: false,
    recentlyAdoptedOk: false,
    sitterOk: false,
    exclusions: [],
    supervision: "together",
    exposure: { people: "none", dogs: "none", noise: "none", crowds: "none" },
    environmentRequirements: [],
    materials: [],
    clarify: [],
    ownerMovement: [],
    ageDependent: null,
    ...o,
  };
}
export function core(
  slug: string,
  ref: string,
  eds: Partial<EngineEdition>[] | EngineEdition[],
  o: Partial<EngineCore> = {},
): EngineCore {
  const id = `lib-${slug}`;
  return {
    id,
    ref,
    title: slug,
    collection: "cozy-days-in",
    secondary: [],
    experienceType: "play",
    enjoyedMatches: [],
    caregiverOk: false,
    customerVisible: true,
    editions: eds.map((e, i) =>
      "id" in e && e.id?.includes("-V-") ? (e as EngineEdition) : ed(String(i + 1), id, e),
    ),
    ...o,
  };
}
export const lib = (...cores: EngineCore[]): EngineLibrary => ({ version: 1, cores });
export function profile(
  s: QuizSelections = {},
  today: TodayV2 = {},
  tweak?: (p: ProfileV2) => ProfileV2,
) {
  const r = applyQuiz(emptyProfile(), today, s, NOW);
  return { profile: tweak ? tweak(r.profile) : r.profile, today: r.today };
}
/** An adult with every listed concern attested "no" and ability full. */
export const ADULT: QuizSelections = {
  lifeStage: ["lifeStage.adult"],
  recent: ["recent.not_recent"],
  ability: ["ability.full"],
  concerns: ["concerns.none"],
};
