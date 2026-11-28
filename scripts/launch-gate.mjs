#!/usr/bin/env node
// Launch gate for the commercial wiring. Fails (exit 1) with a plain message for every problem; run it before the
// production deploy and again after setting the Netlify variables:
//   node scripts/launch-gate.mjs                 repository checks (checkout link, support email, site URL, policy pages, docs)
//   node scripts/launch-gate.mjs --env           ALSO checks the production variables in this shell's environment
//                                                (names only are printed, never values; run it on a machine where you loaded them)
// It is deliberately NOT part of `vite build`: previews and the pre-launch builds must keep building while checkout is closed.
// Needs Node 22.18+ (imports the TypeScript checkout rules directly, like scripts/check-leaks.mjs).
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { checkoutUrlProblem } from "../src/config/checkout.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Pure so a test can feed it a fake repository. `read(path)` returns text or null. */
export function gate({ read, exists, env = null }) {
  const problems = [];
  const bad = (m) => problems.push(m);
  const settingsText = read("content/settings.yml");
  const settings = settingsText ? (parse(settingsText) ?? {}) : {};

  const link = String(settings.checkoutUrl ?? "").trim();
  if (!link)
    bad(
      "content/settings.yml: checkoutUrl is empty, so the buy button would show 'Checkout opens soon' in production. Paste the Gumroad product link.",
    );
  else {
    const p = checkoutUrlProblem(link);
    if (p) bad(`content/settings.yml: checkoutUrl ${p}.`);
  }
  const email = String(settings.contactEmail ?? "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
    bad(
      "content/settings.yml: contactEmail is empty or not an email address (customers need a support address).",
    );
  const site = String(settings.siteUrl ?? "").trim();
  if (!/^https:\/\/[A-Za-z0-9.-]+$/.test(site) || /example|localhost/.test(site))
    bad("content/settings.yml: siteUrl must be the real https site address.");

  for (const f of [
    "refund-policy",
    "terms",
    "privacy",
    "contact",
    "welcome",
    "unlock",
    "restore-access",
  ])
    if (!exists(`src/routes/${f}.tsx`))
      bad(`src/routes/${f}.tsx is missing (policy, support, purchase or sign-in page).`);

  const siteTs = read("src/config/site.ts") ?? "";
  if (!/price:\s*"\$19\.99"/.test(siteTs))
    bad('src/config/site.ts: offer.price is not "$19.99" (must match the Gumroad listing).');

  const doc = read("docs/GUMROAD-SETUP.md") ?? "";
  for (const name of ["GUMROAD_PRODUCT_ID", "SESSION_SECRET", "PP_DATA_KEY"])
    if (!doc.includes(name)) bad(`docs/GUMROAD-SETUP.md does not document ${name}.`);

  const toml = read("netlify.toml") ?? "";
  for (const name of [
    "GUMROAD_PRODUCT_ID",
    "SESSION_SECRET",
    "PP_DATA_KEY",
    "PP_ALLOW_TEST_PROVIDER",
  ])
    if (new RegExp(`^\\s*${name}\\s*=`, "m").test(toml))
      bad(
        `netlify.toml sets ${name}. It must only be set in the Netlify dashboard (production scope), never committed.`,
      );

  if (env) {
    if (!String(env.GUMROAD_PRODUCT_ID ?? "").trim())
      bad("Environment: GUMROAD_PRODUCT_ID is not set.");
    for (const n of ["SESSION_SECRET", "PP_DATA_KEY"])
      if (String(env[n] ?? "").length < 32)
        bad(`Environment: ${n} is missing or shorter than 32 characters.`);
    if (env.PP_ALLOW_TEST_PROVIDER === "1")
      bad("Environment: PP_ALLOW_TEST_PROVIDER=1 must not be set for production.");
    if (env.VITE_CHECKOUT_URL)
      bad(
        "Environment: VITE_CHECKOUT_URL is no longer used; the checkout link lives in content/settings.yml. Remove the variable.",
      );
  }
  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const read = (p) => (existsSync(join(root, p)) ? readFileSync(join(root, p), "utf8") : null);
  const problems = gate({
    read,
    exists: (p) => existsSync(join(root, p)),
    env: process.argv.includes("--env") ? process.env : null,
  });
  if (problems.length) {
    console.error(`LAUNCH GATE FAILED (${problems.length}):`);
    for (const p of problems) console.error(` - ${p}`);
    process.exit(1);
  }
  console.log(
    "Launch gate passed: checkout link, support email, site URL, policy pages and docs are in place.",
  );
}
