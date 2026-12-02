// Premium-library leak detection: helpers and the real scripts/check-leaks.mjs against a synthetic library projection.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { buildLibrary } from "../passport/library/index";
import {
  decodeEmbedded,
  fragmentsFrom,
  scanForLibraryText,
} from "../passport/library/leak-fragments";
import { FIX_EXPECT, FIX_POOL, FIX_REGISTRY, synthLibrary } from "./library-fixture";

const b = buildLibrary(synthLibrary(), {
  registry: FIX_REGISTRY,
  heldReviews: {},
  expect: FIX_EXPECT,
  pool: FIX_POOL,
});
const premium = JSON.parse(b.files["premium-projection.json"]!);
const frags = fragmentsFrom(premium);
const stepText: string = premium.find((c: { id: string }) => c.id === "lib-alpha").editions[1]
  .instructions.steps[0].body;

describe("fragmentsFrom and scanForLibraryText", () => {
  it("builds whole fragments and word runs from the premium projection only", () => {
    expect(frags.exact.length).toBeGreaterThan(10);
    expect(frags.runs.size).toBeGreaterThan(10);
  });
  it("finds a whole premium sentence however it is embedded", () => {
    expect(scanForLibraryText(`var a=${JSON.stringify(stepText)};`, frags).length).toBeGreaterThan(
      0,
    );
    expect(
      scanForLibraryText(`<p>${stepText.replace(/ /g, "&#32;").replace(/'/g, "&#39;")}</p>`, frags)
        .length,
    ).toBeGreaterThan(0);
    expect(
      scanForLibraryText(
        `"${stepText.replace(/[a-z]/g, (c) => (c === "i" ? "\\u0069" : c))}"`,
        frags,
      ).length,
    ).toBeGreaterThan(0);
  });
  it("finds a 12-word run inside unrelated text", () => {
    const run = stepText.split(" ").slice(0, 14).join(" ");
    expect(
      scanForLibraryText(`lorem ipsum ${run} dolor sit`, frags).some((h) => h.kind === "run"),
    ).toBe(true);
  });
  it("does not flag ordinary text or the public excerpt", () => {
    expect(
      scanForLibraryText(
        "The quick brown fox jumps over the lazy dog many many times today",
        frags,
      ),
    ).toEqual([]);
    expect(scanForLibraryText(JSON.stringify(b.publicProjection), frags)).toEqual([]);
  });
  it("never reports more than 40 characters of a fragment", () => {
    for (const h of scanForLibraryText(stepText, frags))
      expect(h.start.length).toBeLessThanOrEqual(40);
  });
  it("decodes common escapes", () => {
    expect(decodeEmbedded("dog\\u2019s &#39;x&#39; &amp;")).toBe("dog's 'x' &");
  });
});

describe("scripts/check-leaks.mjs against the synthetic library", () => {
  const root = mkdtempSync(join(tmpdir(), "leakfix-"));
  const lib = join(root, "lib");
  mkdirSync(lib);
  writeFileSync(join(lib, "premium-projection.json"), b.files["premium-projection.json"]!);
  const clean = join(root, "clean");
  const dirty = join(root, "dirty");
  const maps = join(root, "maps");
  mkdirSync(clean);
  mkdirSync(dirty);
  mkdirSync(maps);
  writeFileSync(
    join(clean, "index.html"),
    "<p>nothing premium here, only ordinary words about walking dogs</p>",
  );
  writeFileSync(join(clean, "public.json"), JSON.stringify(b.publicProjection));
  writeFileSync(
    join(dirty, "sw.js"),
    `self.addEventListener("fetch",()=>{});var t=${JSON.stringify(stepText)};`,
  );
  writeFileSync(
    join(maps, "app.js.map"),
    JSON.stringify({ version: 3, sourcesContent: [`const t = "${stepText}";`] }),
  );
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  const run = (d: string) => {
    try {
      execFileSync("node", ["scripts/check-leaks.mjs", d, "--library-dir", lib], {
        cwd: process.cwd(),
        stdio: "pipe",
        env: { ...process.env, PREMIUM_DIR: "" },
      });
      return 0;
    } catch (e) {
      return (e as { status: number }).status;
    }
  };
  it("passes a clean directory (including the public projection)", () =>
    expect(run(clean)).toBe(0));
  it("fails when a service worker file embeds premium text", () => expect(run(dirty)).toBe(1));
  it("fails when a source map embeds premium text", () => expect(run(maps)).toBe(1));
  it("refuses to scan the ignored local premium directory", () =>
    expect(run(join(process.cwd(), ".private"))).toBe(2));
});
