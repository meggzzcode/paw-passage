#!/usr/bin/env node
// Builds the SERVER-ONLY runtime file of the new library from the generated artifacts (docs/PHASE6-INTEGRATION.md section 1):
//   node scripts/library-v2-runtime.mjs [--generated <dir>] [--out <file>]
// Default input .private/library-v2/generated (git-ignored), default output private-content/library-v2/runtime.json (TRACKED for the engineering-branch preview delivery, docs/PREVIEW-DELIVERY.md; server-only, never under public/).
// The file holds the engine facts (no instructions), the public cards, the premium projection and the reward cores. It is read only
// by src/server/passport/library-v2.ts at run time (Netlify `included_files`), never imported by a route, component or src/lib,
// never written under public/ or dist/. Refuses to run when the generated manifest hashes do not match the files.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildEngineLibrary } from "../src/passport/v2/library.ts";

// Same mapping as coresFromProjection in src/passport/save-v3/rewards.ts (not imported: that module uses extensionless imports).
const coresFromProjection = (rows) =>
  rows.map((r) => ({
    id: r.id,
    stamps: [...(r.stampMap ?? [])],
    collection: r.collection,
    counted: r.customerVisible && !r.excludedByDecision,
  }));
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const opt = (n, d) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : d);
const gen = resolve(opt("--generated", join(root, ".private", "library-v2", "generated")));
const out = resolve(opt("--out", join(root, "private-content", "library-v2", "runtime.json")));
if (!existsSync(join(gen, "manifest.json"))) {
  console.error("library-v2-runtime: no generated manifest in " + gen);
  process.exit(2);
}
const manifest = JSON.parse(readFileSync(join(gen, "manifest.json"), "utf8"));
for (const [f, m] of Object.entries(manifest.files)) {
  const sha = createHash("sha256")
    .update(readFileSync(join(gen, f)))
    .digest("hex");
  if (sha !== m.sha256) {
    console.error("library-v2-runtime: hash mismatch for " + f + " (run content-ingest build)");
    process.exit(1);
  }
}
const read = (f) => JSON.parse(readFileSync(join(gen, f), "utf8"));
const cores = read("cores.json");
const editions = read("editions.json");
const runtime = {
  v: 1,
  sourceSha256: manifest.sourceSha256,
  counts: manifest.counts,
  engine: buildEngineLibrary(cores, editions),
  publicProjection: read("public-projection.json"),
  // Premium entries gain the reward and keepsake facts of the same core (W1's mapping): stamps = the card-linked stamp map,
  // keepsake = family plus the resolved theme (null when the library gave none: the client falls back to the family default).
  premium: read("premium-projection.json").map((p) => {
    const c = cores.find((x) => x.id === p.id);
    return {
      ...p,
      stamps: c ? [...(c.stampMap ?? [])] : [],
      keepsake: c ? { family: c.keepsake.family, theme: c.keepsake.themeResolved ?? null } : null,
    };
  }),
  rewardCores: coresFromProjection(cores),
};
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(runtime));
console.log(
  `library-v2-runtime: wrote ${out} (${runtime.engine.cores.length} engine cores, ${runtime.publicProjection.cards.length} cards, ${runtime.premium.length} premium, ${runtime.rewardCores.length} reward cores)`,
);
