#!/usr/bin/env node
// Scans a build output directory for premium text. Run by the lead after `vite build`:
//   node scripts/check-leaks.mjs dist          (also try .output/public if that is where the build writes)
// Fails (exit 1) when it finds
//   1. any marker string taken from the synthetic premium fixtures (src/passport/fixtures/premium.synthetic.ts), or
//   2. an `instructions` array that sits next to `access:"premium"` (a non-free card shipped in the bundle).
// REAL PREMIUM TEXT: since the owner decision of 2026-11-30 (docs/PREMIUM-IN-REPO.md) the catalogue is tracked in the SERVER-ONLY folder
// private-content/premium/adventures, and that folder is the default source of real fragments, so every run proves the paid text is
// absent from the scanned directory. The scan target must NOT be private-content (the one place the text is allowed): it is refused.
// Scan dist (client + static output), public/, content/, src/ and any other directory; only the server function bundle may hold the text.
// `--premium-dir <folder>` (or PREMIUM_DIR) overrides the folder (e.g. a protected package) to also scan for REAL premium fragments
// (titles, ids, instructions, twist, safety text, clue/reveal/objective/completion/memoryPrompt) taken from that folder:
//   PREMIUM_DIR=<protected package folder>/adventures node scripts/check-leaks.mjs dist
// Fragments are never printed in full (40 characters). Needs Node 22.18+ (imports the TypeScript fixture directly).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { syntheticPremium } from "../src/passport/fixtures/premium.synthetic.ts";

const argv = process.argv.slice(2);
const pdIdx = argv.indexOf("--premium-dir");
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BUNDLED_DIR = join(root, "private-content", "premium", "adventures");
const premiumDir =
  (pdIdx >= 0 ? argv[pdIdx + 1] : process.env.PREMIUM_DIR) ||
  (existsSync(BUNDLED_DIR) ? BUNDLED_DIR : undefined);
const dir = argv.find((a, i) => !a.startsWith("--") && (pdIdx < 0 || i !== pdIdx + 1));
if (!dir) {
  console.error("usage: node scripts/check-leaks.mjs <build output dir> [--premium-dir <folder>]");
  process.exit(2);
}
const TEXT = /\.(?:js|mjs|cjs|ts|tsx|css|html|json|txt|xml|map|webmanifest|svg|md|yml|yaml)$/i;

export const PREMIUM_TEXT_KEYS = [
  "clue",
  "reveal",
  "objective",
  "twist",
  "completion",
  "memoryPrompt",
];
/** Real premium fragments from a folder of <id>.json files: whole fields only, at least 12 characters. */
export function realMarkers(folder) {
  const out = new Set();
  for (const f of readdirSync(folder)) {
    if (!f.endsWith(".json")) continue;
    let a;
    try {
      a = JSON.parse(readFileSync(join(folder, f), "utf8"));
    } catch {
      continue;
    }
    const parts = [
      a.title,
      a.id,
      ...PREMIUM_TEXT_KEYS.map((k) => a[k]),
      ...(Array.isArray(a.instructions) ? a.instructions : []),
      ...(Array.isArray(a.safety) ? a.safety : []),
    ];
    for (const p of parts) if (typeof p === "string" && p.trim().length >= 12) out.add(p.trim());
  }
  return [...out];
}
export function markers() {
  const out = new Set();
  for (const a of syntheticPremium) {
    for (const k of PREMIUM_TEXT_KEYS) if (typeof a[k] === "string") out.add(a[k]);
    for (const s of [...a.instructions, ...a.safety]) out.add(s);
    out.add(a.title);
    out.add(a.id);
  }
  return [...out];
}

/** Finds `instructions` arrays whose surrounding record says it is premium. Returns offsets. */
export function premiumInstructionHits(text) {
  const hits = [];
  const re = /["']?instructions["']?\s*:\s*\[/g;
  let m;
  while ((m = re.exec(text))) {
    const near = text.slice(Math.max(0, m.index - 4000), m.index + 4000);
    if (/["']?access["']?\s*:\s*["']premium["']/.test(near)) hits.push(m.index);
  }
  return hits;
}

function* walk(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    const st = statSync(p);
    if (st.isDirectory()) yield* walk(p);
    else if (TEXT.test(n)) yield p;
  }
}

const abs = resolve(dir);
if (abs === join(root, "private-content") || abs.startsWith(join(root, "private-content") + sep)) {
  console.error(
    "Refusing: private-content is the server-only folder that is ALLOWED to hold premium text. Scan a build output, public/, content/ or src/.",
  );
  process.exit(2);
}
const found = [];
const ms = markers();
let real = [];
if (premiumDir) {
  try {
    real = realMarkers(resolve(premiumDir));
  } catch (e) {
    console.error(`Premium folder not readable: ${premiumDir}`);
    process.exit(2);
  }
  if (real.length === 0) {
    console.error(`No premium fragments found in ${premiumDir}: wrong folder?`);
    process.exit(2);
  }
}
let files = 0;
for (const f of walk(abs)) {
  files++;
  const text = readFileSync(f, "utf8");
  // Source files (.ts/.tsx) legitimately hold the synthetic fixtures and test data, so only REAL premium fragments are checked there.
  const isSource = /\.tsx?$/.test(f);
  for (const m of isSource ? [] : ms)
    if (text.includes(m))
      found.push(`${f.replace(root + "/", "")}: contains fixture marker "${m.slice(0, 40)}"`);
  for (const m of real)
    if (text.includes(m))
      found.push(
        `${f.replace(root + "/", "")}: contains a REAL premium fragment (${m.length} chars, starts "${m.slice(0, 40)}")`,
      );
  for (const at of isSource ? [] : premiumInstructionHits(text))
    found.push(
      `${f.replace(root + "/", "")}: instructions array next to access:"premium" at offset ${at}`,
    );
}
if (files === 0) {
  console.error(`No text files found in ${abs}: wrong directory?`);
  process.exit(2);
}
if (found.length) {
  console.error(`LEAK CHECK FAILED (${found.length}):\n${found.join("\n")}`);
  process.exit(1);
}
console.log(
  `Leak check passed: ${files} files scanned, ${ms.length} fixture markers${premiumDir ? `, ${real.length} REAL premium fragments` : " (no premium folder given: real premium text NOT checked; set PREMIUM_DIR on the owner machine)"}, no premium instructions.`,
);
