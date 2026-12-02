// Synthetic library fixture for the content-ingestion tests. All text is invented placeholder prose; nothing here comes from the real
// adventure library. The shapes mirror the real source (headings, sections A to J, META-CORE and META-ED fences, index, pool, stamp,
// keepsake and legacy tables) so the real parser, normalizer and projections run unchanged.
import type { Registry } from "../passport/library/vocab";

export const FIX_REGISTRY: Registry = {
  stamps: new Set(["first-adventure", "cozy-companion"]),
  themes: { "travel-postcard": ["theme-one", "theme-two"], certificate: ["cert-one"] },
};
export const FIX_POOL = { refs: ["A01", "A22"], substitutes: { A22: "A20" } };
export const FIX_EXPECT = { cores: 7, legacy: 3 };

interface Ed {
  slug: string;
  name: string;
  status?: string;
  steps?: string[];
  prose?: string; // compact "Resolved sequence"
  inherit?: boolean;
  held?: boolean;
  mats?: string[];
  clarify?: string[];
  life?: string[];
  rewards?: string[];
  extra?: string; // appended to the first step (used to inject scan keywords)
}
interface Core {
  ref: string;
  slug: string;
  title: string;
  collectionName: string;
  status: string; // META status
  statusText: string;
  family: string;
  theme: string | null;
  pool?: boolean;
  stamps?: string[];
  eds: Ed[];
  excerpt?: string;
}

const NINE = (w: string) =>
  `${w} ${w}-two ${w}-three ${w}-four ${w}-five ${w}-six ${w}-seven ${w}-eight ${w}-nine ${w}-ten ${w}-eleven ${w}-twelve ${w}-thirteen`;
const step = (w: string, n: number) =>
  `Synthetic ${w} instruction number ${n} walks through an invented placeholder action with distinctive wording ${w}${n}.`;

const CORES: Core[] = [
  {
    ref: "A01",
    slug: "alpha",
    title: "Synthetic Alpha",
    collectionName: "Little Dates Together",
    status: "complete",
    statusText: "COMPLETE",
    family: "travel-postcard",
    theme: "theme-two",
    pool: true,
    stamps: ["first-adventure"],
    eds: [
      {
        slug: "one",
        name: "Alpha one",
        steps: [step("alphaone", 1), step("alphaone", 2), step("alphaone", 3)],
      },
      {
        slug: "two",
        name: "Alpha two",
        steps: [step("alphatwo", 1), step("alphatwo", 2), step("alphatwo", 3), step("alphatwo", 4)],
        mats: ["leash", "familiar mat"],
        clarify: ["Does your dog guard toys?", "Is the floor non-slip?"],
      },
    ],
  },
  {
    ref: "A02",
    slug: "beta",
    title: "Synthetic Beta",
    collectionName: "The Curious Explorer",
    status: "complete",
    statusText: "COMPLETE",
    family: "travel-postcard",
    theme: null,
    stamps: ["cozy-companion"],
    eds: [
      {
        slug: "one",
        name: "Beta one",
        steps: [step("betaone", 1), step("betaone", 2), step("betaone", 3)],
      },
      { slug: "inherits", name: "Beta inherits", inherit: true },
    ],
  },
  {
    ref: "A03",
    slug: "gamma",
    title: "Synthetic Gamma",
    collectionName: "Play, Learn & Bond",
    status: "complete",
    statusText: "COMPLETE",
    family: "certificate",
    theme: "cert-one",
    eds: [
      {
        slug: "compact",
        name: "Gamma compact",
        prose:
          "invented first clause, invented second clause, invented third clause, invented fourth clause. Invented closing note.",
      },
    ],
  },
  {
    ref: "A20",
    slug: "delta",
    title: "Synthetic Delta",
    collectionName: "Play, Learn & Bond",
    status: "complete",
    statusText: "COMPLETE",
    family: "certificate",
    theme: "cert-one",
    stamps: ["first-adventure"],
    eds: [
      {
        slug: "one",
        name: "Delta one",
        steps: [step("deltaone", 1), step("deltaone", 2), step("deltaone", 3)],
      },
    ],
  },
  {
    ref: "A22",
    slug: "ballpit",
    title: "Synthetic Ballpit",
    collectionName: "Play, Learn & Bond",
    status: "partially_held",
    statusText: "PARTIALLY HELD",
    family: "certificate",
    theme: "cert-one",
    pool: true,
    eds: [
      { slug: "outdoor", name: "Ballpit outdoor", status: "held", held: true },
      {
        slug: "indoor",
        name: "Ballpit indoor",
        status: "pending_equipment_verification",
        steps: [step("pitindoor", 1), step("pitindoor", 2), step("pitindoor", 3)],
      },
      {
        slug: "floor",
        name: "Ballpit floor",
        steps: [step("pitfloor", 1), step("pitfloor", 2), step("pitfloor", 3)],
      },
    ],
  },
  {
    ref: "A26",
    slug: "bigball",
    title: "Synthetic Bigball",
    collectionName: "Play, Learn & Bond",
    status: "held",
    statusText: "HELD",
    family: "certificate",
    theme: "cert-one",
    eds: [{ slug: "move", name: "Bigball move", status: "held", held: true }],
  },
  {
    ref: "A38",
    slug: "slow",
    title: "Synthetic Slow",
    collectionName: "life-in-the-slow-lane",
    status: "complete",
    statusText: "COMPLETE",
    family: "travel-postcard",
    theme: null,
    eds: [
      {
        slug: "one",
        name: "Slow one",
        steps: [step("slowone", 1), step("slowone", 2), step("slowone", 3)],
      },
    ],
  },
];

const EXCL =
  '["resource_guarding","recently_adopted_not_settled","puppy_before_vet_clearance","unvaccinated_puppy","pain_or_illness_without_vet_advice"]';
const slugOf = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, "-");

function edMeta(core: Core, e: Ed): string {
  const st = e.status ?? "complete";
  const life = JSON.stringify(
    e.life ?? (e.held ? [] : ["young_adult", "adult", "mature", "senior"]),
  );
  return JSON.stringify({
    id: `lib-${core.slug}-V-${e.slug}`,
    core: `lib-${core.slug}`,
    name: e.name,
    status: st,
    life_stages: JSON.parse(life),
    dog_mobility: "any",
    owner_mobility: "any",
    setting: "indoor",
    transport: "none",
    duration_min: [5, 15],
    prep_min: 3,
    cost_usd: [0, 5],
    required_materials: e.mats ?? ["leash", "water and bowl"],
    physical_demand: "low",
    engagement: "calm",
    rewards: e.rewards ?? ["food_usual", "companionship"],
    food_free_ok: true,
    puppy_before_vet_clearance_ok: false,
    recently_adopted_ok: false,
    sitter_ok: false,
    hard_exclusions: JSON.parse(EXCL),
    clarify: e.clarify ?? ["Does your dog guard toys?"],
    supervision: "together",
  });
}
function coreMeta(core: Core): string {
  return JSON.stringify({
    ref: core.ref,
    id: `lib-${core.slug}`,
    title: core.title,
    primary_collection: core.collectionName,
    secondary_collections: [],
    status: core.status,
    public_preview_status: "synopsis_and_excerpt",
    preview_pool: !!core.pool,
    paid_full_content: true,
    experience_type: "play",
    setting: "indoor",
    duration_min: [5, 15],
    prep_min: 3,
    cost_usd: [0, 5],
    required_materials: ["leash"],
    optional_materials: ["water and bowl"],
    transport: "none",
    physical_demand: "low",
    engagement: "calm",
    life_stages: ["young_adult", "adult", "mature", "senior"],
    dog_mobility: "any",
    owner_mobility: "any",
    environment_requirements: ["a clear floor"],
    enjoyed_activity_matches: ["toy_play"],
    reward_reliance: "food_or_toy",
    sensitivity_flags_excluded: [],
    food_involvement: "optional_rewards",
    exposure: { people: "none", dogs: "none", noise: "low", crowds: "none" },
    supervision: "together",
    caregiver_ok: false,
    hard_exclusions: JSON.parse(EXCL),
    clarification_requirements: ["Does your dog guard toys?"],
    stamp_map: core.stamps ?? [],
    keepsake: { family: core.family, theme: core.theme },
    legacy_lineage: {
      equivalent_legacy_ids: core.ref === "A01" ? ["adv-aaaaaa"] : [],
      incorporated_legacy_ids: core.ref === "A02" ? ["adv-bbbbbb"] : [],
    },
    edition_ids: core.eds.map((e) => `lib-${core.slug}-V-${e.slug}`),
  });
}

function coreBlock(c: Core): string {
  const A = [
    `- **Title:** ${c.title}`,
    `- **Hook:** An invented hook for ${c.slug}.`,
    `- **Synopsis:** An invented synopsis for the ${c.slug} placeholder adventure, written only for tests.`,
    `- **Public preview excerpt:** ${c.excerpt ?? `Invented excerpt ${NINE(c.slug + "excerpt")}.`}`,
    `- **Duration:** 5 to 15 minutes`,
    `- **Preparation:** 3 minutes`,
    `- **Expected cost:** $0 to $5`,
    `- **Setting:** Indoors`,
    `- **Required equipment:** Leash; a mat.`,
    `- **Additional equipment cost:** $0.`,
    `- **Supervision:** Together`,
    `- **Essential suitability:** Invented suitability note for ${c.slug}.`,
  ].join("\n");
  const D = [1, 2, 3, 4]
    .map((n) => `${n}. **Core ${c.slug} step ${n}.** ${step("core" + c.slug, n)}`)
    .join("\n");
  const E = c.eds
    .map((e, i) => {
      const head = `###### E${i + 1} — ${e.name} (\`lib-${c.slug}-V-${e.slug}\`)${e.held ? " — HELD" : ""}`;
      if (e.held) return `${head}\n- **HELD. Precise blocker:** invented blocker text.\n`;
      const body: string[] = [
        `- **Compatible:** invented. **Not compatible:** invented. **Clarify first:** invented.`,
        `- 5-15 min · prep 3 min · $0 · leash · low · calm · together`,
      ];
      if (e.steps) {
        body.push("- **Instructions:**");
        e.steps.forEach((s, k) =>
          body.push(`  ${k + 1}. ${s}${k === 0 && e.extra ? " " + e.extra : ""}`),
        );
      } else if (e.prose) body.push(`- Resolved sequence: ${e.prose}`);
      else if (e.inherit)
        body.push(
          `- Resolved sequence. All steps as in section D, with these specifics: invented specifics for ${e.slug}, changing only the invented setting.`,
        );
      body.push(
        `- **Safety conditions:** invented safety text. **Natural stopping point:** invented.`,
      );
      return `${head}\n${body.join("\n")}\n`;
    })
    .join("\n");
  const J = [
    "```json META-CORE",
    coreMeta(c),
    "```",
    "```json META-ED",
    ...c.eds.map((e) => edMeta(c, e)),
    "```",
  ].join("\n");
  return [
    `#### ${c.ref} — ${c.title}`,
    `\`lib-${c.slug}\` · Collection: ${c.collectionName} · Secondary tags: none · Status: ${c.statusText}`,
    "",
    "##### A. Discovery card and public preview",
    A,
    "",
    "##### B. Personalized introduction",
    `{dog} gets an invented introduction for ${c.slug}, {owner}.`,
    "",
    "##### C. Before we begin",
    "- **Required materials:** leash.",
    "- **No-chew version:** use the mat alone.",
    "",
    "##### D. The experience",
    D,
    "",
    "##### E. Authored editions",
    "",
    E,
    "",
    "##### F. Know when to pause",
    `- Stop when the invented pause condition for ${c.slug} appears.`,
    "",
    "##### G. A natural ending",
    `Invented ending sentence for ${c.slug}.`,
    "",
    "##### H. Optional memory and keepsake",
    `- **Memory prompt:** invented prompt for ${c.slug}?`,
    "",
    "##### I. A moment worth capturing",
    `Invented capture moment for ${c.slug}.`,
    "",
    "##### J. Metadata",
    J,
    "",
  ].join("\n");
}

export function synthLibrary(opts: { cores?: Core[] } = {}): string {
  const cores = opts.cores ?? CORES;
  const idx = cores
    .map(
      (c) =>
        `| ${c.ref} | ${c.title} | ${c.collectionName.replace("life-in-the-slow-lane", "Life in the Slow Lane")} | \`lib-${c.slug}\` | ${c.statusText} | 1 / 0 | ${c.pool ? "yes" : ""} |  |`,
    )
    .join("\n");
  const keep = cores
    .map(
      (c) => `| ${c.ref} | ${c.family} | ${c.theme ?? "null (Phase 5 selects existing theme)"} |`,
    )
    .join("\n");
  const poolLines = ["A01", "A22"]
    .map((r) => {
      const c = cores.find((x) => x.ref === r);
      return c
        ? `**${r} ${c.title}** (\`lib-${c.slug}\`; 5 to 15 minutes; cost $0 to $5; indoor).`
        : "";
    })
    .join("\n");
  return [
    "# Synthetic library",
    "",
    "## 3. The core index",
    "",
    "| Ref | Final title | Collection | Stable ID | Status | Editions | Preview pool | Replacement core |",
    "|---|---|---|---|---|---|---|---|",
    idx,
    "",
    "## 4. The collections",
    "",
    "## 5. Full adventure content",
    "",
    "### Collection 1: Synthetic",
    "",
    ...cores.map(coreBlock),
    "## 6. The pool",
    "",
    poolLines,
    "",
    "## 7. Summary",
    "",
    "## 8. Stamp and keepsake mappings",
    "",
    "| Stamp | Cores mapped |",
    "|---|---|",
    "| `first-adventure` | 2 (A01, A20) |",
    "",
    "| Ref | Keepsake family | Theme |",
    "|---|---|---|",
    keep,
    "",
    "## 9. Legacy mapping",
    "",
    "| Legacy ID | Existing title | Existing access | Successor core | Relationship | Counts | Legacy-only? | Flags |",
    "|---|---|---|---|---|---|---|---|",
    "| adv-aaaaaa | Old A | free | A01 Synthetic Alpha (`lib-alpha`) | Equivalent | Yes | Kept openable | none flagged |",
    "| adv-bbbbbb | Old B | premium | A02 Synthetic Beta (`lib-beta`) | Incorporated (material reused) | No | Kept openable (not the forward path) | H5 chew or stuffed-chew component |",
    "| adv-cccccc | Old C | premium | none | Legacy-only | No | Yes | none flagged |",
    "",
    "## 10. Simulations",
    "",
  ].join("\n");
}
export const FIX_CORES = CORES;
export { slugOf };
