#!/usr/bin/env node
// Phase 6 content ingestion CLI (deterministic; Node 22.18+ imports the TypeScript pipeline directly).
//   node scripts/content-ingest.mjs build   [--source <md>] [--out <dir>] [--update-ledger]
//   node scripts/content-ingest.mjs check   [--source <md>] [--out <dir>]      (drift + ledger + validation; exit 1 on any failure)
//   node scripts/content-ingest.mjs report  [--source <md>]                     (counts, reasons, unmapped; no generated files written)
// The source of record and every generated artifact live in the git-ignored directory .private/library-v2/ (premium text stays local).
// The only committed output is src/passport/library/identity-ledger.json (identifiers, no text).
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildLibrary } from "../src/passport/library/index.ts";
import { loadRegistry } from "../src/passport/library/registry.ts";
import { checkLedger, ledgerJson, mergeLedger } from "../src/passport/library/ledger.ts";
import { driftCheck } from "../src/passport/library/ledger.ts";
import { HELD_REVIEWS } from "../src/passport/library/held-reviews.ts";
import { checkImageMap } from "../src/passport/library/images.ts";
import { LEGACY_EQUIVALENCE_APPROVALS } from "../src/passport/library/legacy-approvals.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const cmd = argv[0] ?? "report";
const opt = (n, d) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : d);
const privateDir = join(root, ".private", "library-v2");
const source = resolve(opt("--source", join(privateDir, "source", "FINAL_ADVENTURE_LIBRARY.md")));
const outDir = resolve(opt("--out", join(privateDir, "generated")));
const ledgerPath = join(root, "src", "passport", "library", "identity-ledger.json");

if (!existsSync(source)) {
  console.error(
    `Source library not found: ${source}\nPlace the canonical FINAL_ADVENTURE_LIBRARY.md in .private/library-v2/source/ (it is never committed).`,
  );
  process.exit(2);
}
const md = readFileSync(source, "utf8");
const b = buildLibrary(md, {
  registry: loadRegistry(root),
  heldReviews: HELD_REVIEWS,
  legacyApprovals: LEGACY_EQUIVALENCE_APPROVALS,
});
const imageMap = JSON.parse(
  readFileSync(join(root, "src", "passport", "library", "image-map.json"), "utf8"),
);
const imageCheck = checkImageMap(b.cores, imageMap, (a) => existsSync(join(root, a)));
const committed = existsSync(ledgerPath)
  ? JSON.parse(readFileSync(ledgerPath, "utf8"))
  : { version: 1, cores: [], editions: [], legacy: [] };
const led = checkLedger(committed, b.ledger);

function summary() {
  const r = b.report;
  console.log(
    `cores ${JSON.stringify(r.coresByAvailability)}  editions ${JSON.stringify(r.editionsByAvailability)}`,
  );
  for (const s of b.summaries)
    console.log(
      `  ${s.id.padEnd(26)} target ${s.target}  visible ${s.cores.customerVisible}  (avail ${s.cores.available} pend ${s.cores.pending} held ${s.cores.held} excluded ${s.cores.excludedByDecision})  editions ${s.editions.available}/${s.editions.total}`,
    );
  console.log(
    `images: ${imageCheck.mapped.length} primary mapped, ${imageCheck.gaps.length} explicit gaps (${imageCheck.gaps.join(" ")}), ${imageCheck.errors.length} errors`,
  );
  console.log(
    `customer-visible cores: ${b.claims.availableCores} (target 52); "50+" supportable: ${b.claims.claim50Plus}`,
  );
  console.log(
    `unmapped materials ${r.unmapped.materials}, clarifications ${r.unmapped.clarifications}; held-scan flagged unreviewed ${r.heldScan.flaggedUnreviewed}; validation issues ${b.global.length}; rejected cores ${r.rejectedCores.length}, editions ${r.rejectedEditions.length}`,
  );
}

if (cmd === "build") {
  if (argv.includes("--update-ledger"))
    writeFileSync(ledgerPath, ledgerJson(mergeLedger(committed, b.ledger)));
  else if (led.added.length || led.removed.length)
    console.warn(
      `ledger differs (added ${led.added.length}, removed ${led.removed.length}); rerun with --update-ledger to append new ids`,
    );
  mkdirSync(outDir, { recursive: true });
  for (const [n, t] of Object.entries(b.files)) writeFileSync(join(outDir, n), t);
  writeFileSync(join(outDir, "manifest.json"), JSON.stringify(b.manifest, null, 2) + "\n");
  summary();
  console.log(`wrote ${Object.keys(b.files).length + 1} files to ${outDir}`);
} else if (cmd === "check") {
  const stored = {};
  if (existsSync(outDir))
    for (const f of readdirSync(outDir))
      if (f !== "manifest.json" && f.endsWith(".json"))
        stored[f] = readFileSync(join(outDir, f), "utf8");
  const mf = existsSync(join(outDir, "manifest.json"))
    ? JSON.parse(readFileSync(join(outDir, "manifest.json"), "utf8"))
    : undefined;
  const drift = driftCheck(b.files, stored, mf, b.manifest.sourceSha256);
  const fails = [];
  if (drift.length) fails.push(`generated-content drift: ${drift.join(", ")}`);
  if (led.removed.length)
    fails.push(`identity ledger: ${led.removed.length} released id(s) removed or renamed`);
  if (led.added.length)
    fails.push(
      `identity ledger: ${led.added.length} new id(s) not recorded (run build --update-ledger and commit)`,
    );
  if (b.global.length) fails.push(`validation: ${b.global.length} global issue(s)`);
  if (imageCheck.errors.length) fails.push(`image map: ${imageCheck.errors.join("; ")}`);
  if (b.claims.milestoneMargin < 0) fails.push("milestone 50 unreachable");
  summary();
  if (fails.length) {
    console.error("LIBRARY CHECK FAILED\n" + fails.join("\n"));
    process.exit(1);
  }
  console.log("Library check passed (no drift, ledger intact).");
} else {
  summary();
  if (b.global.length) console.log(JSON.stringify(b.global, null, 1));
}
