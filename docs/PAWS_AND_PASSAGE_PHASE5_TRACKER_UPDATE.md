# Proposed Phase 5 tracker update and exact corrections (not applied)

Neither `PAWS_AND_PASSAGE_PRODUCT_BLUEPRINT.md` nor `PAWS_AND_PASSAGE_RELEASE_TRACKER.md` was edited (Phase 4 is running in parallel). Apply after both reviews.

## A. Tracker phase row (replace row 5)
`| 5 | Technical Architecture | **Completed 2026-12-02** (specification only; nothing implemented, deployed, committed or purchased) | `PAWS_AND_PASSAGE_TECHNICAL_ARCHITECTURE.md` (34 sections + route and API appendices), `PAWS_AND_PASSAGE_PHASE5_VERIFICATION.md`. Baseline: production 565227a (branch experience-final b95a015 inspected); tsc, eslint (0 errors), vitest (174 files / 3,044 tests), Netlify-preset build and leak scan all clean locally. One architecture per subsystem. Blocks implementation: owner authorization to commit real library files (fixtures unblock Phase 6) and reviewed equipment/clarification maps. Blocks release: Resend account and sending subdomain, owner confirmations (arch section 34 U5), Phase 4 copy dependencies, Gumroad real-recipient and affiliate verification, real-browser Back test. Stopped for independent consultant review |`

## B. Change-log entry
`- 2026-12-02: Phase 5 technical architecture delivered. Decisions: no webhook (no signing documented); Gumroad license verification stays the entitlement authority; passwordless via existing Netlify Function + Blobs + Resend, token in URL fragment with POST redemption; Tier A (key once, then email) default, Tier B (Gumroad Sales API by email) flagged and unverified; Save v3 with memory journal and reward snapshot; edition-level eligibility with tri-state safety facts; server-side stateless preview; copy-only sitter sharing; account-scoped local storage purged on sign-out. Not verified: $0-order behaviour, Ping payload, affiliate commission base, real email delivery, real Blobs cost. No code, commit, deploy, purchase or provider signup.`

## C. Exact blueprint corrections
| Location | Current text | Correction |
|---|---|---|
| Section 3.1 Storage row / 3.2 "Sync" | "customer ids from purchase hash" implied | "Customer id is random (`cus_<hex>`); the purchase **lookup key** is an HMAC of the provider purchase reference; the license code is stored sealed for re-verification; no email is stored today" |
| Section 3.2 "Free first adventure", "Free keepsake" rows | describes complete free flow | mark **SUPERSEDED (preview-only)**; keep as "current production behaviour until release" |
| Journey B, section 12 free rows, D1 | complete free adventure/keepsake | already marked superseded: add "see architecture 16.3-16.4 for legacy device-local state" |
| Journey L "Account switching" row | "Phase 5 must make sign-out clear or partition" | "Specified in architecture section 19 (scoped storage, default purge, epoch guard, multi-tab)" |
| Section 13 milestones line "1,5,10,20,30,50,75" | superseded text exists | delete the 75 reference; add: "`achievements()` counts only current-library ids and Adventure Legend needs all of the old ladder including 75; reconciled in architecture 21" |
| Section 13 "Memory Maker needs notes on three different completed adventures (CODE)" | | keep; add "Save v2 stores one memory per adventure id; v3 journal gives each memory/repeat a stable id" |
| Section 14 supervision modes | `independent-supervised`, `home-alone` | "schema v3 contains only `together` and `together_with_active_supervision`" |
| Section 11 variation text "existing 258 variations are free-form text" | | "replaced by 184 available editions with structured metadata (library META-ED)" |
| Section 18 D2 | "investigate passwordless" | "Resolved in Phase 5: see architecture 14-15; Tier B requires an owner-created Gumroad Sales API token (not yet authorized)" |
| Section 18 owner authorizations 3 | "choosing and paying for an email provider" | "Recommended: Resend free tier ($0 at modelled volume); account, DNS and secrets still need authorization" |

## D. Exact tracker corrections
| Location | Correction |
|---|---|
| Phase table row 4/5 notes "Not started" | per section A |
| Blockers: "No email infrastructure exists" | keep; add "provider recommended (Resend), pricing verified 2026-12-02" |
| Blockers: "Sign-out and account switching leave data readable" | "specified (architecture 19); implemented in Phase 6; verified Phase 7 including real-browser Back" |
| Blockers: "Milestone cap" | replace with "margin 2 over 50 with A22 hidden (52 cores); generator warns below margin 2" |
| Phase 3 closing decision 4 (recently adopted) | add "specified as individualized fact-based rule in architecture 11.4" |
| Closing decision 5 (unknown values) | add "unknown life stage currently excludes nothing in `engine.ts` L59-66; fixed by Conditional classification (architecture 11.5)" |
| Closing decision 6 (equivalents) | add "12 verdicts proposed: 7 equivalent, 3 insufficient evidence, 2 not equivalent; none approved; comparison depth stated in architecture 20" |
| Closing decision 7 (stamps) | add "beach-explorer: legacy-held only (both source cards H10); memory-maker and adventure-legend are automatic; adventure-legend redefined to the current ladder (owner confirmation)" |
| Authorizations list | add: "7. Commit of the real library into the public repo (architecture 6.2). 8. Owner-created Gumroad Sales API read token for Tier B. 9. Resend account, sending subdomain DNS and secrets" |
| Phase 6 row | add "Workstreams WS1-WS7 in architecture section 30; the N-1 tolerant-reader patch ships first" |
| Phase 7 row | add "real-service tests R in architecture section 31; Back/bfcache check; recipient $0 order; affiliate and commission check" |
| Phase 8 note | add "verified purchases come from the Gumroad export plus the aggregate ops report, never from client events; Cowork receives no customer records" |

## E. Dependencies handed to Phase 4 (for the coordinating review)
`/welcome` headline and button wording depend on Tier A vs Tier B (arch 14.2); Memories "Download a locally available keepsake" has no implementation basis (arch 22.4); the quiz comfort options cannot express "not comfortable" (arch 10, gap note); "Find another" disappears when no other eligible candidate exists (arch 13); hidden A22 and A20 substitution affect the preview examples (arch 8).
