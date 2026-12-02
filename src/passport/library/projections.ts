// Separate allow-listed projections (Prompt 09 section 10). Public objects are built field by field from the discovery card
// (section A); nothing is copied from a card and hidden. A22 and A26 (EXCLUDED_REFS) and every non-available core never appear in
// any customer-facing projection. The premium projection holds complete resolved instructions and stays in the server-only/local area.
import type { RawCore } from "./parse.ts";
import type { CoreRecord, EditionRecord, Issue, PublicCard } from "./types.ts";
import { overlapRun, wordCount } from "./text.ts";
import { lifeStageMatch } from "./lifestage.ts";

/** Keys that must never appear in a public object (extends the existing previews.ts list with the library's own field names). */
export const PUBLIC_FORBIDDEN_KEYS = [
  "steps",
  "instructions",
  "edition",
  "editions",
  "ending",
  "pause",
  "capture",
  "safety",
  "specifics",
  "intro",
  "before",
  "memoryPrompt",
  "keepsakeHeadline",
] as const;
export const EXCERPT_MAX_WORDS = 90;

export function buildPublicCard(
  raw: RawCore,
  core: CoreRecord,
  previewCandidate: boolean,
): { card: PublicCard | null; issues: Issue[] } {
  const A = raw.fieldsA;
  const issues: Issue[] = [];
  const excerpt = A["Public preview excerpt"] ?? "";
  if (wordCount(excerpt) > EXCERPT_MAX_WORDS)
    issues.push({ code: "excerpt_too_long", detail: `${wordCount(excerpt)} words` });
  // the partial preview must not reproduce the paid sequence: no 12-word run shared with any paid section
  const paid = [
    raw.sections["B"],
    raw.sections["C"],
    raw.sections["D"],
    raw.sections["E"],
    raw.sections["F"],
    raw.sections["G"],
    raw.sections["H"],
    raw.sections["I"],
  ]
    .map((s) => (s ?? []).join("\n"))
    .join("\n");
  const ov = overlapRun(excerpt, paid, 12);
  if (ov)
    issues.push({
      code: "excerpt_overlaps_paid_text",
      detail: `shares a 12-word run (${ov.length} chars)`,
    });
  if (issues.length) return { card: null, issues };
  const card: PublicCard = {
    id: core.id,
    title: A["Title"] ?? core.title,
    collection: core.collection,
    hook: A["Hook"] ?? "",
    synopsis: A["Synopsis"] ?? "",
    excerpt,
    duration: A["Duration"] ?? "",
    preparation: A["Preparation"] ?? "",
    cost: A["Expected cost"] ?? "",
    setting: A["Setting"] ?? "",
    requiredEquipment: A["Required equipment"] ?? A["Equipment or venue requirements"] ?? "",
    additionalEquipmentCost: A["Additional equipment cost"] ?? "",
    supervision: A["Supervision"] ?? "",
    essentialSuitability: A["Essential suitability"] ?? "",
    structured: {
      setting: core.setting,
      durationMin: core.durationMin,
      prepMin: core.prepMin,
      costUsd: core.costUsd,
      transport: core.transport,
    },
    previewCandidate,
  };
  return { card, issues };
}

export function premiumProjection(
  raws: Map<string, RawCore>,
  cores: CoreRecord[],
  editions: EditionRecord[],
) {
  return cores
    .filter((c) => c.customerVisible)
    .map((c) => {
      const raw = raws.get(c.id)!;
      return {
        id: c.id,
        collection: c.collection,
        title: c.title,
        intro: (raw.sections["B"] ?? []).join(" ").trim(),
        before: (raw.sections["C"] ?? []).filter((l) => l.trim()).map((l) => l.replace(/^- /, "")),
        coreSteps: raw.stepsD,
        memoryPrompt: (raw.sections["H"] ?? [])
          .filter((l) => l.trim())
          .map((l) => l.replace(/^- /, "")),
        editions: editions
          .filter((e) => e.core === c.id && e.availability === "available" && e.instructions)
          .map((e) => ({
            id: e.id,
            name: e.name,
            instructions: e.instructions,
            materials: e.materials.map((m) => m.text),
            clarify: e.clarify.map((q) => ({ key: q.key, text: q.text })),
          })),
      };
    });
}

/** Facts for the match engine. No prose (clarification wording is looked up in the premium projection by hash key). */
export function eligibilityProjection(cores: CoreRecord[], editions: EditionRecord[]) {
  return cores
    .filter((c) => c.customerVisible)
    .map((c) => ({
      id: c.id,
      collection: c.collection,
      secondary: c.secondary,
      stamps: c.stampMap,
      keepsake: { family: c.keepsake.family, theme: c.keepsake.themeResolved },
      editions: editions
        .filter((e) => e.core === c.id && e.availability === "available")
        .map((e) => ({
          id: e.id,
          lifeStages: e.lifeStages,
          lifeStagesCode: e.lifeStagesCode,
          lifeStageMatch: lifeStageMatch(e.lifeStages),
          dogMobility: e.dogMobility,
          ownerMobility: e.ownerMobility,
          setting: e.setting,
          transport: e.transport,
          durationMin: e.durationMin,
          prepMin: e.prepMin,
          costUsd: e.costUsd,
          physical: e.physical,
          engagement: e.engagement,
          rewards: e.rewards,
          foodFreeOk: e.foodFreeOk,
          puppyBeforeVetClearanceOk: e.puppyBeforeVetClearanceOk,
          recentlyAdoptedOk: e.recentlyAdoptedOk,
          sitterOk: e.sitterOk,
          supervision: e.supervision,
          exclusions: e.exclusions,
          exposure: e.exposure,
          exposureSource: e.exposureSource,
          materials: e.materials.map((m) => ({
            key: m.key,
            cls: m.d?.cls ?? null,
            equipKey: m.d?.equipKey ?? null,
            acquisition: m.d?.acquisition ?? null,
            compat: m.d?.compat ?? null,
            severity: m.d?.severity ?? null,
            unknown: m.d?.unknown ?? null,
          })),
          clarify: e.clarify.map((q) => ({
            key: q.key,
            kind: q.d?.kind ?? null,
            clarifyKey: q.d?.key ?? null,
            also: q.d?.also ?? [],
            severity: q.d?.severity ?? null,
            ask: q.d?.ask ?? false,
            unknown: q.d?.unknown ?? null,
          })),
        })),
    }));
}
