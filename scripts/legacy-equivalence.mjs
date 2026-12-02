#!/usr/bin/env node
// Phase 6 legacy equivalence and frozen legacy registry (Prompt 09 sections 23 and 24). Ids and verdicts only; no instruction text is
// read into any output. Commands:
//   node scripts/legacy-equivalence.mjs registry   rebuild src/passport/save-v3/legacy-registry.json (117 ids: lane, stamps, collections,
//                                                  relationship, restriction class). Needs .private/library-v2/generated/legacy-map.json.
//   node scripts/legacy-equivalence.mjs basis      record sha256 hashes of the legacy source and the successor projection entry that each
//                                                  verdict was based on (so a later content change forces a new review). Local only.
//   node scripts/legacy-equivalence.mjs verify     structural checks (always) and basis-hash drift checks (when .private exists). Exit 1 on failure.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "src", "passport", "save-v3");
const regPath = join(dir, "legacy-registry.json");
const eqPath = join(dir, "legacy-equivalence.json");
const priv = join(root, ".private", "library-v2", "generated");
const sha = (s) => createHash("sha256").update(s).digest("hex");
const canon = (v) =>
  Array.isArray(v)
    ? `[${v.map(canon).join(",")}]`
    : v && typeof v === "object"
      ? `{${Object.keys(v)
          .sort()
          .map((k) => `${JSON.stringify(k)}:${canon(v[k])}`)
          .join(",")}}`
      : JSON.stringify(v);
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));

/** none -> open; only the fabric swallow flag -> fabric_review (never assumed harmless); any other flag -> component_held. */
export function classifyRestriction(flags) {
  if (!flags.length) return "open";
  if (flags.every((f) => f.startsWith("fabric"))) return "fabric_review";
  return "component_held";
}

function legacySource(id) {
  const prem = join(root, "private-content", "premium", "adventures", `${id}.json`);
  if (existsSync(prem))
    return { lane: "premium", file: prem, data: readJson(prem), raw: readFileSync(prem, "utf8") };
  const free = join(root, "content", "adventures", `${id}.yml`);
  if (existsSync(free)) {
    const raw = readFileSync(free, "utf8");
    return { lane: "free", file: free, data: parseYaml(raw), raw };
  }
  return null;
}

function buildRegistry() {
  const mapPath = join(priv, "legacy-map.json");
  if (!existsSync(mapPath))
    throw new Error(
      "missing .private/library-v2/generated/legacy-map.json (run content-ingest build)",
    );
  const map = readJson(mapPath);
  const entries = {};
  for (const r of [...map].sort((a, b) => (a.legacyId < b.legacyId ? -1 : 1))) {
    const src = legacySource(r.legacyId);
    if (!src) throw new Error(`no source for ${r.legacyId}`);
    entries[r.legacyId] = {
      lane: src.lane,
      status: src.data.status,
      stamps: [...(src.data.stamps ?? [])].sort(),
      collections: [...(src.data.collections ?? [])].sort(),
      relationship: r.relationship,
      successorId: r.successorId ?? null,
      restrictionFlags: [...r.restrictionFlags].sort(),
      restriction: classifyRestriction(r.restrictionFlags),
    };
  }
  return { v: 1, frozenAt: "565227a", count: Object.keys(entries).length, entries };
}

function verifyStructure() {
  const problems = [];
  const reg = readJson(regPath);
  const eq = readJson(eqPath);
  const ids = Object.keys(reg.entries);
  if (ids.length !== 117 || reg.count !== 117)
    problems.push(`registry must retain all 117 ids (has ${ids.length})`);
  if (eq.pairs.length !== 12) problems.push(`expected 12 pairs, found ${eq.pairs.length}`);
  const seen = new Set();
  for (const p of eq.pairs) {
    if (seen.has(p.legacyId)) problems.push(`duplicate pair ${p.legacyId}`);
    seen.add(p.legacyId);
    const row = reg.entries[p.legacyId];
    if (!row) {
      problems.push(`${p.legacyId} not in registry`);
      continue;
    }
    if (!["equivalent", "equivalent_edition_level"].includes(row.relationship))
      problems.push(
        `${p.legacyId}: registry relationship is ${row.relationship}, not a proposed equivalent`,
      );
    if (
      ![
        "equivalent",
        "equivalent_edition_level",
        "not_equivalent",
        "insufficient_evidence",
      ].includes(p.verdict)
    )
      problems.push(`${p.legacyId}: bad verdict`);
    const eqv = p.verdict === "equivalent" || p.verdict === "equivalent_edition_level";
    if (p.approved && !eqv) problems.push(`${p.legacyId}: approved without an Equivalent verdict`);
    if (!p.approved && eqv)
      problems.push(`${p.legacyId}: equivalent but not approved (record why or approve)`);
    if (p.verdict === "equivalent_edition_level" && !p.edition)
      problems.push(`${p.legacyId}: edition-level needs an edition`);
    if (!p.reasons?.length) problems.push(`${p.legacyId}: reasons required`);
    if (p.successorCore && row.successorId && row.successorId !== p.successorCore)
      problems.push(`${p.legacyId}: successor core differs from registry`);
  }
  for (const [id, row] of Object.entries(reg.entries))
    if ((row.relationship === "incorporated" || row.relationship === "legacy_only") && seen.has(id))
      problems.push(`${id}: ${row.relationship} must never be in the equivalence list`);
  return { problems, eq, reg };
}

function verifyBasis(eq) {
  const problems = [];
  const prem = join(priv, "premium-projection.json");
  const cores = join(priv, "cores.json");
  if (!existsSync(prem) || !existsSync(cores)) return { problems, checked: 0 };
  const projection = readJson(prem);
  let checked = 0;
  for (const p of eq.pairs) {
    if (!p.basis) {
      problems.push(`${p.legacyId}: no recorded basis (run basis)`);
      continue;
    }
    const src = legacySource(p.legacyId);
    const succ = projection.find((x) => x.id === p.successorCore);
    if (!src || !succ) {
      problems.push(`${p.legacyId}: source missing`);
      continue;
    }
    if (sha(src.raw) !== p.basis.legacy)
      problems.push(`${p.legacyId}: legacy source changed since the comparison (re-review)`);
    if (sha(canon(succ)) !== p.basis.successor)
      problems.push(
        `${p.legacyId}: successor ${p.successorCore} changed since the comparison (re-review)`,
      );
    checked++;
  }
  return { problems, checked };
}

const cmd = process.argv[2] ?? "verify";
if (cmd === "registry") {
  const reg = buildRegistry();
  const lines = Object.entries(reg.entries).map(
    ([k, v]) => ` ${JSON.stringify(k)}:${JSON.stringify(v)}`,
  );
  writeFileSync(
    regPath,
    `{"v":${reg.v},"frozenAt":${JSON.stringify(reg.frozenAt)},"count":${reg.count},"entries":{\n${lines.join(",\n")}\n}}\n`,
  );
  const c = {};
  for (const e of Object.values(reg.entries)) c[e.restriction] = (c[e.restriction] ?? 0) + 1;
  console.log(`registry: ${reg.count} ids`, c);
} else if (cmd === "basis") {
  const eq = readJson(eqPath);
  const projection = readJson(join(priv, "premium-projection.json"));
  for (const p of eq.pairs) {
    const src = legacySource(p.legacyId);
    const succ = projection.find((x) => x.id === p.successorCore);
    if (!src || !succ) throw new Error(`cannot hash ${p.legacyId}`);
    p.basis = { legacy: sha(src.raw), successor: sha(canon(succ)) };
  }
  writeFileSync(eqPath, `${JSON.stringify(eq, null, 2)}\n`);
  console.log("basis hashes recorded for", eq.pairs.length, "pairs");
} else if (cmd === "verify") {
  const { problems, eq } = verifyStructure();
  const b = verifyBasis(eq);
  const all = [...problems, ...b.problems];
  const count = (v) => eq.pairs.filter((p) => p.verdict === v).length;
  console.log(
    `pairs: ${eq.pairs.length}; equivalent ${count("equivalent")}, edition-level ${count("equivalent_edition_level")}, not equivalent ${count("not_equivalent")}, insufficient ${count("insufficient_evidence")}; approved ${eq.pairs.filter((p) => p.approved).length}; basis hashes checked ${b.checked}`,
  );
  if (all.length) {
    for (const p of all) console.error(`FAIL ${p}`);
    process.exit(1);
  }
  console.log("legacy equivalence: ok");
} else {
  console.error("usage: legacy-equivalence.mjs registry|basis|verify");
  process.exit(2);
}
