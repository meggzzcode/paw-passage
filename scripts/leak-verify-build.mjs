#!/usr/bin/env node
// One command for the Phase 6 build-artifact leak verification (docs/PHASE6-INTEGRATION.md section 6). Run after
//   NITRO_PRESET=netlify npm run build   (and node scripts/library-v2-runtime.mjs for the API part)
// 1. scans dist/ (client JS, sw.js, source maps, static JSON, HTML, sitemap) and .netlify/functions-internal (the SSR server) with
//    scripts/check-leaks.mjs: legacy premium markers, the real legacy catalogue and the new library (whole fragments + 12-word runs);
// 2. reports what kinds of files were actually covered (so "no source maps" is visible, not assumed);
// 3. bundles netlify/functions/api.ts the way a function bundler would and proves the new library is NOT inlined in it (it is read
//    from the runtime file shipped with the function), then
// 4. runs scripts/leak-scan-api.mjs: every unauthenticated API response, from the real handler, carries no premium text.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { fragmentsFrom, scanForLibraryText } from "../src/passport/library/leak-fragments.ts";
import { withoutPublicText } from "../src/passport/library/leak-public.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const run = (script, args) =>
  execFileSync("node", [join(root, "scripts", script), ...args], {
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"],
  }).toString();
let failed = false;
const step = (name, fn) => {
  try {
    console.log(`PASS ${name}: ${fn().trim().split("\n").pop()}`);
  } catch (e) {
    failed = true;
    console.error(
      `FAIL ${name}:\n${(e.stdout ?? "").toString()}${(e.stderr ?? e.message).toString()}`,
    );
  }
};
const outputs = ["dist", ".netlify/functions-internal"].filter((d) => existsSync(join(root, d)));
if (!outputs.length) {
  console.error("no build output (dist/): run NITRO_PRESET=netlify npm run build first");
  process.exit(2);
}
function* walk(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) yield* walk(p);
    else yield p;
  }
}
const kinds = { js: 0, map: 0, json: 0, html: 0, "sw.js": 0, other: 0 };
for (const o of outputs)
  for (const f of walk(join(root, o))) {
    if (f.endsWith("sw.js")) kinds["sw.js"]++;
    else if (f.endsWith(".map")) kinds.map++;
    else if (/\.m?js$/.test(f)) kinds.js++;
    else if (f.endsWith(".json")) kinds.json++;
    else if (f.endsWith(".html")) kinds.html++;
    else kinds.other++;
  }
console.log(`build output covered: ${outputs.join(", ")} -> ${JSON.stringify(kinds)}`);
step("build output scan (client, static JSON, sw.js, maps, SSR server)", () =>
  run("check-leaks.mjs", outputs),
);

const rtFile = join(root, "private-content", "library-v2", "runtime.json");
if (existsSync(rtFile)) {
  step("function bundle does not inline the new library", () => {
    const tmp = mkdtempSync(join(tmpdir(), "pp-fn-"));
    try {
      const out = join(tmp, "api.mjs");
      execFileSync(
        join(root, "node_modules", ".bin", "rolldown"),
        [
          join(root, "netlify/functions/api.ts"),
          "--file",
          out,
          "--format",
          "esm",
          "--platform",
          "node",
        ],
        { cwd: root, stdio: ["ignore", "ignore", "pipe"] },
      );
      const rt = JSON.parse(readFileSync(rtFile, "utf8"));
      const { frags } = withoutPublicText(fragmentsFrom(rt.premium), [
        rt.publicProjection,
        rt.engine.cores.flatMap((c) => [c.title, ...c.editions.map((e) => e.name)]),
      ]);
      const text = readFileSync(out, "utf8");
      const hits = scanForLibraryText(text, frags);
      if (hits.length)
        throw new Error(
          `function bundle inlines library text: ${hits.map((h) => h.start).join("; ")}`,
        );
      return `function bundle ${Math.round(text.length / 1024)} KB, no library text (read at run time from the included file)`;
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
  step("API responses (real handler, test provider)", () => run("leak-scan-api.mjs", []));
} else
  console.log(
    "SKIP function bundle and API checks: no private-content runtime file (node scripts/library-v2-runtime.mjs)",
  );
process.exit(failed ? 1 : 0);
