// Stable identity ledger and generated-artifact manifest with drift detection.
// The committed ledger holds identifiers only (no text). Identifiers are append-only: removing or renaming a released id fails the build.
import { createHash } from "node:crypto";
import { canonicalJson } from "./text.ts";

export interface IdentityLedger {
  version: 1;
  cores: string[];
  editions: string[];
  legacy: string[];
}
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export function ledgerFrom(
  coreIds: string[],
  editionIds: string[],
  legacyIds: string[],
): IdentityLedger {
  const u = (xs: string[]) => [...new Set(xs)].sort();
  return { version: 1, cores: u(coreIds), editions: u(editionIds), legacy: u(legacyIds) };
}
export function mergeLedger(committed: IdentityLedger, current: IdentityLedger): IdentityLedger {
  return ledgerFrom(
    [...committed.cores, ...current.cores],
    [...committed.editions, ...current.editions],
    [...committed.legacy, ...current.legacy],
  );
}
/** removed: ids the ledger knows that the build no longer produces (fatal). added: new ids not yet recorded (fatal until the ledger is updated). */
export function checkLedger(committed: IdentityLedger, current: IdentityLedger) {
  const diff = (a: string[], b: string[]) => a.filter((x) => !b.includes(x));
  return {
    removed: [
      ...diff(committed.cores, current.cores),
      ...diff(committed.editions, current.editions),
      ...diff(committed.legacy, current.legacy),
    ],
    added: [
      ...diff(current.cores, committed.cores),
      ...diff(current.editions, committed.editions),
      ...diff(current.legacy, committed.legacy),
    ],
  };
}
export const ledgerJson = (l: IdentityLedger) => canonicalJson(l);

export const GENERATOR = "paws-library-ingest";
export const GENERATOR_VERSION = "1";
export interface Manifest {
  generator: string;
  generatorVersion: string;
  sourceSha256: string;
  counts: Record<string, number>;
  files: Record<string, { sha256: string; bytes: number }>;
}
export function buildManifest(
  sourceSha256: string,
  files: Record<string, string>,
  counts: Record<string, number>,
): Manifest {
  const out: Manifest["files"] = {};
  for (const name of Object.keys(files).sort())
    out[name] = { sha256: sha256(files[name]!), bytes: Buffer.byteLength(files[name]!) };
  return {
    generator: GENERATOR,
    generatorVersion: GENERATOR_VERSION,
    sourceSha256,
    counts,
    files: out,
  };
}
/** Byte-compares freshly generated files with the stored ones (and the source hash with the manifest). Returns the drifted names. */
export function driftCheck(
  fresh: Record<string, string>,
  stored: Record<string, string | undefined>,
  storedManifest: Manifest | undefined,
  sourceSha256: string,
): string[] {
  const drift: string[] = [];
  for (const name of Object.keys(fresh)) if (stored[name] !== fresh[name]) drift.push(name);
  for (const name of Object.keys(stored))
    if (!(name in fresh) && stored[name] !== undefined) drift.push(`${name} (unexpected)`);
  if (!storedManifest) drift.push("manifest.json (missing)");
  else {
    if (storedManifest.sourceSha256 !== sourceSha256)
      drift.push("manifest.sourceSha256 (source changed)");
    if (storedManifest.generatorVersion !== GENERATOR_VERSION)
      drift.push("manifest.generatorVersion");
    for (const [n, f] of Object.entries(storedManifest.files))
      if (stored[n] !== undefined && sha256(stored[n]!) !== f.sha256)
        drift.push(`${n} (hash differs from manifest)`);
  }
  return drift;
}
