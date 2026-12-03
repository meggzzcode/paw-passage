import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// The paid library is NOT tracked; a git-ignored local working copy may sit in content/premium/ (one JSON per adventure). The website build must never read, glob, watch or
// bundle it. This test builds nothing: it asserts the source of every build-time reader excludes that folder.
const REPO = process.cwd();
const walk = (d: string): string[] =>
  readdirSync(d).flatMap((n) => {
    if (n === "node_modules" || n === ".git" || n === "dist" || n === ".output") return [];
    const p = join(d, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

// Minimal glob -> RegExp (supports ** and *), enough for import.meta.glob patterns.
const globToRe = (g: string) =>
  new RegExp(
    "^" +
      g
        .replace(/[.+^${}()|[\]\\]/g, "\\$&")
        .replace(/\*\*\//g, "(?:.*/)?")
        .replace(/\*/g, "[^/]*") +
      "$",
  );

describe("content/premium is never read by the site build", () => {
  it("no import.meta.glob pattern in src/ can match a content/premium file", () => {
    const sample = ["content/premium/adv-abc123.json", "content/premium/sub/adv-abc123.json"];
    const bad: string[] = [];
    for (const f of walk(join(REPO, "src")).filter((p) => /\.(?:ts|tsx)$/.test(p))) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(/import\.meta\.glob\(\s*(\[[^\]]*\]|"[^"]*"|'[^']*')/g)) {
        const pats = [...m[1]!.matchAll(/["']([^"']+)["']/g)].map((x) => x[1]!);
        for (const pat of pats) {
          // resolve relative patterns against the file's folder
          const abs = join(f, "..", pat).replace(REPO + "/", "");
          const norm = pat.startsWith(".") ? abs : pat.replace(/^\//, "");
          if (sample.some((s) => globToRe(norm).test(s))) bad.push(`${f}: ${pat}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it("no source file imports from content/premium", () => {
    for (const f of walk(join(REPO, "src")).filter((p) => /\.(?:ts|tsx)$/.test(p))) {
      if (f.includes(join("src", "test"))) continue;
      expect(readFileSync(f, "utf8"), f).not.toMatch(/(?<!private-)content\/premium/);
    }
  });

  it("the content plugin excludes content/premium from reading and watching", () => {
    const src = readFileSync(join(REPO, "plugins", "content.ts"), "utf8");
    expect(src).toMatch(/EXCLUDED_CONTENT_DIR\s*=\s*"premium"/);
    expect(src).toMatch(/d === join\(dir, EXCLUDED_CONTENT_DIR\)\) return/);
    // it lists content files only by explicit name or sub-folder (guides); never the whole content tree for reading
    expect(src).not.toMatch(/readdirSync\(join\(root,\s*"content"\)\)/);
  });

  it("the build output folder and Netlify config never publish content/", () => {
    const toml = readFileSync(join(REPO, "netlify.toml"), "utf8");
    expect(toml).not.toMatch(/publish\s*=\s*"content/);
    // The preview-delivery artifact (docs/PREVIEW-DELIVERY.md) is the one allowed included file under private-content/library-v2.
    expect(toml).not.toMatch(
      /included_files[^\n]*(?<!private-)content(?!\/library-v2\/runtime\.json)/,
    );
  });

  it("scripts/check-leaks.mjs scans only the directory it is given (build output), never content/", () => {
    const src = readFileSync(join(REPO, "scripts", "check-leaks.mjs"), "utf8");
    expect(src).not.toMatch(/(?<!private-)content\/premium|"content"/);
  });
});

// Owner decision 2026-11-30 (docs/PREMIUM-IN-REPO.md): the catalogue is tracked in the SERVER-ONLY folder private-content/premium and
// ships inside the function bundle. These checks keep it away from every client-reachable path.
describe("private-content/premium stays server-only", () => {
  const sourceFiles = () =>
    walk(join(REPO, "src")).filter(
      (p) => /\.(?:ts|tsx)$/.test(p) && !p.includes(join("src", "test")),
    );

  it("only the two server modules (bundled-library.ts, library-v2.ts: preview-delivery artifact path) reference private-content", () => {
    const users = sourceFiles().filter((f) => /private-content/.test(readFileSync(f, "utf8")));
    expect(users.map((f) => f.replace(REPO + "/", ""))).toEqual([
      "src/server/passport/bundled-library.ts",
      "src/server/passport/library-v2.ts",
    ]);
  });

  it("only src/server/passport/netlify.ts imports bundled-library (never a route, component or lib file)", () => {
    const users = sourceFiles().filter((f) => /bundled-library/.test(readFileSync(f, "utf8")));
    expect(users.map((f) => f.replace(REPO + "/", ""))).toEqual(["src/server/passport/netlify.ts"]);
    for (const f of walk(join(REPO, "netlify", "functions")))
      if (!/api\.ts$/.test(f))
        expect(readFileSync(f, "utf8"), f).not.toMatch(/bundled-library|private-content/);
  });

  it("no import.meta.glob pattern in src/ can match a private-content file", () => {
    const sample = [
      "private-content/premium/adventures/adv-abc123.json",
      "private-content/premium/index.ts",
    ];
    for (const f of sourceFiles()) {
      for (const m of readFileSync(f, "utf8").matchAll(
        /import\.meta\.glob\(\s*(\[[^\]]*\]|"[^"]*"|'[^']*')/g,
      )) {
        for (const x of m[1]!.matchAll(/["']([^"']+)["']/g)) {
          const pat = x[1]!;
          const norm = pat.startsWith(".")
            ? join(f, "..", pat).replace(REPO + "/", "")
            : pat.replace(/^\//, "");
          expect(
            sample.some((s) => globToRe(norm).test(s)),
            `${f}: ${pat}`,
          ).toBe(false);
        }
      }
    }
  });

  it("nothing under public/ and no publish setting exposes private-content", () => {
    expect(existsSync(join(REPO, "public", "private-content"))).toBe(false);
    const toml = readFileSync(join(REPO, "netlify.toml"), "utf8");
    expect(toml).not.toMatch(/publish\s*=\s*"(?:private-content|\.|\/)"/);
    expect(toml).not.toMatch(/\[\[redirects\]\][^[]*private-content/);
  });

  it("the content plugin never reads private-content", () => {
    expect(readFileSync(join(REPO, "plugins", "content.ts"), "utf8")).not.toMatch(
      /private-content/,
    );
  });

  it("the generated index and preview index are in sync with the adventures (premium-bundle --check)", () => {
    const r = spawnSync("node", [join(REPO, "scripts", "premium-bundle.mjs"), "--check"], {
      encoding: "utf8",
      env: { PATH: process.env["PATH"] ?? "" },
    });
    expect(r.stderr.replace(/\(node:[\s\S]*?\n/g, "")).not.toMatch(/FAILED/);
    expect(r.status).toBe(0);
  });

  it("every premium adventure is tracked in git under private-content/premium/adventures only", () => {
    const r = spawnSync("git", ["ls-files", "--", "private-content"], {
      cwd: REPO,
      encoding: "utf8",
    });
    if (r.status !== 0) return; // not a git checkout
    const files = r.stdout.split("\n").filter(Boolean);
    expect(files.length).toBeGreaterThan(100);
    for (const f of files)
      expect(f).toMatch(
        /^private-content\/premium\/(?:adventures\/adv-[a-z0-9]{6}\.json|index\.ts|previews-index\.json|README\.md)$|^private-content\/library-v2\/runtime\.json$/,
      );
  });
});
