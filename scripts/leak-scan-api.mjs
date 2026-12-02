#!/usr/bin/env node
// Extends the build-artifact leak verification to API RESPONSES (docs/PHASE6-INTEGRATION.md section 6). It bundles the real server
// handler (createApi) with rolldown, runs it locally with the test provider and in-memory stores, and requests every endpoint
// WITHOUT a session, then with one:
//   unauthenticated responses (and 401/403 bodies) must contain no premium fragment of the new library (whole fragments or 12-word runs);
//   the authenticated premium endpoint must contain them (a sanity check that the scanner can see them), and only that endpoint does.
// Needs the local runtime file (node scripts/library-v2-runtime.mjs). Exit 0 pass, 1 leak or sanity failure, 2 setup problem.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { fragmentsFrom, scanForLibraryText } from "../src/passport/library/leak-fragments.ts";
import { withoutPublicText } from "../src/passport/library/leak-public.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const runtime = join(root, ".private", "library-v2", "runtime", "library-v2.json");
if (!existsSync(runtime)) {
  console.error("leak-scan-api: no runtime file; run node scripts/library-v2-runtime.mjs");
  process.exit(2);
}
const rt = JSON.parse(readFileSync(runtime, "utf8"));
// Premium fragments that the PUBLIC card projection already carries by design are not leaks (see leak-public.ts).
const { frags, excluded } = withoutPublicText(fragmentsFrom(rt.premium), [
  rt.publicProjection,
  rt.engine.cores.flatMap((c) => [c.title, ...c.editions.map((e) => e.name)]),
]);
const tmp = mkdtempSync(join(tmpdir(), "pp-leak-"));
try {
  const out = join(tmp, "entry.mjs");
  execFileSync(
    join(root, "node_modules", ".bin", "rolldown"),
    [
      join(root, "scripts/leak-harness/entry.ts"),
      "--file",
      out,
      "--format",
      "esm",
      "--platform",
      "node",
    ],
    { stdio: ["ignore", "ignore", "inherit"], cwd: root },
  );
  const { makeApi, ORIGIN } = await import(pathToFileURL(out).href);
  const { api, hasLibrary, libraryV2 } = makeApi();
  if (!hasLibrary) {
    console.error("leak-scan-api: the bundled handler did not load the runtime file");
    process.exit(2);
  }
  const call = async (method, path, o = {}) => {
    const h = {
      origin: ORIGIN,
      "content-type": "application/json",
      ...(o.cookie ? { cookie: o.cookie } : {}),
    };
    if (o.csrf) h["x-pp-csrf"] = o.csrf;
    const res = await api.handle(
      new Request(ORIGIN + path, {
        method,
        headers: h,
        ...(method === "GET" ? {} : { body: JSON.stringify(o.body ?? {}) }),
      }),
    );
    const text = await res.text();
    return { path: `${method} ${path}`, status: res.status, text, res };
  };
  const { sampleProfile } = await import(pathToFileURL(out).href);
  const emptyProfile = sampleProfile();
  const unauth = [];
  const cards = libraryV2.publicProjection.cards.map((c) => c.id);
  for (const p of [
    "/api/session",
    "/api/premium/summary",
    "/api/previews",
    "/api/library/catalogue",
    "/api/library/premium",
    "/api/library/engine",
    "/api/premium/adventures",
    "/api/progress",
    "/api/account/export",
    "/api/auth/config",
    "/api/push/config",
    "/api/nope",
  ])
    unauth.push(await call("GET", p));
  for (const id of cards) unauth.push(await call("GET", `/api/library/catalogue?id=${id}`));
  unauth.push(await call("POST", "/api/previews/match", { body: { dog: {} } }));
  for (let rot = 0; rot < 6; rot++)
    unauth.push(
      await call("POST", "/api/discovery/match", {
        body: { v: 2, profile: emptyProfile, rotation: rot },
      }),
    );
  unauth.push(
    await call("POST", "/api/discovery/match", {
      body: { v: 2, profile: { ...emptyProfile, lifeStage: "unknown" } },
    }),
  );
  unauth.push(await call("POST", "/api/access/activate", { body: { code: "TEST-NOPE-12345678" } }));
  const bad = [];
  for (const r of unauth) {
    const hits = scanForLibraryText(r.text, frags);
    if (hits.length)
      bad.push(
        `${r.path} (HTTP ${r.status}): ${hits.map((h) => `${h.kind} ${h.length} chars "${h.start}"`).join("; ")}`,
      );
  }
  // authenticated: only the entitled premium endpoint may carry the text
  const act = await call("POST", "/api/access/activate", { body: { code: "TEST-VALID-ABC12345" } });
  const cookie = act.res.headers.get("set-cookie").split(";")[0];
  const prem = await call("GET", "/api/library/premium", { cookie });
  const sanity = scanForLibraryText(prem.text, frags).length > 0 && prem.status === 200;
  const others = [];
  for (const p of [
    "/api/session",
    "/api/progress",
    "/api/premium/summary",
    "/api/library/engine",
    "/api/premium/summary",
  ])
    others.push(await call("GET", p, { cookie }));
  for (const r of others)
    if (scanForLibraryText(r.text, frags).length)
      bad.push(`${r.path} (authenticated): carries premium text`);
  if (!sanity)
    bad.push(
      "sanity: the entitled premium endpoint did not return the premium projection (scanner or endpoint broken)",
    );
  console.log(
    `leak-scan-api: ${unauth.length} unauthenticated and ${others.length + 1} authenticated responses checked against ${frags.exact.length} fragments + ${frags.runs.size} text runs (${excluded} shared with public cards or customer-facing edition labels excluded); entitled premium endpoint ${prem.text.length} bytes (sanity ${sanity ? "ok" : "FAILED"}).`,
  );
  if (bad.length) {
    console.error(`API LEAK CHECK FAILED (${bad.length}):\n${bad.join("\n")}`);
    process.exit(1);
  }
  console.log(
    "API leak check passed: no premium text of the new library in any unauthenticated response, or in any other authenticated endpoint.",
  );
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
