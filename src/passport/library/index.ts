// Pipeline entry: Markdown in, validated records, projections, maps, report and generated files out. A pure function of its inputs.
import { parseLibrary } from "./parse.ts";
import { normalizeLibrary } from "./normalize.ts";
import type { NormalizeContext } from "./normalize.ts";
import { buildPublicCard, eligibilityProjection, premiumProjection } from "./projections.ts";
import { buildLegacy } from "./legacy.ts";
import { claims, collectionSummaries, previewPool } from "./release.ts";
import { buildManifest, ledgerFrom, sha256 } from "./ledger.ts";
import type { Manifest } from "./ledger.ts";
import { canonicalJson } from "./text.ts";
import { COLLECTION_IDS, TARGET_ALLOCATION } from "./vocab.ts";
import type { Issue, PublicCard } from "./types.ts";
import { CLARIFY_KEYS } from "./maps.ts";

export interface BuildOptions extends NormalizeContext {
  legacyApprovals?: Readonly<Record<string, true>>;
  /** Expected totals (default: the real library, 54 cores and 117 legacy ids). Tests with small synthetic fixtures override them. */
  expect?: { cores: number; legacy: number };
  /** Preview pool definition (default: the fixed twelve candidates and the A22 to A20 substitution). */
  pool?: { refs: readonly string[]; substitutes: Readonly<Record<string, string>> };
}

export function buildLibrary(markdown: string, opts: BuildOptions) {
  const parsed = parseLibrary(markdown);
  const norm = normalizeLibrary(parsed, opts);
  const raws = new Map(parsed.cores.map((c) => [c.id, c]));
  const pool0 = previewPool(norm.cores, opts.pool?.refs, opts.pool?.substitutes);
  const poolRefs = new Set(pool0.entries.map((e) => e.ref));
  // public cards: a visible core whose partial preview fails validation is withdrawn (held), never published with an unsafe excerpt
  const cards: PublicCard[] = [];
  for (const c of norm.cores) {
    if (!c.customerVisible) continue;
    const { card, issues } = buildPublicCard(raws.get(c.id)!, c, poolRefs.has(c.ref));
    if (card) cards.push(card);
    else {
      c.issues.push(...issues);
      c.rejected = true;
      c.customerVisible = false;
      c.availability = "held";
    }
  }
  const pool = previewPool(norm.cores, opts.pool?.refs, opts.pool?.substitutes);
  for (const c of cards) c.previewCandidate = pool.entries.some((e) => e.id === c.id);
  const legacy = buildLegacy(parsed, norm.cores, opts.legacyApprovals);
  const summaries = collectionSummaries(norm.cores, norm.editions);
  const cl = claims(norm.cores);

  // global cross-checks
  const global: Issue[] = [...norm.global, ...legacy.issues];
  const want = opts.expect ?? { cores: 54, legacy: 117 };
  if (norm.cores.length !== want.cores)
    global.push({
      code: "core_count",
      detail: `${norm.cores.length} cores (expected ${want.cores})`,
    });
  const rel = (r: string) => legacy.rows.filter((x) => x.relationship === r).length;
  if (legacy.rows.length !== want.legacy)
    global.push({
      code: "legacy_count",
      detail: `${legacy.rows.length} legacy rows (expected ${want.legacy})`,
    });
  global.push(...pool.errors.map((e) => ({ code: "preview_pool", detail: e })));
  const declaredPool = new Set(norm.cores.filter((c) => c.previewPoolDeclared).map((c) => c.ref));
  const poolBase = new Set(parsed.previewPoolRefs);
  for (const r of poolBase)
    if (!declaredPool.has(r))
      global.push({
        code: "preview_pool_flag",
        detail: `${r} is in the pool section but not flagged in metadata`,
      });
  const stampsUsed = new Set(norm.cores.flatMap((c) => c.stampMap));
  const unreachableStamps = [...opts.registry.stamps].filter((s) => !stampsUsed.has(s)).sort();

  const publicProjection = {
    version: 1,
    cards: cards.sort((a, b) => (a.id < b.id ? -1 : 1)),
    collections: COLLECTION_IDS.map((id) => ({
      id,
      available: summaries.find((s) => s.id === id)!.cores.customerVisible,
    })),
    previewPool: pool.entries,
  };
  const premium = premiumProjection(raws, norm.cores, norm.editions);
  const eligibility = eligibilityProjection(norm.cores, norm.editions);

  // material and clarification maps: one row per distinct string with its explicit disposition
  interface MapRow {
    key: string;
    text: string;
    d: unknown;
    requirement: Set<string>;
    uses: Set<string>;
  }
  const matMap = new Map<string, MapRow>();
  const clarMap = new Map<string, MapRow>();
  const add = (
    map: Map<string, MapRow>,
    m: { key: string; text: string; d: unknown },
    where: string,
    req: string,
  ) => {
    const row = map.get(m.key) ?? {
      key: m.key,
      text: m.text,
      d: m.d,
      requirement: new Set<string>(),
      uses: new Set<string>(),
    };
    row.requirement.add(req);
    row.uses.add(where);
    map.set(m.key, row);
  };
  for (const c of norm.cores) {
    c.materialsRequired.forEach((m) => add(matMap, m, c.id, "required"));
    c.materialsOptional.forEach((m) => add(matMap, m, c.id, "optional"));
    c.clarifications.forEach((q) => add(clarMap, q, c.id, "core"));
  }
  for (const e of norm.editions) {
    e.materials.forEach((m) => add(matMap, m, e.id, "required"));
    e.clarify.forEach((q) => add(clarMap, q, e.id, "edition"));
  }
  const finish = (map: Map<string, MapRow>) =>
    [...map.values()]
      .map((r) => ({
        key: r.key,
        text: r.text,
        d: r.d,
        requirement: [...r.requirement].sort(),
        uses: [...r.uses].sort(),
      }))
      .sort((a, b) => (a.key < b.key ? -1 : 1));
  const materialMap = finish(matMap);
  const clarificationMap = finish(clarMap);
  const unmappedMaterials = materialMap.filter((m) => !m.d).length;
  const unmappedClarifications = clarificationMap.filter((m) => !m.d).length;

  const sortById = <T extends { id: string }>(xs: T[]) =>
    [...xs].sort((a, b) => (a.id < b.id ? -1 : 1));
  const coresOut = sortById(norm.cores);
  const editionsOut = sortById(norm.editions).map((e) => ({ ...e, instructions: undefined }));
  const report = {
    generatorVersion: "1",
    coresByAvailability: countBy(norm.cores.map((c) => c.availability)),
    editionsByAvailability: countBy(norm.editions.map((e) => e.availability)),
    rejectedCores: norm.cores
      .filter((c) => c.rejected)
      .map((c) => ({ id: c.id, issues: c.issues })),
    rejectedEditions: norm.editions
      .filter((e) => e.rejected)
      .map((e) => ({ id: e.id, issues: e.issues })),
    nonAvailableEditions: norm.editions
      .filter((e) => e.availability !== "available")
      .map((e) => ({ id: e.id, availability: e.availability, issues: e.issues })),
    collections: summaries,
    allocation: TARGET_ALLOCATION,
    claims: cl,
    previewPool: pool.entries,
    legacy: {
      total: legacy.rows.length,
      equivalent: rel("equivalent"),
      equivalentEditionLevel: rel("equivalent_edition_level"),
      incorporated: rel("incorporated"),
      legacyOnly: rel("legacy_only"),
      approvedEquivalences: legacy.rows.filter((r) => r.approvedCompletionEquivalence).length,
    },
    keepsakeThemeFallbacks: norm.cores
      .filter((c) => c.keepsake.themeFallback)
      .map((c) => ({ ref: c.ref, family: c.keepsake.family, resolved: c.keepsake.themeResolved })),
    unreachableStamps,
    heldScan: {
      prohibitions: norm.heldScan.filter((h) => h.kind === "prohibition").length,
      flaggedUnreviewed: norm.heldScan.filter((h) => h.review === "unreviewed").length,
      flaggedReviewed: norm.heldScan.filter(
        (h) => h.kind === "flagged" && h.review !== "unreviewed",
      ).length,
    },
    unmapped: { materials: unmappedMaterials, clarifications: unmappedClarifications },
    clarifyKeys: CLARIFY_KEYS,
    globalIssues: global,
  };
  const files: Record<string, string> = {
    "cores.json": canonicalJson(coresOut),
    "editions.json": canonicalJson(editionsOut),
    "public-projection.json": canonicalJson(publicProjection),
    "premium-projection.json": canonicalJson(premium),
    "eligibility-projection.json": canonicalJson(eligibility),
    "legacy-map.json": canonicalJson(legacy.rows),
    "material-map.json": canonicalJson(materialMap),
    "clarification-map.json": canonicalJson(clarificationMap),
    "held-scan.json": canonicalJson(
      norm.heldScan.sort((a, b) =>
        a.editionId + a.pattern + a.sentenceKey < b.editionId + b.pattern + b.sentenceKey ? -1 : 1,
      ),
    ),
    "report.json": canonicalJson(report),
  };
  const manifest: Manifest = buildManifest(sha256(markdown), files, {
    cores: norm.cores.length,
    editions: norm.editions.length,
    availableCores: cl.availableCores,
    availableEditions: norm.editions.filter((e) => e.availability === "available").length,
    legacy: legacy.rows.length,
  });
  const ledger = ledgerFrom(
    norm.cores.map((c) => c.id),
    norm.editions.map((e) => e.id),
    legacy.rows.map((r) => r.legacyId),
  );
  const fatal =
    global.length +
    norm.cores.filter(
      (c) =>
        c.rejected && c.availability === "held" && !c.excludedByDecision && c.declared !== "held",
    ).length;
  return {
    parsed,
    ...norm,
    global,
    legacy,
    summaries,
    claims: cl,
    pool,
    cards,
    publicProjection,
    premium,
    eligibility,
    materialMap,
    clarificationMap,
    report,
    files,
    manifest,
    ledger,
    fatalCount: fatal,
  };
}

function countBy(xs: string[]): Record<string, number> {
  const o: Record<string, number> = {};
  for (const x of xs) o[x] = (o[x] ?? 0) + 1;
  return o;
}
export type LibraryBuild = ReturnType<typeof buildLibrary>;
