// Stages 2-5 and 8-10: normalization, metadata validation, instruction extraction, edition inheritance resolution, release status
// evaluation, stamp and keepsake validation. Every stage fails closed: a record with an issue is `rejected` and treated as held;
// a record whose prerequisite cannot be established is `pending_verification`. Nothing becomes available by default.
import type { ParsedLibrary, RawCore, RawEdition } from "./parse.ts";
import { MetaCoreSchema, MetaEditionSchema } from "./schema.ts";
import type { MetaCore, MetaEdition } from "./schema.ts";
import { classifyClarify, classifyMaterial, textKey } from "./maps.ts";
import { scanText, reviewKey } from "./held-scan.ts";
import type { HeldReviews } from "./held-scan.ts";
import { unresolvedTokens, wordCount } from "./text.ts";
import {
  CORE_STATUS_VALUES,
  COLLECTION_NAME_MAP,
  EDITION_HOLDS,
  EDITION_STATUS_MAP,
  EXCLUDED_REFS,
  ID_EDITION_RE,
  LIFE_STAGE_TO_CODE,
} from "./vocab.ts";
import type { Availability, CollectionId, Registry } from "./vocab.ts";
import type {
  ClarifyRow,
  CoreRecord,
  EditionRecord,
  Issue,
  MaterialRow,
  ResolvedInstructions,
  ResolvedStep,
} from "./types.ts";

const zodIssues = (e: { issues: { path: PropertyKey[]; message: string }[] }): Issue[] =>
  e.issues.map((i) => ({
    code: "schema",
    detail: `${i.path.map(String).join(".") || "(root)"}: ${i.message}`,
  }));

function normCollection(name: string): CollectionId | null {
  return COLLECTION_NAME_MAP[name.trim()] ?? null;
}

/** Compact editions: clause indexes (1-based, before merging) that continue the previous clause rather than start a new step, after
 *  reading the original sentence. Formatting only: no wording is added or removed beyond a leading "then"/"and". */
export const COMPACT_MERGES: Readonly<Record<string, readonly number[]>> = {
  "lib-where-our-story-started-V-accessible-gentle": [2],
  "lib-backyard-festival-V-gentle": [2],
};
export function splitProseSequence(
  s: string,
  editionId = "",
): { steps: string[]; lossless: boolean } {
  // Compact editions give "Resolved sequence: a, b, c. Notes." The first sentence is the sequence; its comma or semicolon separated clauses are the steps.
  const first = (s.split(/(?<=[.!?])\s+/)[0] ?? s).replace(/[.]$/, "");
  const clauses = first
    .split(/[,;]\s+/)
    .map((x) => x.trim())
    .filter(Boolean);
  const merge = new Set(COMPACT_MERGES[editionId] ?? []);
  const merged: string[] = [];
  clauses.forEach((c, i) => {
    if (merge.has(i + 1) && merged.length) merged[merged.length - 1] += ", " + c;
    else merged.push(c);
  });
  let stripped = 0;
  const steps = merged.map((c) => c.replace(/^(?:then|and)\s+/i, () => (stripped++, "")));
  const lossless = wordCount(steps.join(" ")) + stripped === wordCount(first);
  return { steps, lossless };
}

export function resolveInstructions(
  core: RawCore,
  ed: RawEdition,
): { instructions: ResolvedInstructions | null; issues: Issue[] } {
  const issues: Issue[] = [];
  let form: ResolvedInstructions["form"] | null = null;
  let steps: ResolvedStep[] = [];
  let specifics: string | null = null;
  const contiguous = (ss: { n: number }[]) => ss.every((s, i) => s.n === i + 1);
  if (ed.steps.length > 0) {
    form = "numbered";
    steps = ed.steps.map((s) => ({ n: s.n, heading: s.heading, body: s.body }));
  } else if (ed.proseSequence) {
    form = "prose_clauses";
    const sp = splitProseSequence(ed.proseSequence, ed.id);
    if (!sp.lossless)
      issues.push({
        code: "compact_not_lossless",
        detail: "clauses do not reproduce the original sequence",
      });
    steps = sp.steps.map((b, i) => ({ n: i + 1, heading: null, body: b }));
    const rest = ed.proseSequence
      .split(/(?<=[.!?])\s+/)
      .slice(1)
      .join(" ")
      .trim();
    specifics = rest || null;
  } else if (ed.inheritsCoreSteps) {
    form = "inherits_core";
    steps = core.stepsD.map((s) => ({ n: s.n, heading: s.heading, body: s.body }));
    specifics = ed.specifics;
    if (!specifics || specifics.length < 20)
      issues.push({
        code: "inheritance_without_specifics",
        detail: "edition declares core steps but gives no edition specifics",
      });
  }
  if (!form)
    return {
      instructions: null,
      issues: [
        {
          code: "no_instruction_sequence",
          detail: "no numbered steps, compact sequence or declared inheritance",
        },
      ],
    };
  if (steps.length < 3)
    issues.push({ code: "short_sequence", detail: `${steps.length} steps (minimum 3)` });
  if (!contiguous(steps))
    issues.push({ code: "step_numbering", detail: "duplicate or non-contiguous step numbers" });
  if (steps.some((s) => s.body.length < 4))
    issues.push({ code: "empty_step", detail: "a step has no usable text" });
  // section F is bulleted in most cores and a single paragraph in others; either way every non-empty line is a pause condition
  const pause = (core.sections["F"] ?? [])
    .filter((l) => l.trim())
    .map((l) => l.replace(/^- /, "").trim());
  const ending = (core.sections["G"] ?? []).join(" ").trim();
  const capture = (core.sections["I"] ?? []).join(" ").trim();
  if (pause.length === 0)
    issues.push({ code: "missing_pause_conditions", detail: "section F has no conditions" });
  if (!ending) issues.push({ code: "missing_ending", detail: "section G empty" });
  const all = [
    ...steps.map((s) => s.body),
    specifics ?? "",
    ed.safety ?? "",
    ...pause,
    ending,
    capture,
  ].join(" ");
  const bad = unresolvedTokens(all);
  if (bad.length)
    issues.push({ code: "unresolved_token", detail: `${bad.length} unresolved template token(s)` });
  return {
    instructions: { form, steps, specifics, safety: ed.safety, pause, ending, capture },
    issues,
  };
}

const matRows = (xs: string[]): MaterialRow[] =>
  xs.map((t) => ({ key: textKey(t), text: t, d: classifyMaterial(t) }));
const clarRows = (xs: string[]): ClarifyRow[] =>
  xs.map((t) => ({ key: textKey(t), text: t, d: classifyClarify(t) }));

/** The edition's own instructions offer a familiar chew or enrichment item (a puzzle feeder the edition is built around is not a chew). */
function offersChewOrEnrichmentItem(ed: RawEdition): boolean {
  const text = [
    ...ed.steps.map((s) => s.body),
    ed.specifics ?? "",
    ed.proseSequence ?? "",
    ed.safety ?? "",
  ].join(" ");
  const re =
    /enrichment (?:item|toy)|chew (?:item|toy|stick|treat)|offer(?:ed|s)? (?:a |an )?[a-z ]{0,20}\bchew\b/i;
  return re.test(text) || (ed.steps.length === 0 && re.test(ed.prose.join(" ")));
}
/** An enrichment item the edition itself makes conditional ("only if it suits your dog", "otherwise nothing") or lists under optional materials:
 *  the experience stands complete without it, so the no-item path is the no-chew alternative. Anything else needs an explicit "no-chew" line. */
function optionalItemIsConditional(sectionC: string, ed: RawEdition): boolean {
  const text = [...ed.prose, ...ed.steps.map((s) => s.body)].join(" ");
  const cond =
    /enrichment (?:item|toy)[^.]*\b(?:only if|optional|otherwise nothing|unless|if it suits|if suitable|if it fits)|\b(?:only if|optional)[^.]*enrichment (?:item|toy)/i;
  return cond.test(text) || /Optional materials:\*\*[^\n]*enrichment item/i.test(sectionC);
}

export interface NormalizeContext {
  /** Edition holds by decision (default: EDITION_HOLDS). */
  holds?: Readonly<Record<string, string>>;
  registry: Registry;
  heldReviews: HeldReviews;
}
export interface NormalizeResult {
  cores: CoreRecord[];
  editions: EditionRecord[];
  global: Issue[];
  heldScan: {
    editionId: string;
    pattern: string;
    kind: string;
    sentenceKey: string;
    sentence: string;
    review: string;
  }[];
}

export function normalizeLibrary(p: ParsedLibrary, ctx: NormalizeContext): NormalizeResult {
  const global: Issue[] = p.errors.map((e) => ({ code: "parse", detail: e }));
  const cores: CoreRecord[] = [];
  const editions: EditionRecord[] = [];
  const heldScan: NormalizeResult["heldScan"] = [];
  const holds = ctx.holds ?? EDITION_HOLDS;
  const seenCore = new Set<string>();
  const seenEd = new Set<string>();
  const seenRef = new Set<string>();
  const indexByRef = new Map(p.indexRows.map((r) => [r.ref, r]));
  const keepsakeByRef = new Map(p.keepsakeRows.map((r) => [r.ref, r]));

  for (const raw of p.cores) {
    const issues: Issue[] = [];
    const add = (code: string, detail: string) => issues.push({ code, detail });
    if (seenCore.has(raw.id)) add("duplicate_core_id", raw.id);
    seenCore.add(raw.id);
    if (seenRef.has(raw.ref)) add("duplicate_ref", raw.ref);
    seenRef.add(raw.ref);
    const mp = MetaCoreSchema.safeParse(raw.meta ?? {});
    let meta: MetaCore | null = null;
    if (!mp.success) issues.push(...zodIssues(mp.error));
    else meta = mp.data;
    // fallback values keep the record well-formed when metadata is invalid; such a record is always rejected
    const collection = meta ? normCollection(meta.primary_collection) : null;
    if (meta && !collection) add("invalid_collection", "primary collection not in the closed set");
    const secondary: CollectionId[] = [];
    for (const s of meta?.secondary_collections ?? []) {
      const c = normCollection(s);
      if (!c) add("invalid_collection", "secondary collection not in the closed set");
      else secondary.push(c);
    }
    if (meta) {
      if (meta.id !== raw.id) add("id_mismatch", "META-CORE id differs from the heading id");
      if (meta.ref !== raw.ref) add("ref_mismatch", "META-CORE ref differs from the heading ref");
      if (meta.title !== raw.title)
        add("title_mismatch", "META-CORE title differs from the heading");
      if (!(CORE_STATUS_VALUES as readonly string[]).includes(meta.status))
        add("invalid_status", "core status not in the closed set");
      const ix = indexByRef.get(raw.ref);
      if (!ix) add("not_in_index", "missing from the 54-core index");
      else {
        if (ix.id !== raw.id) add("index_id_mismatch", "index id differs");
        const ic = normCollection(ix.collection);
        if (ic !== collection)
          add("index_collection_mismatch", "index collection differs from metadata");
      }
      const coll = normCollection(raw.collectionName);
      if (coll !== collection)
        add("heading_collection_mismatch", "heading collection differs from metadata");
      for (const sl of meta.stamp_map) if (!ctx.registry.stamps.has(sl)) add("unknown_stamp", sl);
      const fam = ctx.registry.themes[meta.keepsake.family];
      if (!fam) add("unknown_keepsake_family", meta.keepsake.family);
      else if (meta.keepsake.theme !== null && !fam.includes(meta.keepsake.theme))
        add("unknown_keepsake_theme", meta.keepsake.theme);
      const kr = keepsakeByRef.get(raw.ref);
      if (!kr) add("keepsake_row_missing", "no row in the keepsake table");
      else if (kr.family !== meta.keepsake.family || kr.theme !== meta.keepsake.theme)
        add("keepsake_table_mismatch", "table differs from META-CORE");
      // every edition declared by the core exists, and no edition exists undeclared
      const rawIds = new Set(raw.editions.map((e) => e.id));
      for (const id of meta.edition_ids) if (!rawIds.has(id)) add("edition_missing", id);
      for (const id of rawIds) if (!meta.edition_ids.includes(id)) add("edition_undeclared", id);
      if (raw.metaEditionOrphans.length)
        add(
          "edition_metadata_orphan",
          `${raw.metaEditionOrphans.length} META-ED blocks without an edition heading`,
        );
      if (meta.hard_exclusions.length === 0 && meta.status === "complete")
        add("empty_core_exclusions", "complete core without hard_exclusions");
    }
    // public fields (section A): all present and non-empty
    const A = raw.fieldsA;
    const need = [
      "Title",
      "Hook",
      "Synopsis",
      "Public preview excerpt",
      "Duration",
      "Preparation",
      "Expected cost",
      "Setting",
      "Supervision",
      "Essential suitability",
    ];
    for (const f of need) if (!A[f]) add("missing_public_field", f);
    if (!A["Required equipment"] && !A["Equipment or venue requirements"])
      add("missing_public_field", "Required equipment");

    // editions
    const edRecs: EditionRecord[] = [];
    for (const re of raw.editions) {
      const ei: Issue[] = [];
      const eadd = (code: string, detail: string) => ei.push({ code, detail });
      if (seenEd.has(re.id)) eadd("duplicate_edition_id", re.id);
      seenEd.add(re.id);
      const mem = MetaEditionSchema.safeParse(re.meta ?? {});
      let em: MetaEdition | null = null;
      if (!mem.success) ei.push(...zodIssues(mem.error));
      else em = mem.data;
      let declared: Availability | null = null;
      if (em) {
        declared = EDITION_STATUS_MAP[em.status] ?? null;
        if (!declared) eadd("invalid_status", "edition status not in the closed set");
        if (em.id !== re.id) eadd("id_mismatch", "META-ED id differs from the heading id");
        if (em.core !== raw.id) eadd("core_mismatch", "META-ED core differs");
        const m = ID_EDITION_RE.exec(re.id);
        if (!m || m[1] !== raw.id) eadd("id_prefix", "edition id prefix is not the core id");
        if (re.headingHeld && declared !== "held")
          eadd("heading_held_mismatch", "heading says HELD but status does not");
        if (declared === "available" && em.hard_exclusions.length === 0)
          eadd("empty_exclusions", "available edition without hard_exclusions");
        if (declared === "available" && em.rewards.length === 0)
          eadd("no_rewards", "available edition names no reward");
      }
      const mats = matRows(em?.required_materials ?? []);
      const clar = clarRows(em?.clarify ?? []);
      const pending: Issue[] = [];
      for (const m of mats) if (!m.d) pending.push({ code: "unmapped_material", detail: m.key });
      for (const c of clar)
        if (!c.d) pending.push({ code: "unmapped_clarification", detail: c.key });
      // exposure and environment: not authored per edition; resolved from the core's structured values by an explicit rule
      const coreExp = meta?.exposure ?? null;
      const exposure = coreExp ? { ...coreExp } : null;
      if (!exposure && declared === "available")
        eadd("exposure_unresolved", "no structured exposure available for the edition");
      const { instructions, issues: ii } = resolveInstructions(raw, re);
      const needInstr = declared === "available" || declared === "pending_verification";
      if (needInstr) ei.push(...ii);
      // held-component scan (supplementary) over the resolved sequence and edition safety text
      if (instructions && needInstr) {
        const text = [
          ...instructions.steps.map((s) => (s.heading ? s.heading + ". " : "") + s.body),
          instructions.specifics ?? "",
          instructions.safety ?? "",
        ].join(" ");
        for (const h of scanText(text)) {
          const rv =
            h.kind === "flagged"
              ? ctx.heldReviews[reviewKey(re.id, h.pattern, h.sentenceKey)]
              : undefined;
          heldScan.push({
            editionId: re.id,
            pattern: h.pattern,
            kind: h.kind,
            sentenceKey: h.sentenceKey,
            sentence: h.sentence,
            review:
              h.kind === "prohibition" ? "prohibition_in_context" : rv ? rv.decision : "unreviewed",
          });
          if (h.kind === "flagged" && (!rv || rv.decision === "blocks"))
            pending.push({
              code: rv ? "held_component_blocked" : "held_component_unreviewed",
              detail: `${h.pattern}#${h.sentenceKey}`,
            });
        }
      }
      // internal-coherence checks (Prompt 09 section 40): a failure keeps the edition out of release until resolved
      if (em && declared === "available") {
        const ex = new Set(em.hard_exclusions);
        const cText = (raw.sections["C"] ?? []).join(" ");
        if (
          offersChewOrEnrichmentItem(re) &&
          !/no[- ]chew/i.test(cText) &&
          !optionalItemIsConditional(cText, re)
        )
          pending.push({
            code: "chew_without_no_chew_alternative",
            detail: "optional chew or enrichment item without a no-chew version in section C",
          });
        if (
          (em.rewards.includes("food_usual") || em.rewards.includes("food_treat")) &&
          !em.food_free_ok &&
          !ex.has("food_restricted_no_ration_use")
        )
          pending.push({
            code: "food_reward_without_diet_gate",
            detail: "food reward, not food-free, no dietary exclusion token",
          });
        if (
          em.life_stages.includes("puppy") &&
          !em.puppy_before_vet_clearance_ok &&
          !ex.has("puppy_before_vet_clearance")
        )
          pending.push({
            code: "puppy_without_clearance_gate",
            detail: "puppy edition without the vet-clearance exclusion",
          });
        if (
          em.life_stages.includes("puppy") &&
          !ex.has("unvaccinated_puppy") &&
          !em.puppy_before_vet_clearance_ok
        )
          pending.push({
            code: "puppy_without_vaccination_gate",
            detail: "puppy edition without the vaccination exclusion",
          });
      }
      let availability: Availability = declared ?? "held";
      const rejected = ei.length > 0 || declared === null;
      if (rejected) availability = "held";
      else if (holds[re.id]) availability = "held";
      else if (declared === "available" && pending.length) availability = "pending_verification";
      edRecs.push({
        id: re.id,
        core: raw.id,
        code: re.code,
        name: re.name,
        declared: em?.status ?? "(missing)",
        availability,
        rejected,
        issues: [
          ...ei,
          ...(holds[re.id] ? [{ code: "held_by_decision", detail: holds[re.id]! }] : []),
          ...(declared === "available" && !rejected && !holds[re.id] ? pending : []),
        ],
        lifeStages: em?.life_stages ?? [],
        lifeStagesCode: [...new Set((em?.life_stages ?? []).map((s) => LIFE_STAGE_TO_CODE[s]))],
        dogMobility: em?.dog_mobility ?? "",
        ownerMobility: em?.owner_mobility ?? "",
        setting: em?.setting ?? "",
        transport: em?.transport ?? "",
        durationMin: em?.duration_min ?? [0, 0],
        prepMin: em?.prep_min ?? 0,
        costUsd: em?.cost_usd ?? [0, 0],
        physical: em?.physical_demand ?? "",
        engagement: em?.engagement ?? "",
        rewards: em?.rewards ?? [],
        foodFreeOk: em?.food_free_ok ?? false,
        puppyBeforeVetClearanceOk: em?.puppy_before_vet_clearance_ok ?? false,
        recentlyAdoptedOk: em?.recently_adopted_ok ?? false,
        sitterOk: em?.sitter_ok ?? false,
        exclusions: em?.hard_exclusions ?? [],
        supervision: em?.supervision ?? "",
        materials: mats,
        clarify: clar,
        exposure,
        exposureSource: exposure ? "core" : null,
        environmentRequirements: meta?.environment_requirements ?? [],
        instructions: rejected ? instructions : instructions,
      });
    }
    editions.push(...edRecs);

    // core release status: derived from edition outcomes, never from a default
    const declaredCore = meta?.status ?? "(missing)";
    let availability: Availability;
    const rejectedCore = issues.length > 0;
    if (rejectedCore || declaredCore === "held") availability = "held";
    else if (edRecs.some((e) => e.availability === "available")) availability = "available";
    else availability = "pending_verification";
    const excludedByDecision = EXCLUDED_REFS.has(raw.ref);
    const kfam = meta ? ctx.registry.themes[meta.keepsake.family] : undefined;
    const themeFallback = !!meta && meta.keepsake.theme === null;
    cores.push({
      id: raw.id,
      ref: raw.ref,
      title: raw.title,
      collection: collection ?? "little-dates-together",
      secondary,
      declared: declaredCore,
      availability,
      rejected: rejectedCore,
      issues,
      customerVisible: availability === "available" && !excludedByDecision && !rejectedCore,
      excludedByDecision,
      previewPoolDeclared: meta?.preview_pool ?? false,
      experienceType: meta?.experience_type ?? "",
      setting: meta?.setting ?? "",
      durationMin: meta?.duration_min ?? [0, 0],
      prepMin: meta?.prep_min ?? 0,
      costUsd: meta?.cost_usd ?? [0, 0],
      transport: meta?.transport ?? "",
      physical: meta?.physical_demand ?? "",
      engagement: meta?.engagement ?? "",
      lifeStages: meta?.life_stages ?? [],
      dogMobility: meta?.dog_mobility ?? "",
      ownerMobility: meta?.owner_mobility ?? "",
      rewardReliance: meta?.reward_reliance ?? "",
      foodInvolvement: meta?.food_involvement ?? "",
      exposure: meta?.exposure ?? { people: "", dogs: "", noise: "", crowds: "" },
      supervision: meta?.supervision ?? "",
      caregiverOk: meta?.caregiver_ok ?? false,
      exclusions: meta?.hard_exclusions ?? [],
      stampMap: meta?.stamp_map ?? [],
      keepsake: {
        family: meta?.keepsake.family ?? "",
        theme: meta?.keepsake.theme ?? null,
        // documented fallback: a null theme resolves to the family's first registered theme (THEME_REGISTRY order)
        themeResolved: meta ? (meta.keepsake.theme ?? kfam?.[0] ?? null) : null,
        themeFallback,
      },
      legacy: {
        equivalent: meta?.legacy_lineage.equivalent_legacy_ids ?? [],
        incorporated: meta?.legacy_lineage.incorporated_legacy_ids ?? [],
      },
      editionIds: meta?.edition_ids ?? [],
      enjoyedMatches: meta?.enjoyed_activity_matches ?? [],
      environmentRequirements: meta?.environment_requirements ?? [],
      materialsRequired: matRows(meta?.required_materials ?? []),
      materialsOptional: matRows(meta?.optional_materials ?? []),
      clarifications: clarRows(meta?.clarification_requirements ?? []),
    });
  }
  return { cores, editions, global, heldScan };
}
