# Cowork handoff

The one current list of what remains, in the owner's seven phases. Google tasks keep their ids from `docs/GOOGLE-SETUP.md` (R, P, L, T, M, A groups) and are not repeated here.

**Rules.** Nothing here may spend money, publish, deploy or change DNS or billing without the owner's explicit authorization in that session. Never paste a secret, license code, token or banking detail into chat, a file, a commit or a screenshot; the owner enters secrets in the Netlify web UI only. The repository, Netlify site, domain, Search Console, GA4, Pages CMS and Lovable project stay as they are: no new repository, no history rewrite.

**Standing facts.** The one-time price in `offer` (`src/config/site.ts`) must equal the price on the Gumroad product; no subscription. Photos stay on the device. Gifting, PWA install prompts and push stay disabled (`flags.gifting=false`, `PWA_ENABLED=false`, `flags.notifications=false`). The protected premium package lives outside the repository; the repository tracks no premium text. Preview testing uses SYNTHETIC content only; the real library goes only into an access-controlled environment after the owner authorizes it. Quote library counts only from `node scripts/library-stats.mjs --md`.

## Recorded decisions

| Topic                 | Decision                                                                                                                                                                                                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lovable (Option C)    | Leave Lovable `main` alone until the final integrated app is approved, then a controlled merge into `main`. After that `main` is authoritative; obsolete branches are retired only when safe and approved, and premium files are removed from `main`'s tree at that point |
| Markets and consent   | US-first marketing; analytics stays opt-in (Basic Google Consent Mode); the Cookies section of `/privacy` must match                                                                                                                                                      |
| Shared devices        | Approved. Anonymous intro progress may merge into the first paying customer; another customer's records never merge automatically. Test with two customers                                                                                                                |
| Gifting, PWA, push    | Disabled                                                                                                                                                                                                                                                                  |
| Price and positioning | Unchanged: one-time, no subscription; tagline "A lifetime of little adventures." (brand lines: `src/config/brand.ts`)                                                                                                                                                     |
| Content               | FROZEN after the targeted additions in phase 2                                                                                                                                                                                                                            |
| Sign-out everywhere   | Not offered                                                                                                                                                                                                                                                               |

## The seven phases (in order)

1. **Final Lovable design approval.** The owner approves the design in Lovable. Lovable has committed a retheme to `main` (`59cd632`) and a plan file (`5941db1`); nothing is merged before approval (`docs/DESIGN-INTEGRATION.md`, `docs/DESIGN-ASSET-LICENSES.md`).
2. **Selective visual integration and targeted repo corrections.** Bring in only what is needed, restyle the consent surface (behavior unchanged). Corrections: Quiet Garden added to the package; Treasure Island adaptable variation; one more free outdoor card (puppies, limited-mobility and noise-sensitive dogs); family ranking fix. Then content is frozen.
3. **Final integrated tests and owner package verification.** Fill the Last verified run tables in `docs/QA-REPORT.md` for the proposed launch commit; run the leak checks and `node scripts/sanitize-check.mjs` (0 findings); rebuild the owner package (`marketing/README.md`) and check its six sections.
4. **Netlify preview, protected storage, real-device tests, Google preparation, support verification.**
   - Netlify: manual deploys only, auto builds stopped, branch deploys off; record the live deploy id and the rollback target (`docs/NETLIFY-PREVIEW.md`).
   - Protected storage: import and backup per `docs/PREMIUM-CONTENT-WORKFLOW.md`, preview store with synthetic content first.
   - Real iPhone and Android, preview only, test codes only: sign-out on this device (progress stays; restore works); second person on a shared phone; consent behavior; keepsake export has no EXIF or GPS and no image upload; free flow with 44 px targets and reduced motion. Report OS and browser versions for every failure.
   - Netlify preview (free per Netlify's credit docs: Deploy Previews and branch deploys cost 0 credits; confirm by comparing credits before and after): needs NO environment variables (previews fall back to public throwaway values and the test provider, synthetic content only). Steps: ask Lovable not to push to `main`; Activate builds; add branch `claude/lucid-davinci-l2fixa` under Branch deploys; a branch deploy starts when a commit is pushed to the branch (the Netlify Trigger deploy button only builds `main`, 15 credits: do not click it); the lead pushes a commit once builds are on (a push made while builds are stopped never builds, so push after activating); run the preview checks (test-code activation, paid home shows no price or purchase button, noindex header, no analytics); then Stop builds again and confirm production still serves `main@6d80efb`.
   - Google: read-only inspection now (R1 to R10); change nothing, export history first. Cleanup is planned from the findings and changed only after approval.
   - Support: write to the address on `/contact` from an outside address and confirm a reply from the same address (launch blocker).
5. **Gumroad setup and live transaction verification.** Owner-only for account, payout and any purchase. Product at the `offer` price with license keys; product id and checkout link entered in Netlify; verify the license response fields with a real test key; one authorized purchase, restore on a second browser, refund and revocation; set the refund period on the product (the site states none); buyers-only email workflow (`docs/EMAIL-NUDGES.md`); attribution findings (T1 to T5). Do not claim pin-to-sale attribution.
6. **Authorized production launch, Search Console updates, marketing distribution.** Needs the owner's written approval in that session, the launch gates in `docs/LAUNCH-CHECKLIST.md` at Pass, and a rollback copy plus a secure backup. Afterwards: `node scripts/verify-site.mjs <site url>`, `node scripts/check-leaks.mjs` on the build, sitemap and Search Console updates, weekly checks for the first month (M1, A1 to A9), then marketing distribution (`docs/MARKETING.md`). Recovery is a Netlify production rollback.
7. **Customer acquisition and commercial validation.** Measure against the thresholds in `docs/DECISIONS.md`; no invented figures; review price only with data.

## Still to confirm (owner)

Canonical host (www or apex); the two flagged 301s (`docs/GOOGLE-SETUP.md` 2.3); Gumroad attribution option; internal-traffic IPs for GA4 (never written to the repo); GA4 retention; deleting old GA4 items; source and license of every Lovable image and font (`docs/DESIGN-ASSET-LICENSES.md`); deletion-request policy and lawyer review of trust pages (`docs/POLICIES-REVIEW.md`); the definition of "bonus experiences" before any public copy uses a number. Transfer facts for a future sale are in `docs/TRANSFER-INVENTORY.md`.

## Release candidate notes (2026-11-28)

- Release candidate code: the newest commit on `claude/lucid-davinci-l2fixa` (docs-only commits may follow). Do not merge to `main` or deploy without the owner's explicit decision. `main` is untouched.
- Protected package to import at launch (dry run, then a preview with SYNTHETIC content only, then production): the newest private package folder, number 6 (117 unique: 17 free + 100 premium; 25 collections; about 50 showcase previews). It carries the metadata fixes, the collection additions, the car-safety and seawater lines and the keepsake theme corrections. Its zip sha256 is held with the owner's private records: compare it after any Drive download.
- Production catalogue: at launch run the real import (`premium-import.mjs --dir <package>/adventures --env production`, dry run first, then `--write --yes-production`) so about 50 showcase previews plus 17 free teasers (total 117, 25 collections) are stored. Until then production `/api/previews` is empty and the site says "No previews are published yet."
- Netlify previews (free per Netlify's credit page) show a built-in synthetic "Sample:" catalogue and need no environment variables; a branch deploy starts when a commit is pushed while builds are on. Re-run the shared-device check (A then B on one browser) and the paid-home no-flash check on a preview of the final commit; then stop builds again.
- Still external: Lovable terms URL and date for the image rights record (owner confirmation is not independent verification); support mailbox reply; real iPhone and Android checks (including the keepsake editor and photo effects); consent network check on the production host; Google setup (`docs/GOOGLE-SETUP.md`); Gumroad dedicated-account setup, checkout URL and a live transaction test (until then the Buy button is an honest disabled "Checkout opens soon"); production authorization.

- Preview build note: a push made while builds are stopped never builds. Activate builds first, then the lead pushes a commit; the preview then builds the newest code. Netlify previews show the synthetic "Sample:" catalogue.

## Release candidate e40fe4d (final commercial pass) — notes for Cowork

- Branch `claude/lucid-davinci-l2fixa`, commit **e40fe4d**. Not merged to main, not deployed. Local commits beyond origin until the owner authorizes a push.
- **Before any build-triggering push:** confirm with the owner and in Netlify (a) whether branch deploys / deploy previews are currently active and (b) remaining credits. Do not use "Trigger deploy" (it builds main). Do not buy credits.
- Private package for owner-only tests: package number 6 (100 premium adventures; the folder named `premium-<date>-6/adventures` in the owner's private package), passed as `PREMIUM_DIR=<that folder>`. Do not use any other working folder (an older partial working folder holds only 14 adventures and fails four owner checks). Never commit the real local path.
- Verified on this commit: tsc 0 errors, eslint 0 errors, prettier clean, vitest 2776 passed with the package (2767 + 9 skipped without), Netlify-preset build exit 0 with no source maps, leak check passed (1665 real fragments, `dist` and `.netlify`), sanitize-check 0 findings. Shared-device matrix 26/26 and authorization probes were run on the previous commit f7f0610 (only CSS/copy changed since).
- New docs: `docs/AUTH-DECISION.md` (Netlify Identity vs purchase-code vs own email-code linking; owner decision pending), `docs/CUSTOMER-DATA.md`.
- After a preview exists: run the matrix and API probes on the real preview (function routing, headers, CSP and Blobs are untested locally), verify the Gumroad license-key lookup page by hand, and do real iPhone/Android checks.
- Known open items: premium text exists in pre-f4d37a2 git history on origin (owner accepted; repo stays public until the owner makes it private); stateless-cookie sign-out semantics; remaining P3s listed in the evidence FINDINGS.

### Preview build record (release candidate)

- Netlify state reported by Cowork before this build: Auto Publishing locked, published deploy `main@6d80efb`, branch deploys limited to `claude/lucid-davinci-l2fixa`, credits 502 (plan 2.2 plus the 500 pack), auto recharge disabled. No pushes to `main`.
- The preview should be built from the head of this branch. Code is unchanged since e40fe4d (docs-only commits after it). After the build: confirm the deploy commit, run the checks, record credits after, and stop builds again.

## Release candidate f34157f (preview verification)

- Branch `claude/lucid-davinci-l2fixa`; code identical to f34157f (this note is the only later change).
- Private package `premium-2026-11-29-2` (100 premium adventures, 117 library, 25 collections, 258 variations). Since the owner decision of 2026-11-30 the same content is IN the repository (`private-content/premium/`, server-only, bundled into the API function; see `docs/PREMIUM-IN-REPO.md`), so a deploy carries it and no import is needed; a Blobs import (dry-run first, production needs owner approval) still overrides it. The package folder remains the source for updates.
- Preview verification list: public routes, crawler HTML, headers, free flow, test-code paid flow, sign-out and replay, shared-device matrix, collections (road-trip, beach, apartment, no-spend, little-splurges).
- Do not merge to main or deploy production without the owner's explicit instruction.

## Preview of 7c6fe6d (premium bundled in the repo)

- The premium catalogue ships with the deploy (`private-content/premium/`, see docs/PREMIUM-IN-REPO.md); no import, token or Blobs seeding is needed.
- Check: entitled test session returns 100 adventures and 25 collections; no session returns 401; public pages, previews API (67 records) and client bundles contain no paid text.
- Preview deploys use the public test provider (`TEST-VALID-ABC12345`). It must never be enabled in production.
