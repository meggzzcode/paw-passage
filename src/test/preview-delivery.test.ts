import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildFlagProblems } from "@/passport/flag-guard";
import { RUNTIME_RELATIVE } from "@/server/passport/library-v2";

// Preview delivery (docs/PREVIEW-DELIVERY.md): the new library goes out on Netlify BRANCH DEPLOYS of the engineering branch only.
const raw = readFileSync("netlify.toml", "utf8");
// comments stripped: assertions are about live configuration only
const toml = raw
  .split("\n")
  .filter((l) => !l.trim().startsWith("#"))
  .join("\n");
const ART = RUNTIME_RELATIVE.join("/");

const walk = (dir: string, out: string[] = []): string[] => {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
};

describe("preview delivery: flags are branch-deploy only", () => {
  const block = (name: string) => {
    const i = toml.indexOf(`[${name}]`);
    if (i < 0) return null;
    const rest = toml.slice(i + name.length + 2);
    const next = rest.search(/\n\[/);
    return next < 0 ? rest : rest.slice(0, next);
  };
  it("sets the two build flags in [context.branch-deploy.environment] and nothing risky", () => {
    const b = block("context.branch-deploy.environment") ?? "";
    expect(b).toMatch(/VITE_UI_V2\s*=\s*"all"/);
    expect(b).toMatch(/VITE_LIBRARY_V2\s*=\s*"on"/);
    expect(b).not.toMatch(/PP_SAVE_V3_WRITES|PP_RELEASE_CUTOVER_AT|AUTH_EMAIL|RESEND|GUMROAD/);
  });
  it("no flag appears in production, the default build environment or the deploy-preview context", () => {
    expect(toml).not.toMatch(/\[context\.production/);
    expect(block("build.environment")).not.toMatch(/VITE_UI_V2|VITE_LIBRARY_V2|PP_/);
    expect(toml).not.toMatch(/\[context\.deploy-preview/);
    expect(toml.match(/VITE_UI_V2\s*=/g)).toHaveLength(1);
    expect(toml.match(/PP_SAVE_V3_WRITES\s*=/g)).toBeNull();
  });
  it("the flag guard accepts exactly this combination and a production build without the block is all-off", () => {
    expect(buildFlagProblems({ VITE_UI_V2: "all", VITE_LIBRARY_V2: "on" } as never)).toEqual([]);
    expect(buildFlagProblems({} as never)).toEqual([]);
  });
});

describe("preview delivery: the committed runtime artifact is server-only", () => {
  it("is tracked at the stable path used by included_files, outside public/ and src/", () => {
    expect(ART).toBe("private-content/library-v2/runtime.json");
    expect(existsSync(ART)).toBe(true);
    expect(execFileSync("git", ["ls-files", ART], { encoding: "utf8" }).trim()).toBe(ART);
    expect(toml).toContain(`included_files = ["${ART}"]`);
    expect(ART.startsWith("public/")).toBe(false);
  });
  it("is not blocked by .gitignore and not served: publish dir is dist, publicDir is public", () => {
    expect(spawnSync("git", ["check-ignore", "-q", ART]).status).toBe(1); // 1 = not ignored
  });
  it("no file under public/ carries it, no redirect or header publishes the folder", () => {
    expect(walk("public").some((f) => /runtime\.json$|library-v2/i.test(f))).toBe(false);
    const live = toml
      .split("\n")
      .filter((l) => !l.trim().startsWith("#"))
      .join("\n");
    expect(live.match(/private-content/g)?.length).toBe(1); // only included_files
    expect(toml).toContain('publish = "dist"');
  });
  it("only the server module references the artifact path; no client file imports it", () => {
    const hits = walk("src")
      .filter((f) => /\.(ts|tsx)$/.test(f) && !f.startsWith("src/test"))
      .filter((f) =>
        /private-content\/library-v2|runtime\.json|RUNTIME_RELATIVE/.test(readFileSync(f, "utf8")),
      );
    expect(hits.sort()).toEqual(["src/server/passport/library-v2.ts"]);
  });
  it("a built dist (when present) never contains the artifact", () => {
    if (!existsSync("dist")) return;
    expect(walk("dist").some((f) => /runtime\.json$/.test(f))).toBe(false);
  });
});

describe("Netlify function route list covers every server endpoint", () => {
  it("every /api path literal the handlers know is in netlify/functions/api.ts config.path", () => {
    const cfg = new Set(
      [...readFileSync("netlify/functions/api.ts", "utf8").matchAll(/"(\/api\/[^"]+)"/g)].map(
        (m) => m[1],
      ),
    );
    const cfgCovers = (p: string) =>
      cfg.has(p) || [...cfg].some((c) => c?.endsWith("/*") && p.startsWith(c.slice(0, -1)));
    const known = ["api.ts", "auth-routes.ts"].flatMap((f) =>
      [
        ...readFileSync(join("src/server/passport", f), "utf8").matchAll(
          /"(\/api\/[a-z0-9/_-]*[a-z0-9_])"/g,
        ),
      ].map((m) => m[1] as string),
    );
    for (const p of [
      "/api/auth/config",
      "/api/auth/signin/request",
      "/api/auth/first-access/request",
      "/api/auth/redeem",
      "/api/auth/email/link",
      "/api/discovery/match",
      "/api/library/catalogue",
      "/api/library/premium",
      "/api/library/engine",
    ])
      expect(cfgCovers(p), p).toBe(true);
    expect(known.length).toBeGreaterThan(10);
    for (const p of known) expect(cfgCovers(p), p).toBe(true);
  });
});
