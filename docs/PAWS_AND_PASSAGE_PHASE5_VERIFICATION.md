# Phase 5 Verification Summary

Companion to `PAWS_AND_PASSAGE_TECHNICAL_ARCHITECTURE.md` (section numbers refer to it). Date 2026-12-02. Evidence types: **REPO** repository inspection; **DOC** existing documentation; **OFFICIAL** provider documentation (URL + access date 2026-12-02); **TEST** executed local command; **PROPOSED** proposed architecture; **ASSUMPTION** unverified assumption.

## 1. What was run against what
Repository `/home/user/paw-passage-aff`, remote `meggzzcode/paw-passage`, branch `experience-final` HEAD `b95a015` = production `main` `565227a` plus 3 unpushed local commits (`e7a0c54`, `dcecbe5`, `b95a015`); working tree clean before and after (only ignored build artifacts `dist/`, `.netlify/` were rewritten by the build). The **architecture baseline is 565227a**; the branch adds session sliding renewal and UI, which do not alter the API surface or Save. Library: `FINAL_ADVENTURE_LIBRARY.md` inspected by script, never read whole.

| Command | Result |
|---|---|
| `git remote -v; git branch --show-current; git log; git status --short` | as above |
| `npx tsc --noEmit -p .` | exit 0 |
| `npx eslint .` | exit 0; 0 errors, 65 warnings (pre-existing react-refresh style) |
| `env -u PREMIUM_DIR npx vitest run` | 174 files, 3,044 tests passed, 108 s; console noise only (jsdom navigation not implemented; Vite dynamic-import warning) |
| `NITRO_PRESET=netlify npm run build` | exit 0 (no secrets, no network needed) |
| `node scripts/check-leaks.mjs dist` | passed: 156 files, 1,668 real premium fragments absent from `dist` |
| `find dist -name '*.map'`; `grep sourcemap vite.config.ts` | none found: no source maps shipped |
| `grep "Paw-trait Studio" dist` | found in `dist/assets/content-*.js`: legacy-free text is public by design |
| `python3 -I tools/lib_stats.py` (scratch) | library counts and field structure (architecture section 6.1) |
Skipped (reasons): `launch-gate.mjs`, `verify-site.mjs`, `check-live-seo.mjs`, `verify-gumroad.mjs`, `preview-smoke.mjs` (contact live services or need secrets); no test touched Gumroad, Blobs, email or any deploy. Existing failures: none. Do not read the clean baseline as proof of real-service behaviour. (Repo `AGENTS.md` forbids writing test counts in repo docs; this file is a Phase 5 evidence record, not `QA-REPORT.md`: move the counts there if the lead prefers.)

## 2. Material claims and evidence
| Claim | Evidence | Where |
|---|---|---|
| Netlify Function wrapper and API handler paths/lines | REPO | arch 1, 2 |
| Customer id random; purchase hash is HMAC; no email stored; license code stored sealed | REPO (`crypto.ts` L20-57, `store.ts` L35-123, `api.ts` L342) | arch 1, F1 |
| Session cookie fields, 30-day, 180-day ceiling, revocation markers, CSRF | REPO (`session.ts`, `api.ts`) | arch 17 |
| In-memory rate limiter is per instance | REPO (`limits.ts` L1-2) | F4 |
| Entire premium library returned to any active session (570 KB / 143 KB gz for 100 cards) | REPO + TEST (python measurement of `private-content/premium/adventures`) | F5, 28 |
| Unknown life stage excludes nothing (near-full eligibility) | REPO (`engine.ts` L59-66) ; not executed as an engine run | F9 |
| Quiz "none" writes comfortable/no/yes (F10) | REPO (`quiz.ts` L335-342) | F10 |
| `memories` keyed by adventure id, no event id | REPO (`progress.ts` L46-61, L204-212) | F7, 18 |
| `achievements()` counts only ids in the current library; Adventure Legend needs 75 | REPO (`progress.ts` L740-787) | F8, 21 |
| beach-explorer appears only on adv-3w1m4a and adv-m6s4a1, both H10-flagged | REPO (`grep`) + DOC (library section 9) | 21 |
| 17 legacy-free texts are in the public bundle | TEST (grep in `dist`) | 7, 16 |
| Library counts 54/52/1/1 and 190/184/2/4; ids unique; vocab defects (collection slug, themes null x7, `being_confined`, empty exclusions on one held edition) | TEST (script) | 6.1 |
| 336 free-text `clarify` strings (320 distinct); 128 distinct material strings | TEST (script) | 6.1, 10 |
| Keepsake: in-memory render, download only, 20 MB / 2,400 px | REPO | 22 |
| SW never caches `/api/*`; PWA off | REPO (`sw.js`, `pwa.ts` L19) | F14 |
| Old claims locations | REPO (grep, counts per file) | 26 |
| Gumroad pages `gumroad.com/ping`, `/api`, `/help/article/149-the-ping-endpoint` return only a title (JS-rendered) | OFFICIAL attempt, no content | 14.1 |
| Resource subscriptions: 8 resource names, `PUT /resource_subscriptions`, POST to `post_url`, **no signing or retry documented**, payload for sale/refund/dispute not reproduced | OFFICIAL (Gumroad's own open-source docs component) https://raw.githubusercontent.com/antiwork/gumroad/main/app/javascript/components/ApiDocumentation/Endpoints/ResourceSubscriptions.tsx | 14 |
| Sales API: `GET /sales` with `email`, `product_id`, `license_key` filters, scope `view_sales`, sale fields (email, refunded, chargedback, disputed, access_revoked, license_key, affiliate, offer_code, price), 100/page, no `test` field shown | OFFICIAL (same repo) .../Endpoints/Sales.tsx | 14 |
| Offer codes API (`percent`/`amount_off`, `max_purchase_count`, `universal`) | OFFICIAL (same repo) .../Endpoints/OfferCodes.tsx | 14, 25 |
| Affiliate link + `?offer_code=`; 30-day last-click cookie | OFFICIAL help article 333/249 (snippet only; page text not retrievable); 30 days from a Mintlify-hosted copy (secondary) | 25 |
| Netlify credit plans and meters | OFFICIAL https://www.netlify.com/pricing/ ; DOC `docs/OPERATING-COSTS.md` (Netlify docs read 2026-11-26) | 28 |
| Blobs: strong consistency option, `onlyIfNew`/`onlyIfMatch`, 600-byte keys, no store size limit stated, no pricing stated | OFFICIAL https://docs.netlify.com/build/data-and-storage/netlify-blobs/ | 18, 28 |
| Resend pricing/limits/API/domain rule | OFFICIAL https://resend.com/pricing ; https://resend.com/docs/api-reference/emails/send-email ; https://resend.com/docs/dashboard/domains/introduction | 15.1 |
| Postmark, SES pricing | OFFICIAL https://postmarkapp.com/pricing ; https://aws.amazon.com/ses/pricing/ | 15.1 |
| Brevo pricing | page returned no numbers: **UNVERIFIED** | 15.1 |
| Gumroad fee 10% + $0.50 | DOC (`GUMROAD-SETUP.md`, help 66), not re-verified | 28 |
| Whether $0 orders issue licenses / appear paid in Sales; commission base after discount; commission on $0 orders; Gumroad account transferability | **UNVERIFIED** (no official text retrievable) | 14, 25, 29 |
| All of the target behaviour (sections 4 to 25 "NEW") | PROPOSED | |

## 3. Decisions made outside the prompt (flag for review)
1. No webhook/Ping endpoint is built (no signing documented); refunds rely on the existing daily license recheck; reporting via Gumroad export.
2. Two-tier first access: Tier A (key once, then link-by-email) default; Tier B (Sales API lookup by email with an owner-created `view_sales` token) behind a flag. Prompt 07's "Use the email from your purchase" is only true after Tier B is verified.
3. 14-day bound on serving premium text when the provider is unreachable (existing code has none).
4. Resend chosen; send-only HTTPS API with no SDK; global 80 emails/day cap to respect the 100/day free tier.
5. Token in URL fragment plus POST redemption instead of GET consumption; redemption page is `/restore-access` (no new route).
6. Interpretation of `dog_mobility` values (`reduced_ok` does not satisfy "needs very limited movement").
7. "None that I'm aware of" attests only the six listed concern facts, never social comfort; Prompt 07's positive-only comfort options cannot express "not comfortable"; known-negative comes from the Sensitivity item, the editor, and clarification answers.
8. `heat_vulnerable` is situational (bad only on a known fact or today's weather); every other unknown safety fact is Conditional.
9. Missing owner mobility does not block (owner sees the requirement); unknown life stage makes every edition Conditional.
10. Tiered lexicographic ranking for new cores instead of weights; the additive score stays only for the legacy lane.
11. Adventure Legend redefined as "every threshold of the current ladder + one collection complete" (reading of the stamp's own rule text); beach-explorer becomes legacy-held; legacy completions count as their own identities toward unique counts.
12. Save v3 with a memory journal (stable ids) and an N-1 "tolerant reader" release before v3 (required for rollback).
13. Legacy-free: courtesy endpoint limited to the 17 ids, non-binding client claim, with a stated fallback of dropping it.
14. Sitter sharing = copy only; "Download a locally available keepsake" removed (no local store exists).
15. 12 equivalence verdicts proposed 7 equivalent / 3 insufficient / 2 not equivalent, default `approved:false`. Depth: legacy read fully, successors at synopsis/step-heading/ending/edition-list level.
16. A22 hidden from the new-customer catalogue and out of the 50-milestone denominator while no ball-pit edition is available.
17. Public-projection excerpt overlap guard and an identity ledger (build-time) are additions.
18. Clarification vocabulary reduced to 17 keys derived at ingestion; free-text `clarify` strings are copy, not logic.

## 4. Unresolved blockers
| Class | Items (architecture section 34) |
|---|---|
| **Blocks implementation** | U1 owner authorization to commit real library files to the public repo (fixtures unblock everything else); U2 reviewed equipment and clarification maps (fail-closed default exists) |
| **Blocks release** | U3 (Tier B only), U4 Resend + sending subdomain, U5 owner confirmations (list in arch 34), U6 Phase 4 copy dependencies, U7 affiliate/commission facts, U11 real-browser Back/bfcache check |
| **Deferrable** | U8 Netlify plan/Blobs cost, U9 A22 outcome, U10 transferability terms, U12 public-repo exposure (accepted, D3) |

## 5. Not verified (do not claim)
Real Gumroad behaviour for $0 orders, Ping payload fields, affiliate/commission arithmetic, Gumroad fees on $0 orders, email deliverability, Blobs cost, real Netlify plan, real-browser bfcache behaviour, engine eligibility counts (no engine run was made; the editorial simulations are not engine results), full equivalence of the 12 pairs (comparison depth above).
