// Content ingestion pipeline: synthetic fixtures only (no real adventure text). Covers stable unique ids, duplicate and malformed
// rejection, held/pending exclusion, A22/A26 exclusion, A20 substitution, theme fallback, public-projection safety and fail-closed
// behaviour.
import { describe, expect, it } from "vitest";
import { buildLibrary } from "../passport/library/index";
import type { BuildOptions } from "../passport/library/index";
import { PUBLIC_FORBIDDEN_KEYS } from "../passport/library/projections";
import { classifyClarify, classifyMaterial, textKey } from "../passport/library/maps";
import { reviewKey, scanText } from "../passport/library/held-scan";
import { COLLECTION_IDS } from "../passport/library/vocab";
import { FIX_EXPECT, FIX_POOL, FIX_REGISTRY, synthLibrary } from "./library-fixture";

const base: BuildOptions = {
  registry: FIX_REGISTRY,
  heldReviews: {},
  expect: FIX_EXPECT,
  pool: FIX_POOL,
};
const build = (md = synthLibrary(), o: Partial<BuildOptions> = {}) =>
  buildLibrary(md, { ...base, ...o });
const core = (b: ReturnType<typeof build>, ref: string) => b.cores.find((c) => c.ref === ref)!;
const ed = (b: ReturnType<typeof build>, id: string) => b.editions.find((e) => e.id === id)!;

describe("baseline fixture", () => {
  const b = build();
  it("parses and validates with no global issue", () => {
    expect(b.global).toEqual([]);
    expect(b.cores).toHaveLength(7);
    expect(b.editions).toHaveLength(11);
  });
  it("ids are unique and well formed", () => {
    expect(new Set(b.cores.map((c) => c.id)).size).toBe(b.cores.length);
    expect(new Set(b.editions.map((e) => e.id)).size).toBe(b.editions.length);
    for (const c of b.cores) expect(c.id).toMatch(/^lib-[a-z0-9-]+$/);
    for (const e of b.editions) expect(e.id.startsWith(e.core + "-V-")).toBe(true);
  });
  it("normalizes collection names and the slug variant to one id", () => {
    expect(core(b, "A38").collection).toBe("life-in-the-slow-lane");
    expect(core(b, "A01").collection).toBe("little-dates-together");
    for (const c of b.cores) expect(COLLECTION_IDS).toContain(c.collection);
  });
  it("maps life stages to the code vocabulary (mature to adult)", () => {
    expect(ed(b, "lib-alpha-V-one").lifeStagesCode).toEqual(["adult", "senior"]);
  });
});

describe("release status", () => {
  const b = build();
  it("derives availability only from explicit statuses", () => {
    expect(ed(b, "lib-alpha-V-one").availability).toBe("available");
    expect(ed(b, "lib-ballpit-V-indoor").availability).toBe("pending_verification");
    expect(ed(b, "lib-ballpit-V-outdoor").availability).toBe("held");
    expect(core(b, "A26").availability).toBe("held");
  });
  it("held and pending editions are excluded from every projection", () => {
    const eligible = b.eligibility.flatMap((c) => c.editions.map((e) => e.id));
    const premium = b.premium.flatMap((c) => c.editions.map((e) => e.id));
    for (const id of ["lib-ballpit-V-indoor", "lib-ballpit-V-outdoor", "lib-bigball-V-move"]) {
      expect(eligible).not.toContain(id);
      expect(premium).not.toContain(id);
    }
    expect(eligible).toContain("lib-alpha-V-one");
  });
  it("A22 and A26 are excluded from public, premium, eligibility, counts, denominators and the pool", () => {
    for (const id of ["lib-ballpit", "lib-bigball"]) {
      expect(b.publicProjection.cards.map((c) => c.id)).not.toContain(id);
      expect(b.premium.map((c) => c.id)).not.toContain(id);
      expect(b.eligibility.map((c) => c.id)).not.toContain(id);
    }
    expect(core(b, "A22").customerVisible).toBe(false);
    expect(core(b, "A22").excludedByDecision).toBe(true);
    expect(core(b, "A22").availability).toBe("available"); // retained editorial record, floor edition complete
    const play = b.summaries.find((s) => s.id === "play-learn-bond")!;
    expect(play.cores.customerVisible).toBe(2); // A03 and A20 only
    expect(play.cores.excludedByDecision).toBe(2);
    expect(b.claims.availableCores).toBe(5);
    expect(JSON.stringify(b.publicProjection)).not.toMatch(/ballpit|bigball|Ballpit|Bigball/);
  });
  it("A20 replaces A22 in the preview pool, and only A20", () => {
    expect(b.pool.entries.map((e) => e.ref)).toEqual(["A01", "A20"]);
    expect(b.pool.entries[1]).toMatchObject({ ref: "A20", substituteFor: "A22" });
    expect(b.cards.find((c) => c.id === "lib-delta")!.previewCandidate).toBe(true);
    expect(b.cards.find((c) => c.id === "lib-gamma")!.previewCandidate).toBe(false);
  });
  it("the pool drops a slot rather than choosing another candidate when the substitute is unavailable", () => {
    const md = synthLibrary().replace(
      /("id":"lib-delta-V-one"[^\n]*?"status":)"complete"/,
      '$1"held"',
    );
    const pb = build(md);
    expect(pb.pool.entries.map((e) => e.ref)).toEqual(["A01"]);
    expect(pb.global.some((i) => i.code === "preview_pool")).toBe(true);
  });
  it("counts and the 50+ claim come only from validated records", () => {
    expect(b.claims.claim50Plus).toBe(false);
    expect(b.claims.availableCores).toBe(5);
    expect(b.claims.meetsTarget).toBe(false);
  });
});

describe("instruction resolution reads the edition text", () => {
  const b = build();
  it("uses numbered edition steps, not core steps", () => {
    const i = ed(b, "lib-alpha-V-two").instructions!;
    expect(i.form).toBe("numbered");
    expect(i.steps).toHaveLength(4);
    expect(i.steps[0]!.body).toContain("alphatwo1");
    expect(i.steps.some((s) => s.body.includes("corealpha"))).toBe(false);
  });
  it("resolves a compact sequence into clauses", () => {
    const i = ed(b, "lib-gamma-V-compact").instructions!;
    expect(i.form).toBe("prose_clauses");
    expect(i.steps).toHaveLength(4);
  });
  it("inherits core steps only when the edition declares it", () => {
    const i = ed(b, "lib-beta-V-inherits").instructions!;
    expect(i.form).toBe("inherits_core");
    expect(i.steps[0]!.body).toContain("corebeta1");
    expect(i.specifics).toContain("invented specifics");
    expect(ed(b, "lib-beta-V-inherits").availability).toBe("available");
  });
  it("rejects a short or absent sequence (never inferred from headings)", () => {
    const md = synthLibrary().replace(
      / {2}3\. Synthetic alphaone instruction number 3[^\n]*\n/,
      "",
    );
    const rb = build(md);
    const e = ed(rb, "lib-alpha-V-one");
    expect(e.availability).toBe("held");
    expect(e.rejected).toBe(true);
    expect(e.issues.map((i) => i.code)).toContain("short_sequence");
  });
  it("rejects an unresolved template token", () => {
    const md = synthLibrary().replace("alphaone2.", "alphaone2 {unknown_token}.");
    expect(ed(build(md), "lib-alpha-V-one").issues.map((i) => i.code)).toContain(
      "unresolved_token",
    );
  });
});

describe("malformed and duplicate records are rejected, never defaulted", () => {
  it("rejects a duplicate core id", () => {
    const md = synthLibrary().replace(/`lib-delta` ·/, "`lib-alpha` ·");
    const b = build(md);
    expect(
      b.cores.some((c) =>
        c.issues.some((i) => i.code === "duplicate_core_id" || i.code === "id_mismatch"),
      ),
    ).toBe(true);
    expect(b.fatalCount).toBeGreaterThan(0);
  });
  it("rejects a duplicate edition id", () => {
    const md = synthLibrary().replaceAll("lib-alpha-V-two", "lib-alpha-V-one");
    expect(
      build(md).editions.some((e) => e.issues.some((i) => i.code === "duplicate_edition_id")),
    ).toBe(true);
  });
  it("rejects an invalid collection", () => {
    const md = synthLibrary().replace(
      '"primary_collection":"The Curious Explorer"',
      '"primary_collection":"Not A Collection"',
    );
    const c = core(build(md), "A02");
    expect(c.rejected).toBe(true);
    expect(c.availability).toBe("held");
    expect(c.customerVisible).toBe(false);
    expect(c.issues.map((i) => i.code)).toContain("invalid_collection");
  });
  it("rejects an unknown core status and an unknown edition status", () => {
    const cb = build(
      synthLibrary().replace(
        /("ref":"A01","id":"lib-alpha","title":"Synthetic Alpha","primary_collection":"Little Dates Together","secondary_collections":\[\],)"status":"complete"/,
        '$1"status":"shipped"',
      ),
    );
    expect(core(cb, "A01").customerVisible).toBe(false);
    expect(core(cb, "A01").issues.map((i) => i.code)).toContain("invalid_status");
    const eb = build(
      synthLibrary().replace(/("id":"lib-delta-V-one"[^\n]*?"status":)"complete"/, '$1"approved"'),
    );
    expect(ed(eb, "lib-delta-V-one").availability).toBe("held");
    expect(ed(eb, "lib-delta-V-one").issues.map((i) => i.code)).toContain("invalid_status");
  });
  it("rejects an absent status: no default", () => {
    const md = synthLibrary().replace(
      /("id":"lib-delta-V-one","core":"lib-delta","name":"Delta one",)"status":"complete",/,
      "$1",
    );
    const e = ed(build(md), "lib-delta-V-one");
    expect(e.availability).toBe("held");
    expect(e.rejected).toBe(true);
  });
  it("rejects unknown metadata keys, unknown vocabulary and a missing hard_exclusions", () => {
    let b = build(
      synthLibrary().replace(
        /("id":"lib-delta-V-one"[^\n]*?)"supervision":"together"/,
        '$1"supervision":"together","surprise":1',
      ),
    );
    expect(ed(b, "lib-delta-V-one").rejected).toBe(true);
    b = build(
      synthLibrary().replace(
        /("id":"lib-delta-V-one"[^\n]*?)"setting":"indoor"/,
        '$1"setting":"moonbase"',
      ),
    );
    expect(ed(b, "lib-delta-V-one").rejected).toBe(true);
    b = build(
      synthLibrary().replace(/("id":"lib-delta-V-one"[^\n]*?),"hard_exclusions":\[[^\]]*\]/, "$1"),
    );
    expect(ed(b, "lib-delta-V-one").availability).toBe("held");
  });
  it("rejects an unknown stamp slug and an unknown keepsake theme", () => {
    expect(
      core(
        build(
          synthLibrary().replace('"stamp_map":["cozy-companion"]', '"stamp_map":["no-such-stamp"]'),
        ),
        "A02",
      ).issues.map((i) => i.code),
    ).toContain("unknown_stamp");
    expect(
      core(
        build(synthLibrary().replace('"theme":"theme-two"', '"theme":"no-theme"')),
        "A01",
      ).issues.map((i) => i.code),
    ).toContain("unknown_keepsake_theme");
  });
  it("rejects an edition whose id prefix is not its core id", () => {
    const md = synthLibrary().replaceAll("lib-delta-V-one", "lib-other-V-one");
    expect(
      build(md).editions.some((e) =>
        e.issues.some(
          (i) =>
            i.code === "id_prefix" || i.code === "core_mismatch" || i.code === "edition_undeclared",
        ),
      ),
    ).toBe(true);
  });
});

describe("keepsake and stamp mapping", () => {
  const b = build();
  it("a null theme resolves to the family's first theme and is recorded as a fallback", () => {
    expect(core(b, "A02").keepsake).toMatchObject({
      theme: null,
      themeResolved: "theme-one",
      themeFallback: true,
    });
    expect(core(b, "A38").keepsake.themeFallback).toBe(true);
    expect(core(b, "A01").keepsake).toMatchObject({
      theme: "theme-two",
      themeResolved: "theme-two",
      themeFallback: false,
    });
    expect(b.report.keepsakeThemeFallbacks.map((x) => x.ref)).toEqual(["A02", "A38"]);
  });
  it("lists registry stamps that no core maps", () => {
    expect(b.report.unreachableStamps).toEqual([]);
    expect(
      build(synthLibrary(), {
        registry: { ...FIX_REGISTRY, stamps: new Set([...FIX_REGISTRY.stamps, "orphan-stamp"]) },
      }).report.unreachableStamps,
    ).toEqual(["orphan-stamp"]);
  });
});

describe("public projection never carries premium text", () => {
  const b = build();
  const pub = JSON.stringify(b.publicProjection);
  it("contains none of the forbidden keys", () => {
    for (const k of PUBLIC_FORBIDDEN_KEYS) expect(pub).not.toContain(`"${k}"`);
  });
  it("contains no instruction, introduction, pause, ending, capture or edition text", () => {
    for (const marker of [
      "alphaone1",
      "corealpha",
      "Invented ending",
      "invented pause",
      "invented prompt",
      "Invented capture",
      "invented safety",
      "invented specifics",
      "invented first clause",
    ])
      expect(pub).not.toContain(marker);
  });
  it("is an allow-list of section A fields", () => {
    expect(Object.keys(b.cards[0]!).sort()).toEqual([
      "additionalEquipmentCost",
      "collection",
      "cost",
      "duration",
      "essentialSuitability",
      "excerpt",
      "hook",
      "id",
      "preparation",
      "previewCandidate",
      "requiredEquipment",
      "setting",
      "structured",
      "supervision",
      "synopsis",
      "title",
    ]);
  });
  it("withdraws a core whose excerpt reproduces paid text", () => {
    const md = synthLibrary().replace(
      /Invented excerpt alphaexcerpt[^\n]*/,
      "Synthetic alphaone instruction number 1 walks through an invented placeholder action with distinctive wording alphaone1.",
    );
    const rb = build(md);
    // the excerpt now duplicates a paid sentence from edition steps
    expect(core(rb, "A01").customerVisible).toBe(false);
    expect(core(rb, "A01").issues.map((i) => i.code)).toContain("excerpt_overlaps_paid_text");
    expect(rb.publicProjection.cards.map((c) => c.id)).not.toContain("lib-alpha");
  });
  it("withdraws a core with an over-long excerpt", () => {
    const md = synthLibrary().replace(
      /Invented excerpt alphaexcerpt[^\n]*/,
      Array.from({ length: 95 }, (_, i) => `longword${i}`).join(" "),
    );
    expect(core(build(md), "A01").issues.map((i) => i.code)).toContain("excerpt_too_long");
  });
  it("premium projection is separate and holds the resolved text", () => {
    expect(JSON.stringify(b.premium)).toContain("alphaone1");
    expect(JSON.stringify(b.eligibility)).not.toContain("alphaone1");
  });
});

describe("fail closed on unmapped requirements and held-component hits", () => {
  it("an unmapped material keeps the edition pending, with the exact mapping issue", () => {
    const md = synthLibrary().replace(
      '"required_materials":["leash","familiar mat"]',
      '"required_materials":["leash","quantum flux capacitor"]',
    );
    const e = ed(build(md), "lib-alpha-V-two");
    expect(e.availability).toBe("pending_verification");
    expect(e.issues).toEqual([
      { code: "unmapped_material", detail: textKey("quantum flux capacitor") },
    ]);
  });
  it("an unmapped clarification keeps the edition pending", () => {
    const md = synthLibrary().replace(
      '"clarify":["Does your dog guard toys?","Is the floor non-slip?"]',
      '"clarify":["Zorp the glarb?"]',
    );
    const e = ed(build(md), "lib-alpha-V-two");
    expect(e.availability).toBe("pending_verification");
    expect(e.issues[0]!.code).toBe("unmapped_clarification");
  });
  it("every classified string carries a full disposition", () => {
    const m = classifyMaterial("shallow rigid container")!;
    expect(m).toMatchObject({
      cls: "specialist",
      equipKey: "low_container",
      acquisition: "if_not_owned",
      severity: "safety_critical",
    });
    expect(classifyMaterial("water bowl")).toMatchObject({
      cls: "household",
      acquisition: "none",
      existingAcceptable: true,
    });
    const q = classifyClarify("Does your dog guard toys?")!;
    expect(q).toMatchObject({
      kind: "quiz_fact",
      key: "guarding",
      severity: "safety_critical",
      ask: true,
      unknown: "conditional",
    });
    expect(classifyClarify("Does the vet allow the usual food as a prize?")).toMatchObject({
      key: "diet",
      also: ["vet_ok"],
    });
    expect(classifyMaterial("zzz unknown thing")).toBeNull();
    expect(classifyClarify("Zorp the glarb?")).toBeNull();
  });
  it("a prohibition is not a hit; a plain mention is flagged and unreviewed keeps the edition pending", () => {
    expect(scanText("No running or water contact.").every((h) => h.kind === "prohibition")).toBe(
      true,
    );
    expect(scanText("Avoid any dig box or sandbox.").every((h) => h.kind === "prohibition")).toBe(
      true,
    );
    expect(scanText("Offer the dog a puddle to splash in.").some((h) => h.kind === "flagged")).toBe(
      true,
    );
    const md = synthLibrary().replace(
      "alphaone2.",
      "alphaone2. Walk to the nearest puddle and let the dog splash.",
    );
    const b = build(md);
    expect(ed(b, "lib-alpha-V-one").availability).toBe("pending_verification");
    expect(
      ed(b, "lib-alpha-V-one").issues.some((i) => i.code === "held_component_unreviewed"),
    ).toBe(true);
    expect(core(b, "A01").availability).toBe("available"); // other editions remain available
  });
  it("a recorded in-context review clears a flagged hit; a blocking review keeps it out", () => {
    const md = synthLibrary().replace("alphaone2.", "alphaone2. Watch the dog run to the door.");
    const first = build(md);
    const hit = first.heldScan.find(
      (h) => h.editionId === "lib-alpha-V-one" && h.kind === "flagged",
    )!;
    const key = reviewKey(hit.editionId, hit.pattern, hit.sentenceKey);
    expect(
      build(md, {
        heldReviews: { [key]: { decision: "not_an_instruction", note: "test" } },
      }).editions.find((e) => e.id === "lib-alpha-V-one")!.availability,
    ).toBe("available");
    expect(
      build(md, { heldReviews: { [key]: { decision: "blocks", note: "test" } } }).editions.find(
        (e) => e.id === "lib-alpha-V-one",
      )!.availability,
    ).toBe("pending_verification");
  });
  it("a core with no available edition is not available", () => {
    const md = synthLibrary().replace(
      /("id":"lib-delta-V-one"[^\n]*?"status":)"complete"/,
      '$1"pending_equipment_verification"',
    );
    const c = core(build(md), "A20");
    expect(c.availability).toBe("pending_verification");
    expect(c.customerVisible).toBe(false);
  });
});

describe("legacy mapping inventory", () => {
  const b = build();
  it("retains every legacy id and approves no equivalence by default", () => {
    expect(b.legacy.rows.map((r) => r.legacyId)).toEqual([
      "adv-aaaaaa",
      "adv-bbbbbb",
      "adv-cccccc",
    ]);
    expect(b.legacy.rows[0]).toMatchObject({
      relationship: "equivalent",
      proposedCompletionEquivalence: true,
      approvedCompletionEquivalence: false,
    });
    expect(b.legacy.rows[1]).toMatchObject({
      relationship: "incorporated",
      proposedCompletionEquivalence: false,
      approvedCompletionEquivalence: false,
    });
    expect(b.legacy.rows.some((r) => r.approvedCompletionEquivalence)).toBe(false);
  });
  it("approval is explicit and only for an equivalent row", () => {
    const a = build(synthLibrary(), {
      legacyApprovals: { "adv-aaaaaa": true, "adv-bbbbbb": true },
    });
    expect(a.legacy.rows[0]!.approvedCompletionEquivalence).toBe(true);
    expect(a.legacy.rows[1]!.approvedCompletionEquivalence).toBe(false);
  });
  it("flags a table row that disagrees with the core's lineage", () => {
    const md = synthLibrary().replace(
      "A01 Synthetic Alpha (`lib-alpha`) | Equivalent",
      "A02 Synthetic Beta (`lib-beta`) | Equivalent",
    );
    expect(build(md).global.some((i) => i.code === "legacy_lineage_mismatch")).toBe(true);
  });
  it("a legacy count different from the inventory is a validation failure", () => {
    expect(
      build(synthLibrary(), { expect: { cores: 7, legacy: 117 } }).global.some(
        (i) => i.code === "legacy_count",
      ),
    ).toBe(true);
  });
});

describe("editorial holds by decision", () => {
  it("holds an edition (not rejected), keeps the core available through another edition", () => {
    const b = build(synthLibrary(), { holds: { "lib-alpha-V-two": "test hold" } });
    const e = ed(b, "lib-alpha-V-two");
    expect(e.availability).toBe("held");
    expect(e.rejected).toBe(false);
    expect(e.issues.map((i) => i.code)).toEqual(["held_by_decision"]);
    expect(core(b, "A01").availability).toBe("available");
    expect(b.eligibility.flatMap((c) => c.editions.map((x) => x.id))).not.toContain(
      "lib-alpha-V-two",
    );
    expect(b.premium.flatMap((c) => c.editions.map((x) => x.id))).not.toContain("lib-alpha-V-two");
  });
  it("a core whose only editions are held is not available", () => {
    const b = build(synthLibrary(), { holds: { "lib-delta-V-one": "test hold" } });
    expect(core(b, "A20").customerVisible).toBe(false);
  });
});

describe("compact sequences", () => {
  it("splits losslessly and merges only the declared continuation clauses", async () => {
    const { splitProseSequence } = await import("../passport/library/normalize");
    const r = splitProseSequence(
      "do the first thing, then the second thing, and a third thing. Note.",
      "x",
    );
    expect(r.steps).toEqual(["do the first thing", "the second thing", "a third thing"]);
    expect(r.lossless).toBe(true);
    const m = splitProseSequence(
      "alpha beta, gamma delta, epsilon zeta.",
      "lib-where-our-story-started-V-accessible-gentle",
    );
    expect(m.steps).toEqual(["alpha beta, gamma delta", "epsilon zeta"]);
    expect(m.lossless).toBe(true);
  });
});

describe("life stage mapping", () => {
  it("maps customer options to editorial values without collapsing", async () => {
    const { lifeStageMatch } = await import("../passport/library/lifestage");
    expect(lifeStageMatch(["young_adult", "adult", "mature", "senior"])).toEqual({
      puppy: "no",
      young_adult: "direct",
      adult: "direct",
      senior: "direct",
      unknown: "ask",
    });
    expect(lifeStageMatch(["mature", "senior"])).toEqual({
      puppy: "no",
      young_adult: "no",
      adult: "conditional",
      senior: "direct",
      unknown: "ask",
    });
    expect(lifeStageMatch(["young_adult", "adult"]).senior).toBe("no");
    expect(lifeStageMatch(["puppy", "young_adult", "adult", "mature", "senior"]).unknown).toBe(
      "qualifies",
    );
    expect(lifeStageMatch([]).unknown).toBe("ask");
  });
  it("is present in the eligibility projection for every available edition", () => {
    for (const c of build().eligibility)
      for (const e of c.editions)
        expect(Object.keys(e.lifeStageMatch)).toEqual([
          "puppy",
          "young_adult",
          "adult",
          "senior",
          "unknown",
        ]);
  });
});

describe("image map", () => {
  const b = build();
  const map = {
    version: 1 as const,
    excludedAssets: { "bad.jpg": "implies an unsuitable activity" },
    entries: {} as Record<
      string,
      { status: "mapped" | "gap"; asset?: string; accurateSubject?: boolean }
    >,
  };
  const run = (entries: typeof map.entries, exists = () => true) =>
    import("../passport/library/images").then((m) =>
      m.checkImageMap(b.cores, { ...map, entries }, exists, ["A01", "A20"]),
    );
  it("fails loudly when a primary card has no entry, accepts mapped and explicit gaps", async () => {
    expect((await run({})).errors).toHaveLength(2);
    const ok = await run({
      "lib-alpha": { status: "mapped", asset: "a.jpg", accurateSubject: true },
      "lib-delta": { status: "gap" },
    });
    expect(ok.errors).toEqual([]);
    expect(ok.gaps).toEqual(["lib-delta"]);
  });
  it("rejects a missing, excluded or non-accurate asset", async () => {
    expect(
      (
        await run({
          "lib-alpha": { status: "mapped", asset: "a.jpg", accurateSubject: true },
          "lib-delta": { status: "mapped", asset: "bad.jpg", accurateSubject: true },
        })
      ).errors.join(),
    ).toContain("excluded");
    expect(
      (
        await run({
          "lib-alpha": { status: "mapped", asset: "a.jpg", accurateSubject: false },
          "lib-delta": { status: "gap" },
        })
      ).errors.join(),
    ).toContain("accurate");
    expect(
      (
        await run(
          {
            "lib-alpha": { status: "mapped", asset: "a.jpg", accurateSubject: true },
            "lib-delta": { status: "gap" },
          },
          () => false,
        )
      ).errors.join(),
    ).toContain("does not exist");
  });
});
