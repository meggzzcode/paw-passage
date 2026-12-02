// Generated-artifact manifest, drift detection and the stable identity ledger (synthetic fixtures only).
import { describe, expect, it } from "vitest";
import { buildLibrary } from "../passport/library/index";
import {
  checkLedger,
  driftCheck,
  ledgerFrom,
  mergeLedger,
  sha256,
} from "../passport/library/ledger";
import { FIX_EXPECT, FIX_POOL, FIX_REGISTRY, synthLibrary } from "./library-fixture";

const opts = { registry: FIX_REGISTRY, heldReviews: {}, expect: FIX_EXPECT, pool: FIX_POOL };
const gen = (md = synthLibrary()) => buildLibrary(md, opts);

describe("deterministic generation and drift detection", () => {
  it("regenerating the same source gives byte-identical files and manifest", () => {
    const a = gen();
    const b = gen();
    expect(b.files).toEqual(a.files);
    expect(b.manifest).toEqual(a.manifest);
  });
  it("the manifest records the source hash and a hash per generated file", () => {
    const a = gen();
    expect(a.manifest.sourceSha256).toBe(sha256(synthLibrary()));
    for (const [n, t] of Object.entries(a.files))
      expect(a.manifest.files[n]!.sha256).toBe(sha256(t));
  });
  it("detects no drift when stored files match", () => {
    const a = gen();
    expect(driftCheck(a.files, a.files, a.manifest, a.manifest.sourceSha256)).toEqual([]);
  });
  it("detects an edited source (the stored manifest hash differs)", () => {
    const a = gen();
    const edited = synthLibrary().replace(
      "Invented ending sentence for alpha",
      "Invented ending sentence for alpha, edited",
    );
    const b = gen(edited);
    const d = driftCheck(b.files, a.files, a.manifest, b.manifest.sourceSha256);
    expect(d.some((x) => x.startsWith("manifest.sourceSha256"))).toBe(true);
    expect(d).toContain("premium-projection.json");
  });
  it("detects a hand-edited generated file and a missing manifest", () => {
    const a = gen();
    const tampered = {
      ...a.files,
      "public-projection.json": a.files["public-projection.json"]!.replace(
        "Synthetic Alpha",
        "Tampered",
      ),
    };
    const d = driftCheck(a.files, tampered, a.manifest, a.manifest.sourceSha256);
    expect(d).toContain("public-projection.json");
    expect(d.some((x) => x.includes("hash differs from manifest"))).toBe(true);
    expect(driftCheck(a.files, a.files, undefined, a.manifest.sourceSha256)).toContain(
      "manifest.json (missing)",
    );
  });
  it("detects an unexpected extra generated file", () => {
    const a = gen();
    expect(
      driftCheck(a.files, { ...a.files, "stray.json": "{}" }, a.manifest, a.manifest.sourceSha256),
    ).toContain("stray.json (unexpected)");
  });
});

describe("identity ledger", () => {
  const a = gen();
  it("holds identifiers only", () => {
    expect(Object.keys(a.ledger).sort()).toEqual(["cores", "editions", "legacy", "version"]);
    expect(JSON.stringify(a.ledger)).not.toMatch(/instruction|Synthetic/);
  });
  it("passes when ids are unchanged and reports new ids until the ledger is appended", () => {
    expect(checkLedger(a.ledger, a.ledger)).toEqual({ removed: [], added: [] });
    const smaller = ledgerFrom(a.ledger.cores.slice(1), a.ledger.editions, a.ledger.legacy);
    expect(checkLedger(smaller, a.ledger).added).toEqual([a.ledger.cores[0]]);
    expect(checkLedger(mergeLedger(smaller, a.ledger), a.ledger)).toEqual({
      removed: [],
      added: [],
    });
  });
  it("fails when a released id is removed or renamed", () => {
    const renamed = gen(synthLibrary().replaceAll("lib-delta", "lib-renamed"));
    const r = checkLedger(a.ledger, renamed.ledger);
    expect(r.removed).toContain("lib-delta");
    expect(r.removed).toContain("lib-delta-V-one");
    expect(r.added).toContain("lib-renamed");
  });
  it("the ledger is append-only: merging never drops an id", () => {
    const m = mergeLedger(a.ledger, ledgerFrom(["lib-new"], [], []));
    expect(m.cores).toContain("lib-delta");
    expect(m.cores).toContain("lib-new");
  });
});
