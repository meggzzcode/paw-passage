# Paws & Passage: Technical Architecture (Phase 5, prescriptive)

Status: **specification only. Nothing here is implemented, deployed or committed.** Written 2026-12-02 for the independent consultant review, then Phase 6.
Evidence labels used in every table: **CODE** (read in the repository), **DOC** (existing repo or project document), **OFFICIAL** (provider page fetched 2026-12-02), **TEST** (local command executed this phase), **NEW** (proposed), **UNVERIFIED** (could not be proven; a bounded fallback is given). Companion files: `PAWS_AND_PASSAGE_PHASE5_VERIFICATION.md` (evidence, commands, blockers) and `PAWS_AND_PASSAGE_PHASE5_TRACKER_UPDATE.md` (proposed tracker and blueprint corrections; the shared files were not edited).
Source precedence applied as in Prompt 08 section 3. Customer-facing contract: Prompt 07 (Phase 4 may still change copy; every dependency on it is flagged `[P4]`).

---

## 1. Actual repository baseline

| Item | Finding | Evidence |
|---|---|---|
| Remote | `origin https://github.com/meggzzcode/paw-passage` (public by owner decision D3) | CODE `git remote -v` |
| Branch inspected | `experience-final` = production `main` **565227a** (2026-11-30) plus 3 unpushed local commits: `e7a0c54` session sliding renewal (180-day ceiling), `dcecbe5` experience pass (UI), `b95a015` docs. Working tree clean (`git status` empty) | CODE |
| Architecture baseline | Production 565227a. Differences on the branch that matter here: `src/server/passport/session.ts` renewal (`renewSession`, `SESSION_MAX_DAYS`), UI components. Neither changes the API surface or the Save | CODE `git log 565227a..HEAD` |
| Stack | TanStack Start 1.168.60 + React 19.2 + Vite 8.1.7 + Tailwind 4.2 + Nitro 3.0.260603-beta (`NITRO_PRESET=netlify` set in `netlify.toml`), zod 4.6.7, `@netlify/blobs ^11.1.11`, vitest ^4.1.10, Node >=22 | CODE `package.json`, `netlify.toml` |
| Entry points | Netlify Function v2 `netlify/functions/api.ts` (29 lines; thin wrapper, `config.path` lists 19 API paths) calling `handleNetlify` (`src/server/passport/netlify.ts` L17-41) which builds `createApi(deps).handle` (`api.ts` L136-533). SSR pages via Nitro. `netlify/functions/push-deliver.ts` (push paused) | CODE |
| Env var NAMES | `SESSION_SECRET`, `PP_DATA_KEY`, `GUMROAD_PRODUCT_ID`, `PP_ALLOW_TEST_PROVIDER`, `NOTIFICATIONS_ENABLED`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CONTEXT` (read from `process.env`); `PREMIUM_DIR` (scripts/tests only). Values not read | CODE `config.ts` L2-12 |
| Storage | Netlify Blobs stores `customers-<env>` and `premium-<env>` (`config.ts` L21-22), strong consistency, etag compare-and-set (`kv.ts` L6-15, `store.ts` L63-76). Only `production` deploy context uses production stores; every other context is `preview` (`config.ts` L18-19) | CODE |
| Content | 17 free adventures (`content/adventures/*.yml`), 100 premium JSON in `private-content/premium/adventures` bundled into the function (`bundled-library.ts` L1-25), 25 collections, 12 stamps, 8 achievements, 50 preview teasers. Build-time zod (`src/passport/schema.ts` `adventureSchema`, schema v2) | CODE |
| Tests | 178 files under `src/test` (174 vitest files collected) | CODE/TEST |
| Docs present | `docs/*.md` (ARCHITECTURE, AUTH-DECISION, CUSTOMER-DATA, GUMROAD-SETUP, OPERATING-COSTS, PREMIUM-IN-REPO, SECURITY-REVIEW, etc.). `AGENTS.md` rules bind Phase 6: public repo; premium text only under `private-content/premium`; breed never eligibility; photos never leave the device | CODE |

Key-fact reconciliation against the directive's description:

| Directive statement | Verified result |
|---|---|
| "customer ids from HMAC of purchase id" | **Partly wrong.** The customer id is random (`cus_<32 hex>`, `crypto.ts` L20, `store.ts` L103). The **purchase lookup key** is the HMAC (`purchase/<hmac(dataKey,"gumroad:"+purchaseRef)>`, `crypto.ts` L28-29, `store.ts` L36, L89). Same purchase resolves to the same customer; no email is stored anywhere |
| "pp_session v2 {cus,exp,sid,iat?}" | Correct (`session.ts` L13, L24-33). Cookie `HttpOnly; Secure; SameSite=Lax; Path=/`, 30 days (`SESSION_DAYS`), renew when <15 days left, hard ceiling 180 days from `iat` (`session.ts` L16-18, L102-113, L137-140) |
| "revocation markers revoked/<hmac(sid)>" | Correct (`session.ts` L69-84): sign-out writes `revoked/<hmac(sid)>`; each authenticated request does one strong read (`api.ts` L223) and fails closed on read error |
| Sliding renewal on branch | Correct and branch-only (`api.ts` L393-430) |
| "free first adventure complete" | Correct: `selectStarter` over `access==="free"` (`starter.ts` L36-59), steps revealed on accept (`chooseStarter`/`revealStarter`, `progress.ts` L544-563). The 17 free adventures' **full text is in the public client bundle** (`dist/assets/content-*.js`, grep of a free title; TEST) |
| Server stores no license key in clear | Correct, but note: the **license code is stored sealed** (AES-256-GCM, `crypto.ts` L32-57) in the customer record as `entitlement.codeSealed` so the server can re-verify daily (`api.ts` L364-391). This is why a daily recheck needs no customer action |

## 2. Verified current implementation (material findings)

| # | Area | File : symbol : lines | What it does now | Required change (section) |
|---|---|---|---|---|
| F1 | Access | `api.ts` `access()` L302-361 | License key (`CODE_RE` 8-100 chars) verified by `provider.verify`; customer created/looked up by purchase hash; session cookie issued; local Save merged | Keep; add email linking and email sign-in (15, 16) |
| F2 | Provider | `provider.ts` `createGumroadProvider` L44-102 | `POST /v2/licenses/verify` with `product_id`, `increment_uses_count=false`; every refusal is 404; 429/5xx/network = `unavailable`; refunded/chargebacked/disputed/disabled mapped | Keep as the entitlement authority; add `lookupSalesByEmail` behind a flag (14) |
| F3 | Entitlement recheck | `api.ts` `freshEntitlement` L364-391; `config.ts` L26-29 | 24h recheck on `/api/session`, `/api/premium/adventures`, push routes; "invalid" revokes only after 3 consecutive answers over 3 days; unavailable never changes anything | Keep; add bounded stale policy (14.5) |
| F4 | Rate limit | `limits.ts` L3-21; `netlify.ts` L12-13 | In-memory per function instance, per IP (access 12/min, general 120/min). Not a global guarantee | Insufficient for email sending: add durable Blobs counters (15.4) |
| F5 | Premium delivery | `api.ts` `premium()` L453-458; `store.ts` `readPremium` L197-205 | Any **active** session receives the **entire** library (570 KB raw, 143 KB gzipped for 100 cards, measured) in one response; Blobs store overrides bundle | Add release-status filtering and a projection version (6, 7) |
| F6 | Public previews | `previews.ts` L1-80 (allowlist projection `PREVIEW_KEYS`, `FORBIDDEN_KEYS`); `previews-index.json` keys `items`(67) `total`(117) `collections`(25) `pool`(117); `match.ts`; `api.ts` L481-514 | Public teaser projection is built field-by-field; `POST /api/previews/match` runs the real hard-eligibility over an eligibility-facts-only `pool` server-side, returns aggregates and ids | Reuse as the anonymous discovery mechanism (13) |
| F7 | Save v2 | `progress.ts` L46-61, L204-245 | `profile`, `owner`, timed sets `done/favorites/saved`, **`memories: Record<adventureId,{text,at}>` (one memory per adventure, last-writer-wins, no event id, no tombstone)**, `repeats` counts, `feedback`, `collections`, `starter`. Order-independent merge. `ADV_RE=/^adv-[a-z0-9]{6}$/` (L78) rejects `lib-` ids | Save v3 (18) |
| F8 | Rewards | `progress.ts` `achievements` L760-787, `ALL_MILESTONES` L740, `thresholds` L747 | Stamps derived from completed ids **that exist in the current library** (`known`, L762): any id leaving the library silently drops credit and stamps. Milestones `[1,5,10,20,30,50,75]`. Memory Maker = notes on 3 distinct completed adventures (automatic). Adventure Legend = **every** `ALL_MILESTONES` (incl. 75) and at least one collection complete (L777-783): unreachable below 75 cards | Reward preservation (21) |
| F9 | Eligibility | `engine.ts` `eligibility` L50-138, `activityConfirm` L145-171 | Known conflicts exclude, missing food/swim/car/yard facts hold with one question. **Unknown life stage excludes nothing** (L59-66: `stages` empty gives `unsuited` empty); limitedMobility only when true; comfort fields only asked at reveal | Edition-level eligibility, unknown handling (11). This is the likely cause of the "near-full eligibility for skipped quiz" the editorial closure flagged |
| F10 | Quiz | `quiz.ts` `applyAnswers` L282-358 | "Nothing in particular" (`k.includes("none")`) writes `noiseSensitive:"no"`, `crowds:"comfortable"`, `dogs:"comfortable"`, `foodActivities:"yes"` (L335-342). Conflicts with closing decision 5 (an answer about listed concerns is not evidence of social comfort) | Mapping table (10) |
| F11 | Ranking | `engine.ts` `score` L320-419, `rank` L433-468 | Additive score from base 10 with named weights (+3 favorite type, +2.5 enjoy, +2 favorite, +1.5 energy, penalties -6 not-for-us, -3 skipped, -2 done) plus seeded jitter 0.05, tie-break id | Tiered ranking over (core, edition) (12) |
| F12 | Device privacy | `device-owner.ts` L16-110, `local-store.ts` L52-60 | `pp.owner.v1` tag only **pauses** merge/upload for a different customer; `pp.save.v1` (profile, memories, favorites, collections) stays readable unless "Sign out and clear this device" is chosen | Clear/partition by default (19) |
| F13 | Premium in browser | `premium-client.ts` L1-12, L176 | Premium library held in memory only (never storage, SW cache or analytics); flag `pp.acct.v1` only | Keep |
| F14 | SW/PWA | `public/sw.js` L1-50; `lib/pwa.ts` L19 `PWA_ENABLED=false` | Precaches public static assets and `offline.html` only; never `/api/*`; PWA install prompts off | Keep; add a test (27) |
| F15 | Analytics | `passport/events.ts` L1-130; `lib/analytics.ts`; `lib/campaign.ts` L1-96 | Allow-listed `pp_*` events via GA4 `gtag`; campaign utm in sessionStorage only after consent; `purchase_confirmed` fires from the **client** on activation (`AccessForms.tsx` L168), `checkout_handoff` only means an outbound click | Event map and verified-purchase source (24) |
| F16 | Keepsake | `photo.ts` L6-7 (20 MB, 2,400 px), `download.ts` L5-13, `Keepsake.tsx`, `KeepsakeGate.tsx`, `themes.ts` L737-745 | Photo decoded in memory, canvas render, PNG downloaded through an object URL revoked at once; **no generated image is retained**; editor lazy-loaded only for `entitled` | Memories placeholder behaviour (22) |
| F17 | SEO | `routes/sitemap[.]xml.ts`, `lib/sitemap-entries.ts` L32-58, `netlify.toml` redirects | Sitemap from static paths, collections, sample printables, guides, Journal; 410 rules for retired URLs; canonical host redirect | Keep slugs (26) |
| F18 | Old claims | `config/brand.ts` L7-8 `LIBRARY_CLAIM_MIN=100`; `routes/unlock.tsx` L44,143; `components/site/faq-content.ts` L25,64,252; `collections.length` (25) | "Over 100 adventures", "25 themed collections" are generated from constants guarded by `brand-copy.test.ts` | Claim checklist (26) |

## 3. Existing test results (baseline; executed 2026-12-02, branch `experience-final` b95a015)

| Command | Result |
|---|---|
| `npx tsc --noEmit -p .` | exit 0, no errors |
| `npx eslint .` | exit 0, **0 errors, 65 warnings** (all `react-refresh/only-export-components` style; pre-existing) |
| `env -u PREMIUM_DIR npx vitest run` | **174 files passed, 3,044 tests passed**, 108 s. One jsdom "navigation not implemented" console message and one Vite dynamic-import warning in `welcome-routes.test.tsx`: noise, not failures |
| `NITRO_PRESET=netlify npm run build` | exit 0 (rewrote the git-ignored `dist/` and `.netlify/`; no network beyond local) |
| `node scripts/check-leaks.mjs dist` | passed: 156 files scanned, 22 fixture markers, 1,668 real premium fragments, **none** in the built output |
| Not run | `scripts/launch-gate.mjs`, `scripts/verify-site.mjs`, `scripts/check-live-seo.mjs`, `scripts/verify-gumroad.mjs`, `preview-smoke.mjs` (contact live services or need secrets); `node scripts/test-netlify-ignore.mjs` (not needed; `netlify.toml` untouched) |

Existing failures: none found. The baseline is clean for these checks; it says nothing about real Gumroad, email or deploy behaviour (those remain mocked or unproven).

---

## 4. Approved target architecture (one recommendation per subsystem)

```
Browser (React)                         Netlify Function api.ts (single handler)               Stores
-------------------------------------   ------------------------------------------------------   -------------------------
public: Home, /previews, /collections   GET  /api/discovery/catalog   (public cards, 5 min CDN)   premium-<env>: library v3
 quiz -> POST /api/discovery/match ---> POST /api/discovery/match     (stateless, no records)     customers-<env>:
 draft in localStorage pp.draft.v1      POST /api/access/email/request (generic 202)                 customer/<cus>, purchase/<hash>,
paid:  Explore, My Passport, Memories   POST /api/access/email/redeem  (consumes token, cookie)       email/<hmac>, ml/<sha256>,
 Save v3 <-> GET/PUT /api/progress      POST /api/access/activate|restore (license key, kept)        rl/<scope>/<key>, revoked/<hmac>
 library  <-- GET /api/library          GET  /api/library              (entitled, release-filtered)
Gumroad  <-- verify (server only)       provider.verify(licence) ; provider.lookupByEmail (flagged)  Resend (HTTPS API, send-only)
```

Recommended choices (each explained in its section):

| Subsystem | Decision |
|---|---|
| Content | One canonical editorial source (the final library Markdown) compiled by a deterministic generator into versioned, validated JSON: a **public projection** and a **premium projection** (6, 7) |
| Entitlement authority | Gumroad **license verification** (existing) plus, behind a flag, **Sales API lookup by email** with an owner-issued read token. **No webhook/Ping dependency** (14) |
| Passwordless | Existing Netlify Function + Blobs; **Resend** (free tier, send-only HTTPS API) for the link email; fragment-carried token, POST redemption (15) |
| Sessions | Keep `pp_session` v2 cookie unchanged; add `amr` claim and `Cache-Control: no-store`/`Clear-Site-Data` on sign-out (17) |
| Profile/recommender | Extend `DogProfile`/`OwnerPrefs` and `engine.ts`; unit of evaluation becomes the **edition**; tiered deterministic ranking (9-12) |
| Preview | Server-side stateless evaluation over a facts-only projection, reusing `/api/previews/match` (13) |
| Save | Save **v3** additive (new memory journal with event ids, `earned` snapshot, `legacy`, `draftConsumed`), `merge` stays commutative (18, 21) |
| Privacy | Account-partitioned local storage; default sign-out purges (19) |
| Sitter | Copy-instructions only; no links (23) |
| Analytics | Existing GA4 `pp_*` events, consent-gated; verified purchases come from Gumroad's sales export, never client events (24) |

Out of scope everywhere: subscriptions, other payment processors, SMS, native apps, runtime AI, cloud photos, video, social, caregiver accounts, affiliate platform, marketing dashboard, CRM, PDF export.

## 5. Component and module responsibilities (target)

| Module (path) | Responsibility | Status |
|---|---|---|
| `scripts/library/ingest.mjs` + `src/library/schema-v3.ts` | Parse source, normalize, validate, emit generated JSON and manifest | NEW |
| `private-content/library/` (`source/FINAL_ADVENTURE_LIBRARY.md`, `generated/*.json`, `manifest.json`) | Canonical source and generated premium artifacts (server-only folder) | NEW, owner authorization needed to commit (see 7.4) |
| `src/library/public-projection.ts` | Allow-list builder for public cards and the facts-only eligibility projection | NEW (extends `server/passport/previews.ts`) |
| `src/library/release.ts` | `computeRelease(manifest, flags)`: statuses, counts, collections, preview pool with A22/A20 rule | NEW |
| `src/passport/profile.ts`, `quiz.ts` | Profile v3 fields, quiz definition and mapping (single table in code = table in 10) | CHANGE |
| `src/passport/engine.ts` | Edition eligibility, classification, tiered ranking, reasons | CHANGE |
| `src/passport/discovery.ts` | Anonymous draft, preview selection, find-another, no-match | NEW (replaces `starter.ts` paths) |
| `src/passport/progress.ts` | Save v3, validation, merge, migration, `achievements` over canonical ids | CHANGE |
| `src/passport/legacy.ts` + `src/library/legacy-registry.json` | Legacy id registry, equivalence decisions, reward snapshot builder | NEW |
| `src/server/passport/api.ts` | New routes, library release filter, stale policy | CHANGE |
| `src/server/passport/email-access.ts` | Token issue/redeem, cooldown, durable rate limits, enumeration-safe responses | NEW |
| `src/server/passport/mailer.ts` | `Mailer` interface + Resend adapter + test double | NEW |
| `src/server/passport/provider.ts` | add `lookupByEmail` (flagged) | CHANGE |
| `src/server/passport/session.ts` | `amr`, rotation on switch | CHANGE (small) |
| `src/passport/device-owner.ts`, `local-store.ts`, new `account-scope.ts` | Per-account storage partition, purge, cross-tab broadcast | CHANGE/NEW |
| `src/passport/events.ts` | New event names and property allow-list | CHANGE |
| Routes `restore-access.tsx`, `welcome.tsx`, `unlock.tsx`, `discover.tsx`, `passport.tsx`, `previews.tsx`; NEW `memories.tsx` | UI per Prompt 07 | CHANGE/NEW |

## 6. Content ingestion contract

### 6.1 Source and findings from the actual library file (script-inspected; the file was not read whole)
`FINAL_ADVENTURE_LIBRARY.md` (7,589 lines, 1.06 MB) is parseable: fenced blocks ```` ```json META-CORE ```` (54, one object per block) and ```` ```json META-ED ```` (190, one object per line), every JSON line parsed without error (TEST `tools/lib_stats.py`).

| Check | Result |
|---|---|
| Core ids unique | 54 unique `lib-<slug>` |
| Edition ids unique | 190 unique `<core>-V-<slug>`; every `edition_ids` entry resolves; no orphan edition |
| Core status | `complete` 52, `partially_held` 1 (A22), `held` 1 (A26) |
| Edition status | `complete` 184, `pending_equipment_verification` 2 (A22 indoor, edge-access), `held` 4 (A22 outdoor; A26 x3). Matches the 184/2/4 in the closing decisions |
| Collections | allocation 8/9/11/9/6/6/5. **Defect:** `primary_collection` is `life-in-the-slow-lane` (a slug) for the 6 cores of Life in the Slow Lane while the other six collections use display names. Normalizer must map names and slugs to one canonical collection id |
| Missing data | `lib-big-ball-game-V-ball-movement` has no `hard_exclusions` (held edition; the validator must still reject it for release); 7 cores have `keepsake.theme: null` (A04, A08, A25, A28, A39, A47, A49) |
| Vocabulary mismatches with code | Library `life_stages` uses `young_adult`, `mature` (code `LIFE_STAGES` = puppy, adult, senior: `schema.ts` L24); edition `dog_mobility` adds `full_only` (core only `any`/`reduced_ok`); `owner_mobility` `any|limited_ok|full_only` vs code `seated..long-walk`; collection names vs 25 legacy slugs |
| Not structured | `required_materials` is free text (about 110 distinct strings); `clarify` is free-text questions; `clarification_requirements` free text; edition has no `environment_requirements`/`exposure` (core has) |
| Free-text parts needed from prose | Public: Title, Hook, Synopsis, Public preview excerpt, Duration, Preparation, Expected cost, Setting, Equipment, Supervision, Essential suitability (section A); paid: sections B to I |

### 6.2 Canonical source and generated artifacts (one decision)
- **Canonical:** the library Markdown, stored at `private-content/library/source/FINAL_ADVENTURE_LIBRARY.md`. Nothing else is edited by hand. No second copy of any adventure text.
- **Generated (never hand-edited, committed beside the source because Netlify builds from the repo):** `private-content/library/generated/{cores.json,editions.json,public-projection.json,eligibility-projection.json,legacy-map.json}` and `manifest.json` = `{generator, generatorVersion, sourceSha256, generatedFromSha, counts, releaseFlags}`.
- **Drift detection:** test `library-drift.test.ts` regenerates in memory and byte-compares to the committed files and checks `sourceSha256`; build step `npm run library:check` fails the build on mismatch. A manifest is the only provenance; edits happen in the source, then `npm run library:build`.
- **Public build input** is only `public-projection.json` and `eligibility-projection.json`, copied (not imported from `private-content`) to `src/generated/`; `bundled-library.ts` remains the only importer of premium JSON (existing rule, `AGENTS.md`).
- **Repository conflict (flag for owner authorization):** the repo is public (D3). Committing the source and `generated/*.json` there publishes the entire new paid library (all 190 editions) the moment it is pushed. AGENTS.md currently forbids new premium text in the repo without explicit approval, and Prompt 08 section 10 forbids it in this phase. Controlled resolution: (1) Phase 6 workers develop against **synthetic fixtures** (`src/library/fixtures/*`, already the repo's pattern) and run the real ingestion locally with `LIBRARY_DIR=<local folder>` (same mechanism as `PREMIUM_DIR`, `scripts/premium-dir-lib.mjs`), uncommitted; (2) the owner authorizes the first commit of real library files into `private-content/library/` only when the release branch is being prepared (consistent with D3: exposure already accepted, 100 legacy cards already public); (3) repository privatization in Phase 7 stays a separate authorization and does not retract copies. No visibility change is made or required by this document.

### 6.3 Pipeline (each stage is a pure function; each emits structured errors; a failure marks the record `rejected`, never `available`)

```ts
// src/library/schema-v3.ts
type Availability = "available" | "pending_verification" | "held";           // release status (explicit, never inferred)
type CollectionId = "little-dates-together" | "the-curious-explorer" | "play-learn-bond" | "cozy-days-in"
                  | "life-in-the-slow-lane" | "busy-days-little-breaks" | "days-worth-remembering";
interface CoreRecord { id: `lib-${string}`; ref: `A${string}`; title: string; collection: CollectionId;
  secondary: CollectionId[]; availability: Availability; previewPool: boolean; previewSubstituteFor?: string;
  experienceType: ExperienceType; setting: Setting; durationMin: [number, number]; prepMin: number; costUsd: [number, number];
  transport: Transport; physicalDemand: "minimal"|"low"; engagement: "calm"|"moderate"|"active";
  enjoyedMatches: EnjoyedMatch[]; rewardReliance: RewardReliance; supervision: "together"|"together_with_active_supervision";
  caregiverOk: boolean; stampMap: StampSlug[]; keepsake: { family: KeepsakeFamily; theme: string|null; themeResolved: string };
  legacy: { equivalent: string[]; incorporated: string[] }; editionIds: EditionId[]; public: PublicCard; }
interface EditionRecord { id: `${string}-V-${string}`; core: CoreRecord["id"]; name: string; availability: Availability;
  heldReason?: string; lifeStages: LifeStage[]; dogMobility: "any"|"reduced_ok"|"full_only"; ownerMobility: "any"|"limited_ok"|"full_only";
  setting: Setting; transport: Transport; durationMin: [number,number]; prepMin: number; costUsd: [number,number];
  materials: { text: string; key: EquipmentKey|null; acquire: boolean }[]; rewards: RewardKey[]; foodFreeOk: boolean;
  puppyBeforeVetClearanceOk: boolean; recentlyAdoptedOk: boolean; sitterOk: boolean;
  exclusions: ExclusionToken[]; clarify: ClarifyRef[]; supervision: Core["supervision"];
  instructions?: ResolvedInstructions; /* premium projection only */ }
```

| Stage | Behaviour | Rejects (fail closed) |
|---|---|---|
| 1 Parse | Split on `#### A\d+ — ` headings per collection; extract sections A..J by `##### X.` headings; extract META-CORE/META-ED JSON; no fuzzy matching | missing section, unparsable JSON |
| 2 Normalize | Collection names/slugs to `CollectionId`; life stage and mobility vocab to the schema-v3 enums; durations/costs to tuples; `mature` kept as a stored value | unknown vocab value |
| 3 Metadata validation | zod strict objects; ids regex; `core` of every edition exists; every `edition_ids` entry exists both ways; stamp slug in `content/stamps.yml`; keepsake family in `KEEPSAKE_FAMILIES`; theme either null or in `THEME_REGISTRY[family]`; `hard_exclusions` tokens in the closed set (17 values: crowd_sensitive, noise_sensitive, unfamiliar_person_reactive, unfamiliar_dog_reactive, heat_vulnerable, resource_guarding, mouthing_swallowing_risk, food_restricted_no_ration_use, frustration_prone, mobility_limited_full_only, separation_distress, car_distress, no_secure_space, puppy_before_vet_clearance, unvaccinated_puppy, recently_adopted_not_settled, pain_or_illness_without_vet_advice; plus `being_confined`, seen once: add to the closed set or reject) | duplicate ids, invalid collection/status, invalid stamp/reward reference, empty `hard_exclusions` on an `available` edition |
| 4 Instruction extraction | Section D plus the selected edition text resolved into **one** instruction sequence per edition (`ResolvedInstructions`: numbered steps with heading, body, reward note; F pause conditions; G ending; I capture moment). Edition text is taken from section E; core steps are used **only** where the edition declares `inherits: core.D` | missing/short sequence (<3 steps), contradictory inheritance (edition forbids what core step requires; detected by a `never` list match), duplicate step numbers |
| 5 Inheritance resolution | Edition overrides core fields by explicit key; edition never inherits `availability`; an edition that fails any eligibility fact is **excluded, never replaced by core steps** (library rule) | any edition referencing core steps without declaring it |
| 6 Public preview extraction | `PublicCard` = {id, title, hook, synopsis, excerpt, duration, prep, cost, setting, equipmentDisclosure[], essentialSuitability, collection, preview flags}. Built field-by-field from section A only. Excerpt <= 90 words and must not equal any contiguous 12-word run of section D (drift check) | excerpt overlapping D, template field left in public text |
| 7 Paid extraction | Sections B..I and per-edition resolved steps into `premium/cores.json` + `editions.json` (premium projection) | unresolved `{...}` tokens other than `{dog}` `{owner}` `{reward}`; any held H-component keyword hit (list in `held-components.yml`: stuffed chew, massage, unsupported recipes, DIY dig fill, sound station, water contact, overnight, running prescriptions, puppy exposure) in an `available` edition |
| 8 Status handling | `availability` is read from META status via the explicit map: `complete`->available, `pending_equipment_verification`->pending_verification, `held`->held, core `partially_held`->derived (see 8). **No default**: an absent or unknown status rejects the record | absent/unknown status |
| 9 Identity validation | `lib-` id regex; edition id prefix equals core id; ids are **frozen**: `legacy-map.json` and a committed `identity-ledger.json` (every id ever released) make removing or renaming a released id fail the build | id removed/renamed vs ledger |
| 10 Stamps/keepsake | `stamp_map` slugs validated; keepsake theme null resolves to `THEME_REGISTRY[family][0]` (documented fallback, recorded as `themeResolved`); 7 null themes today | stamp slug unknown, family unknown |
| 11 Build verification | `library-verify.test.ts` and `npm run library:check`: counts, A26 unavailable, A22 rule, public projection forbidden-key scan (`FORBIDDEN_KEYS` extended with `steps`, `edition`, `instructions`, `ending`, `pause`), excerpt-vs-D overlap, premium text scan of `dist/` by `check-leaks.mjs` extended to `lib-` content | any |

Template fields: only `{dog}`, `{owner}`, `{reward}` allowed; fallbacks "your dog", "you", "their usual reward" (library section 2) resolved **client-side at render** from the profile; the server never personalizes text. Owner-entered values (for example a champion toy name) reach keepsake copy only through the existing keepsake text fields (140-character headline/memory line, `Keepsake.tsx`), never through server templates [decision outside the prompt, see verification file].

## 7. Public versus premium separation

| Projection | Contents | Delivered by | Cache | Contains premium text? |
|---|---|---|---|---|
| **Public card** (`public-projection.json`) | Section A fields only | `GET /api/discovery/catalog`, also baked into `/previews` HTML for SEO | `public, max-age=300` | No (allow-list; excerpt is the approved partial preview) |
| **Eligibility facts** (`eligibility-projection.json`) | Per edition: availability, stages, mobility, setting, transport, durations, cost, exclusions[], clarify keys, sitter flag, reward keys, equipment keys. No prose except equipment keys | server only (match engine); **never** sent to the browser | n/a | No prose; a fact table |
| **Premium** (`cores.json`, `editions.json`) | Everything, resolved instructions | `GET /api/library` (active entitlement, fresh check), bundled in the function | `no-store`, `private` | Yes |
| **Legacy premium** (existing 100 JSON) | Existing legacy adventures; flags `legacyOnly`, `safetyRestriction` | `GET /api/library` merged lane `legacy` | `no-store` | Yes |

Rules: (1) Public objects are built by allow-list per field, never by copying a card and hiding fields (existing pattern, `previews.ts` L1-60). (2) Premium JSON may be imported only by `bundled-library.ts` (existing test pins this; extend to `private-content/library`). (3) Entitlement is checked server-side on every `GET /api/library` (`freshEntitlement`); client flags (`useEntitlement`) only change UI. (4) No premium text in HTML, JS chunks, static JSON, unauthenticated API, preload, search index, SW cache, analytics events, or source maps: tests in 31. (5) **Verified bundling (TEST):** the baseline build passes `check-leaks.mjs` for all 1,668 real premium fragments; **but** the 17 legacy-free adventures are intentionally public in `dist/assets/content-*.js` and public `content/adventures/*.yml` (section 16.4 addresses them). (6) Source maps: Vite `build.sourcemap` is not enabled in `vite.config.ts` [no `.map` files in `dist`: TEST `find dist -name '*.map'`]; keep it off and add a test. (7) Repository exposure: server-side gating does not protect a public repository; privatization (Phase 7, separate authorization) cannot recall copies. Not claimed otherwise.

## 8. Release-status logic

```ts
// src/library/release.ts   (pure, unit-tested)
function editionAvailable(e): boolean { return e.availability === "available"; }
function coreAvailability(core, editions): Availability {
  if (core.declared === "held") return "held";                       // A26: all editions held
  const avail = editions.filter(editionAvailable);
  if (avail.length === 0) return core.declared === "held" ? "held" : "pending_verification";
  return "available";                                                 // >=1 available edition
}
// A core is "customer-visible" iff coreAvailability === "available".
function previewPool(releasedCores): CoreId[] {
  const base = POOL12;                                                // fixed list of 12 refs
  return base.map(ref => ref === "A22" && !hasApprovedBallPitEdition("A22") ? "A20" : ref);  // fixed substitution
}
function hasApprovedBallPitEdition(ref) { // edition ids indoor | edge-access with availability === "available"
  return editionsOf(ref).some(e => /-V-(indoor|edge-access)$/.test(e.id) && e.availability === "available"); }
```

| Situation (today's data) | Result |
|---|---|
| A26 (3 held editions, core `held`) | Core unavailable: not in public catalogue, recommendations, previews, collection denominators, counts, marketing counts; retained in `manifest.heldRegister` only |
| A22 (outdoor held; indoor + edge pending; floor-level complete) | Core available **only through the floor-level edition** after its own checks. Because no ball-pit edition is `available`: A22 is **hidden from the new-customer core catalogue** (Prompt 08 section 9 simplicity rule) and **excluded from the preview pool; A20 Teach Me Something New is the fixed substitute**. The floor edition stays editorially complete and is **not advertised as a ball-pit experience**. If the owner later releases a ball-pit edition (flip two `availability` values in the source and rebuild), A22 returns to the pool automatically and the floor edition is labelled honestly. A22 counts in the 50-milestone denominator **only if** it is visible; default now: not visible, not counted |
| Counts | `availableCores = count(coreAvailability==="available" && visible)`: today 52 (54 - A26 - A22). Public copy shows "50+ adventures" only if `availableCores >= 50` (test `claims.test.ts`); never prints 54 |
| Collections | Denominator per collection = visible available cores (Little Dates 8, Curious Explorer 9, Play 9 (A22 and A26 out), Cozy 9, Slow Lane 6, Busy 6, Remembering 5; total 52) |
| Fail-closed | A record that fails validation is `rejected`; `rejected` is treated as `held` by every consumer and listed in the build report; an unknown enum never becomes `available` |

Milestone arithmetic: ladder 1, 5, 10, 20, 30, 40, 50. Completable unique cores = 52 with A22 hidden (margin 2 over 50). If one more core is held, margin 1; if two, 50 becomes unreachable for new-library-only customers (legacy completions still count, 21). The generator emits a **warning at margin <2** and fails at margin <0 (`milestone-reachability` check).


---

## 9. Profile schema (Save v3 `profile.data` and `owner.data`; additive to v2, one current dog)

Principles: one dog profile; no multi-dog management (the existing display-only "Luna and Milo" name parsing stays, `profile.ts` L52-61); no free-text diagnoses (the v2 free-text `restrictions` and `dietaryRestrictions` notes stay as owner-only notes, never interpreted: unchanged); safety facts are **tri-state** with explicit provenance; preferences are sets with an explicit "unsure" flag.

```ts
type Fact = "compatible" | "incompatible" | "unknown";     // safety facts (engine never reads absence as compatible)
// Stored on the wire in v2-compatible forms so v2 clients/saves stay valid: Comfort = "comfortable"|"nervous"|"unknown"; Tri = "yes"|"no"|"unknown".
interface DogProfileV3 extends DogProfileV2 {
  lifeStage?: "puppy"|"young_adult"|"adult"|"senior";            // v2 enum extended with young_adult ("mature" is an edition label only)
  lifeStages?: DogProfileV3["lifeStage"][];                      // mixed household (kept)
  recentlyWelcomed?: "getting_to_know"|"known_comfortable"|"not_recent"|"unknown";  // CONTEXT: never a hard rule by itself
  ability?: "full"|"gentler"|"limited"|"unknown";                // dog movement ability (hard, edition.dogMobility)
  indoorComfort?: Comfort; quietOutdoorComfort?: Comfort;        // NEW positive-evidence comfort fields
  people?: Comfort; dogs?: Comfort; crowds?: Comfort;            // v2 fields reused (unfamiliar people / dogs at a distance / busier places)
  noiseSensitive?: Tri; newPlacesSensitive?: Tri;                // v2 + NEW
  dietary?: Tri;      // food or dietary restriction present. v2 foodActivities kept for legacy cards, derived: dietary==="yes" => foodActivities "no"
  chewing?: Tri;      // chewing or swallowing concern
  guarding?: Tri;     // toy or food guarding concern
  health?: Tri;       // mobility or health restriction stated by the owner (not a diagnosis)
  enjoy?: Enjoy3[]; enjoyUnsure?: boolean;                       // soft
  motivators?: Motive[]; motivatorsUnsure?: boolean;             // soft; never evidence a food/toy/chew is safe
  dislikes?: Dislike[];                                          // soft ranking down; profile editor only
  clarifications?: Partial<Record<ClarifyKey, { a: "yes"|"no"; at: number }>>;  // answers to context-specific questions (see 11.3)
  familiarSkills?: Partial<Record<SkillKey, "yes"|"no">>;        // only set by clarification or the editor
}
interface OwnerPrefsV3 extends OwnerPrefsV2 {
  firstName?: string;                    // <=40 chars, optional; display only
  mobility?: "seated"|"minimal-walking"|"short-walk"|"long-walk";  // v2; owner mobility consideration
  usualTransport?: "home_walk"|"car"|"flexible"; hasCar?: Tri;      // v2 hasCar reused
  usualBudget?: "none"|"little"|"special"|"flexible";             // maps v2 spend none|inexpensive|flexible, +special
  prep?: "none"|"light"|"some"; equipment?: EquipmentKey[]; equipmentUnsure?: boolean;
}
type Enjoy3 = "sniffing"|"toys"|"learning"|"food_puzzles"|"places"|"quiet";
type Motive = "usual_food"|"toys"|"play_together"|"sniffing_exploring"|"attention";
type Dislike = "noise"|"crowds"|"unfamiliar_people"|"unfamiliar_dogs"|"handling"|"being_left"|"water"|"car"|"new_places";
```

Rules (field semantics; this is the unknown-versus-negative contract):

| Class | Fields | Absent / unselected means | Engine use |
|---|---|---|---|
| **Safety facts** | `ability`, `indoorComfort`, `quietOutdoorComfort`, `people`, `dogs`, `crowds`, `noiseSensitive`, `newPlacesSensitive`, `dietary`, `chewing`, `guarding`, `health`, `clarifications`, `familiarSkills`, `lifeStage` | **unknown** (never compatible, never incompatible). Only an explicit answer sets a value. A multi-select option that is unselected writes nothing | Hard eligibility (11) |
| **Context** | `recentlyWelcomed` | `unknown` | Selects which facts an edition must confirm (11.4); never excludes or clears alone |
| **Preferences** | `enjoy`, `motivators`, `dislikes`, `usualTransport`, `usualBudget`, `prep` | neutral, no safety implication | Soft ranking only (12) |
| **Temporary** | `TodayCircumstances` (below) | not set | Current discovery only; never written to `profile.data` or `owner.data` |

```ts
interface TodayCircumstances {   // memory/sessionStorage + the anonymous draft only. Never in Save.profile. ("Save as usual" is a separate explicit action)
  intention?: "fun_home"|"outdoor_adventure"|"quick"|"doggy_date"|"learn"|"gentle_slow"|"weekend_plan"|"surprise";
  time?: "lt15"|"15_30"|"30_60"|"long"|"flexible"; spend?: "none"|"little"|"special"|"flexible";
  transport?: "home_walk"|"car"|"flexible"; caregiver?: "owner"|"sitter"; weather?: "rain"|"heat"|"cold"|"mild"; setting?: "indoor"|"outdoor";
}
```

Migration of v2 fields: `lifeStage` values keep; v2 `enjoy` -> `Enjoy3` (sniffing->sniffing, games->toys, exploring->places, food->food_puzzles, relaxing->quiet, creative->dropped); v2 `foodActivities:"no"` -> `dietary:"yes"`; v2 `crowds/dogs/people` unchanged. Unknown keys are rejected by `validateSave` (existing strictness `checkTree`, `progress.ts` L425-498); new keys must be added to `PROFILE_SPEC` (`progress.ts` L261-290) and the server `match.ts` `DOG_ENUMS`. Size budget: Save record < 60,000 chars (`MAX_RECORD_CHARS` L76; `MAX_MEMORY_CHARS` 280); the v3 additions are < 2 KB.
Data minimization: no age in years/months is required (kept optional from v2), no breed use for eligibility (AGENTS.md), no health free text is interpreted.

## 10. Quiz answer mapping (exact; Prompt 07 section 10 screens 1 to 5)

Legend: **D** durable (writes `profile.data`/`owner.data` after "Save our profile" or checkout merge), **T** temporary (`TodayCircumstances`), hard = Stage A eligibility, soft = Stage B ranking. "Unknown" means nothing is written. Screen order and copy are Prompt 07's `[P4]`; the stored values are this table's.

| # | Customer question: answer | Stored field = value | D/T | Hard effect | Soft effect | Unknown behaviour | Clarification |
|---|---|---|---|---|---|---|---|
| S1 | Optional dog name | `name` (<=60) | D | none | `{dog}` in text | blank: "your dog" | none |
| S1 | Life stage: Puppy under one | `lifeStage="puppy"` | D | editions must list `puppy` (26 of 190 do); puppy tokens (`puppy_before_vet_clearance`, `unvaccinated_puppy`) become conditions (11.3) | none | n/a | outdoor-clearance question when the edition carries a puppy token |
| S1 | Young adult, about 1 to 4 | `lifeStage="young_adult"` | D | editions must list `young_adult` | none | n/a | none |
| S1 | Adult | `lifeStage="adult"` | D | editions must list `adult` | none | n/a | none |
| S1 | Senior | `lifeStage="senior"` | D | editions must list `senior` | none | n/a | none |
| S1 | Not sure / skipped | writes nothing | D | `lifeStage` unknown: **every edition becomes Conditional (ask life stage)**, not Eligible (fixes F9) | none | unknown | "How old is your dog?" (one question) |
| S1 | Recently joined: Yes, still getting to know | `recentlyWelcomed="getting_to_know"` | D | context only: editions flagged `recently_adopted_not_settled` require **all** their applicable facts confirmed (11.4) | edition `recentlyAdoptedOk=true` +1 in practical tier | n/a | the edition's missing facts, asked individually |
| S1 | Yes, but I know what they enjoy and are comfortable with | `="known_comfortable"` | D | same as `not_recent` for the recently-adopted token **but every other safety fact is still required** (it does not confirm any individual fact) | none | n/a | none beyond other tokens |
| S1 | No | `="not_recent"` | D | clears only `recently_adopted_not_settled` | none | n/a | none |
| S1 | Not sure | `="unknown"` | D | as `getting_to_know` | none | unknown | as above |
| S2 | Enjoys: Sniffing and exploring | `enjoy+="sniffing"` | D | none | matches core `enjoyedMatches` in {sniffing, searching} | unselected = neutral | none |
| S2 | Playing with toys | `enjoy+="toys"` | D | none (not evidence a toy is safe) | {toy_play, fetch_chase, tug} | neutral | none |
| S2 | Learning new things | `enjoy+="learning"` | D | none | {learning} | neutral | none |
| S2 | Finding food or solving puzzles | `enjoy+="food_puzzles"` | D | none (not food clearance) | {food_puzzles, searching} | neutral | none |
| S2 | Going somewhere different | `enjoy+="places"` | D | none | {outings, exploring, car_rides} | neutral | none |
| S2 | Spending quiet time together | `enjoy+="quiet"` | D | none | {resting, cuddling} | neutral | none |
| S2 | Still figuring that out | `enjoyUnsure=true`, `enjoy=[]` | D | none | none (mutually exclusive with the others; selecting any other clears it) | unknown preference | none |
| S3 | Wags: Usual food or familiar treats | `motivators+="usual_food"` | D | none (never confirms a food is safe; `dietary` governs) | edition `rewards` in {food_usual, food_treat} | neutral | none |
| S3 | Favorite toys | `motivators+="toys"` | D | none | `rewards` has `toy` | neutral | none |
| S3 | Playing together | `+="play_together"` | D | none | `rewards` has `play` | neutral | none |
| S3 | Exploring and sniffing | `+="sniffing_exploring"` | D | none | `rewards` in {exploring, sniffing} | neutral | none |
| S3 | Attention or companionship | `+="attention"` | D | none | `rewards` in {companionship, praise_if_enjoyed} | neutral | none |
| S3 | It depends / not sure yet | `motivatorsUnsure=true` | D | none | none | unknown | none |
| S4 | Ability: Comfortable with everyday movement | `ability="full"` | D | all `dogMobility` pass | none | n/a | none |
| S4 | Prefers gentler activities | `ability="gentler"` | D | excludes `dogMobility="full_only"` | prefers `physicalDemand=minimal` | n/a | none |
| S4 | Needs very limited movement | `ability="limited"` | D | only `dogMobility="any"` passes (`reduced_ok` means reduced, not very limited: **interpretation, see verification file**); `health`<-unchanged | prefers calm | n/a | none |
| S4 | Ability: Not sure / skipped | nothing | D | `ability` unknown: editions with `dogMobility!="any"` become Conditional | none | unknown | "How much movement suits them?" |
| S4 | Comfort: familiar indoor spaces | `indoorComfort="comfortable"` | D | satisfies none alone | indoor editions +1 practical | unselected = **unknown**, not nervous | none |
| S4 | Quiet outdoor outings | `quietOutdoorComfort="comfortable"` | D | satisfies the quiet-outdoor condition of editions that require it | outdoor +1 | unknown | "Has your dog settled at quiet outdoor places before?" |
| S4 | Unfamiliar people | `people="comfortable"` | D | satisfies `unfamiliar_person_reactive` | none | unselected = unknown | "Is your dog comfortable meeting new people?" |
| S4 | Unfamiliar dogs at a distance | `dogs="comfortable"` | D | satisfies `unfamiliar_dog_reactive` | none | unknown | likewise |
| S4 | Busier places | `crowds="comfortable"` | D | satisfies `crowd_sensitive` | none | unknown | likewise |
| S4 | Not sure about some of these | `comfortUnsure=true` (display only) | D | none | none | unknown | none |
| S4 | Safety: Food or dietary restrictions | `dietary="yes"` | D | excludes editions with `food_restricted_no_ration_use`; editions with `foodFreeOk=false` | prefers `foodFreeOk` | n/a | none |
| S4 | Chewing or swallowing concerns | `chewing="yes"` | D | excludes `mouthing_swallowing_risk` | none | n/a | none |
| S4 | Toy or food guarding | `guarding="yes"` | D | excludes `resource_guarding` | none | n/a | none |
| S4 | Mobility or health restrictions | `health="yes"` | D | excludes `pain_or_illness_without_vet_advice` unless the vet-advice clarification is answered yes (11.3); excludes `mobility_limited_full_only` | none | n/a | "Has your vet said gentle activities like this are fine?" |
| S4 | Sensitivity to unfamiliar places, sounds or crowds | `noiseSensitive="yes"`, `newPlacesSensitive="yes"`, `crowds="nervous"` | D | excludes `noise_sensitive`, `crowd_sensitive` | none | n/a | none |
| S4 | None that I'm aware of | `dietary="no"`, `chewing="no"`, `guarding="no"`, `health="no"`, `noiseSensitive="no"`, `newPlacesSensitive="no"` **only where unknown**; never sets `people/dogs/crowds/indoor/quietOutdoor` comfort and never overrides a selected concern (fixes F10) | D | an owner-attested absence of the **listed** concerns; satisfies `resource_guarding`, `mouthing_swallowing_risk`, `food_restricted_no_ration_use`, `noise_sensitive`, `pain_or_illness...` | none | mutually exclusive with the six concern items | none |
| S4 | Not sure / skipped | writes nothing | D | all six concern facts unknown: editions with the matching tokens are Conditional | none | unknown | asked per edition, minimum (11.3) |
| S5 | Intention: Something fun at home | `today.intention="fun_home"` | T | none | edition `setting=indoor` +2; `either` +1 | skipped: none | none |
| S5 | A little outdoor adventure | `="outdoor_adventure"` | T | none | `setting` in {outdoor, venue, either} +2 | | |
| S5 | A quick activity together | `="quick"` | T | none | `durationMin[1]<=25` +2 | | |
| S5 | A doggy date | `="doggy_date"` | T | none | core collection Little Dates Together or `experienceType=date` +2 | | |
| S5 | Something new to learn | `="learn"` | T | none | `experienceType=learning` or enjoyed `learning` +2 | | |
| S5 | A gentle, slower experience | `="gentle_slow"` | T | none | `engagement=calm` and `physicalDemand=minimal` +2 | | |
| S5 | Something to plan for the weekend | `="weekend_plan"` | T | none | `durationMin[1]>=120` or `experienceType` in {planning, celebration} +2 | | |
| S5 | Surprise us | `="surprise"` | T | none | no intention bonus; rotation seed varies | | |
| S5 | Time: Under 15 / 15-30 / 30-60 / Longer / Flexible | `today.time` | T | explicit non-flexible value is a **strict filter**: `durationMin[0] <= limit` (Longer = none) with the relax path of 11.6 | none | Flexible/skipped: none | none |
| S5 | Spending: None / A little / Special / Flexible | `today.spend` | T | strict: `costUsd[1] <= cap` (0, 20, none) | none | | none |
| S5 | Transport: Home or walking / Car / Flexible | `today.transport` | T | `home_walk` excludes `transport="car_required"`; `optional_car` stays | none | | none |

Not offered (no mapping exists): owner mobility and equipment are **not quiz questions** (they are profile-editor and clarification fields); breed, age in years, personality types, dislikes (editor only). Any answer option without a row above must not ship. A snapshot test asserts that `QUIZ_DEFS` (the single typed definition the UI renders) and this table are identical (every `optionId` has `field`, `value`, `kind`, `hard`, `soft`).

Known gap (decision outside the prompt, see verification file): Prompt 07 comfort options are positive-only, so a customer cannot say "not comfortable around other dogs" on the quiz. That statement is available through the "Sensitivity" item (noise/places/crowds), the profile editor ("Dislikes and sensitivities"), and the per-edition clarification answers (no => incompatible). Phase 4 may add "Not comfortable" toggles; the stored values already support them.

Quiz persistence: Back keeps answers; refresh restores `pp.draft.v1` (section 16.1); "Skip for now" writes nothing. Library mapping gaps requiring normalized metadata: (1) `required_materials` free text to `EquipmentKey` (128 distinct strings) via a reviewed `equipment-map.yml`; (2) 336 free-text `clarify` strings (320 distinct) to the 17 `ClarifyKey`s below; both fail closed to "ask".

## 11. Edition eligibility

### 11.1 Fact resolution (one function per exclusion token; the closed token set is in 6.3)

```ts
type FactState = "ok" | "bad" | "unknown";
const TOKEN_RULE: Record<ExclusionToken, (p: Profile, e: Edition, ctx: EvalCtx) => FactState> = {
  crowd_sensitive:            p => p.crowds === "comfortable" ? "ok" : p.crowds === "nervous" ? "bad" : "unknown",
  noise_sensitive:            p => p.noiseSensitive === "no" ? "ok" : p.noiseSensitive === "yes" ? "bad" : "unknown",
  unfamiliar_person_reactive: p => p.people === "comfortable" ? "ok" : p.people === "nervous" ? "bad" : clar(p,"people"),
  unfamiliar_dog_reactive:    p => p.dogs   === "comfortable" ? "ok" : p.dogs   === "nervous" ? "bad" : clar(p,"dogs"),
  resource_guarding:          p => p.guarding === "no" ? "ok" : p.guarding === "yes" ? "bad" : clar(p,"guarding"),
  mouthing_swallowing_risk:   p => p.chewing  === "no" ? "ok" : p.chewing  === "yes" ? "bad" : clar(p,"chewing"),
  food_restricted_no_ration_use: p => p.dietary === "no" ? "ok" : p.dietary === "yes" ? "bad" : clar(p,"diet"),
  mobility_limited_full_only: p => p.ability === "full" ? "ok" : (p.ability === "gentler" || p.ability === "limited") ? "bad" : "unknown",
  pain_or_illness_without_vet_advice: p => p.health === "no" || clarYes(p,"vet_ok") ? "ok" : p.health === "yes" ? "bad" : "unknown",
  frustration_prone:          p => clarNo(p,"frustration") ? "ok" : clarYes(p,"frustration") ? "bad" : "unknown",
  separation_distress:        p => clarNo(p,"separation") ? "ok" : clarYes(p,"separation") ? "bad" : "unknown",
  car_distress:               p => clarYes(p,"car_ok") ? "ok" : clarNo(p,"car_ok") ? "bad" : "unknown",
  no_secure_space:            p => clarYes(p,"secure_space") ? "ok" : clarNo(p,"secure_space") ? "bad" : "unknown",
  heat_vulnerable:            (p,e,c) => p.dislikes?.includes("heat") || clarYes(p,"heat") ? "bad" : c.today.weather === "heat" ? "bad" : "ok", // situational: a pre-start check plus known fact; unknown is "ok" only because the edition prints the heat stop rule (see note)
  puppy_before_vet_clearance: p => p.lifeStage !== "puppy" ? "ok" : clarYes(p,"puppy_clear") ? "ok" : clarNo(p,"puppy_clear") ? "bad" : "unknown",
  unvaccinated_puppy:         p => p.lifeStage !== "puppy" ? "ok" : clarYes(p,"puppy_vacc") ? "ok" : clarNo(p,"puppy_vacc") ? "bad" : "unknown",
  recently_adopted_not_settled: (p,e) => recentRule(p,e),   // 11.4
  being_confined:             p => clarNo(p,"confined") ? "ok" : clarYes(p,"confined") ? "bad" : "unknown",
};
```
`clar(p,k)` returns the clarification state **only** for the tokens that quiz S4 cannot answer; for tokens with an S4 item the quiz value is authoritative. `heat_vulnerable` note: heat is a situational condition. It is `bad` only on a known fact or today's weather, never inferred from breed or unknown; the edition's own stop rule prints it. This is the only token where unknown is not Conditional, a **decision outside the prompt** (otherwise 61 of 190 editions would ask a heat question of every outdoor user); flagged for consultant review.

### 11.2 Classification (Prompt 08 Steps 1 to 4)

```ts
function classify(e: Edition, core: Core, p: Profile, ctx: EvalCtx): { cls: "eligible"|"conditional"|"ineligible"; why: Reason[]; ask: ClarifyKey[] } {
  if (e.availability !== "available" || core.visibility !== "available") return ineligible("not_available");   // Step 1 (held/pending out)
  const bad: Reason[] = [], ask = new Set<ClarifyKey>();
  // life stage
  if (p.lifeStages?.length) for (const s of p.lifeStages) if (!e.lifeStages.includes(s)) bad.push("life_stage");
  else if (!p.lifeStage) ask.add("life_stage"); else if (!e.lifeStages.includes(p.lifeStage)) bad.push("life_stage");
  // movement, owner, transport, setting, today's strict filters
  if (p.ability === "gentler" && e.dogMobility === "full_only") bad.push("mobility");
  if (p.ability === "limited" && e.dogMobility !== "any") bad.push("mobility");
  if ((p.ability ?? "unknown") === "unknown" && e.dogMobility !== "any") ask.add("ability");
  if (o.mobility && ownerNeeds(e.ownerMobility) > ownerCan(o.mobility)) bad.push("owner_mobility");   // unknown owner mobility never blocks (owner sees the requirement)
  if (e.transport === "car_required" && (o.hasCar === "no" || ctx.today.transport === "home_walk")) bad.push("transport");
  if (e.transport === "car_required" && o.hasCar !== "yes") ask.add("car_available");
  for (const t of e.exclusions) { const s = TOKEN_RULE[t](p,e,ctx); if (s === "bad") bad.push(t); else if (s === "unknown") ask.add(keyFor(t)); }
  // required equipment (only items flagged acquire:true or non_household in equipment-map)
  for (const m of e.materials) if (m.acquire && m.key && !owner.equipment?.includes(m.key)) ask.add(`equip:${m.key}`);
  for (const m of e.materials) if (m.key === null) ask.add("equip:unmapped");     // unmapped material: fail closed to a question
  // today's strict filters (explicit non-flexible values only)
  if (strictTimeFails(e, ctx.today)) bad.push("today_time"); if (strictSpendFails(e, ctx.today)) bad.push("today_spend");
  return bad.length ? ineligible(bad) : ask.size ? conditional([...ask]) : eligible();
}
```
Hard conflicts always win; `today_*` reasons are **relaxable** (11.6), all others are not. An edition is never replaced by the core's base steps; a core with no eligible edition is not a candidate (no incompatible base fallback). One compatible-looking edition does not make the core eligible for other editions, and a core is evaluated only through its best eligible edition (Step 7).

### 11.3 Clarification keys (17; minimum necessary question, asked only for the actual candidate)

`life_stage, ability, people, dogs, guarding, chewing, diet, vet_ok, frustration, separation, car_ok, car_available, secure_space, puppy_clear, puppy_vacc, confined, equip:<key>`; plus `skill:<key>` for the few editions that require an established behaviour (derived by the ingestion mapper from the edition's `clarify` text; unmapped questions are not asked and do not change eligibility). Rules: at most **two** questions per screen; a question already answered (in `profile.clarifications` or the profile field) is never re-asked; an answer "Not sure"/skip leaves the value `unknown` and the edition Conditional; a durable answer is saved with the profile only when the visitor is signed in and chooses "remember this"; an anonymous visitor's answer lives in the draft. Wording is taken from the edition `clarify` text when mapped, else the key's default sentence (copy table in `src/passport/clarify-copy.ts`).

### 11.4 Recently adopted dogs (closing decision 4)
```ts
function recentRule(p: Profile, e: Edition): FactState {
  if (e.recentlyAdoptedOk) return "ok";                                            // edition author states it does not need settled history (16 of 190)
  if (p.recentlyWelcomed === "not_recent") return "ok";
  // getting_to_know | known_comfortable | unknown: individualized, not a ban and not a clearance
  const others = e.exclusions.filter(t => t !== "recently_adopted_not_settled" && FACT_TOKENS.has(t));
  const states = others.map(t => TOKEN_RULE[t](p, e, ctx));
  if (states.includes("bad")) return "bad";                                        // already handled above
  return states.every(s => s === "ok") && others.length > 0 ? "ok" : "unknown";     // established facts clear it; unknown stays Conditional
}
```
So: a recently adopted dog with **unknown** circumstances gets Conditional editions with the individual questions; one whose owner has established every applicable fact (crowds, dogs, noise, guarding...) is Eligible; no waiting period; no global exclusion; `recentlyAdoptedOk` (the editorial boolean) is only a +1 soft bonus in the practical tier for `getting_to_know` dogs, which separates ranking from safety as the closing decision requires. Hand-simulated editorial counts are not engine results: Phase 6 re-runs representative profiles (31).

### 11.5 Skipped-quiz visitor
Skipping everything yields: every edition with any token whose fact is unknown is Conditional; with the life-stage question unanswered **all** editions are Conditional. Public browsing needs no profile (labels "Check whether this suits your dog"). The preview recommender (13) returns the no-match clarification state rather than a recommendation. Result: near-full "eligibility" for skipped visitors disappears (Phase 7 test).

### 11.6 No-match and relaxation
Result type `{ ok:false, reason:"none-eligible"|"filters-too-narrow"|"needs-clarification", relax:(keyof Today)[], ask: ClarifyKey[] }`. `relax` lists only `today_*` and optional settings, ordered by how many candidates each unblocks (existing algorithm, `engine.ts` L452-467). `needs-clarification` is returned when no Eligible candidate exists but Conditional ones do: the UI asks the smallest question set that would make the best Conditional candidate Eligible (greedy by candidate rank, <=2 keys). `none-eligible` means no hard-compatible candidate exists and no clarification could change that: the "Let's find something that fits" state (Prompt 07 section 11), never a fallback to an incompatible card.

## 12. Recommendation ranking (deterministic, tiered; extends `rank`/`pickSurprise`)

Keep `rank(library, ctx, filters, history, opts)` and `pickSurprise` signatures and the `Result` union (`engine.ts` L22-24) with `Candidate = { core, edition }` replacing `Adventure`; keep `Stage A -> Stage B` structure. The additive `score()` (F11) is retained **only** for the legacy lane (legacy-only cards, owners' "All adventures" ordering). New cores use a **lexicographic tuple** (more maintainable and explainable than weights):

| Tier (compared in this order, higher wins) | Value | Computation |
|---|---|---|
| T1 today's intention | 0, 1, 2 | S5 table above (2 strong match, 1 partial, 0 none or surprise) |
| T2 enjoyed activities | 0, 1, 2 | `min(2, |core.enjoyedMatches ∩ expand(profile.enjoy)|)` using the mapping in rows S2 |
| T3 reward preference | 0, 1 | any `edition.rewards` hits `expand(profile.motivators)`; unknown motivators: 0 |
| T4 setting and practical fit | 0..3 | +1 preferred setting (indoor comfort, intention or `today.setting`), +1 `costUsd[1] <= usualBudget` cap, +1 `prepMin <= prep limit`; +1 if `getting_to_know` and `edition.recentlyAdoptedOk` (cap total 3) |
| T5 novelty | 1 not completed, 0 completed (completed only when pool is small or Repeat) | from `done` canonical ids (18.3) |
| T6 feedback | +1 liked, 0 none, -1 not-for-us | `feedback[canonicalId]` |
| tie-break | stable | `fnv1a(seed + "|" + core.id)` ascending, then `core.id`. `seed = stableHash(profileFingerprint, today, excludedIds)`. Same inputs give the same output (no per-render randomness); "Find another" adds the shown core to `excluded`, which changes the seed deterministically |

Step 7 (best edition per core): among a core's Eligible editions pick by the same tuple using edition fields (T3, T4), then fewest required acquisitions (`materials.acquire` count), then lowest cost, then `edition.id`. Step 8 ranks the resulting cores with the tuple above. Conditional candidates are listed only after all Eligible ones and only in the held list with their question (existing `Held` shape).

Reasons (<=3, factual; built only from fields that were actually set):
`R1 "You told us your dog enjoys <label>."` (T2>0 from an explicit `enjoy`), `R2 "<Setting phrase>."` (setting match from profile/today), `R3 "It fits your available time."` (explicit `today.time`), `R4 "It uses things you said you have."`, `R5 "You marked <label> as a favorite earlier."`, `R6 "It is a new one for you."`. Forbidden: any reason from an unknown field, "perfect/love/safe/every". A reason is produced only if its `source` field is defined: unit test `reasons-factual.test.ts` iterates profiles and asserts each reason has a defined source.

Rotation: stable per seed; `Find another` excludes `{shown}`; "resume" (saved/started compatible core) is ranked first in paid Explore; completed cores reappear only under "Do it again"/small pool; repeating never changes unique counts (18).

Worked example (checks of the tuple): Profile P = {lifeStage "young_adult", enjoy [sniffing], motivators [usual_food], crowds comfortable, all six concerns "no", ability full}; today = {intention fun_home, time 15_30}. Candidates A19 Nosework Night (indoor/either, 10-25 min, enjoyed searching/sniffing, reward food_or_toy): T1 2 (either+indoor edition), T2 1, T3 1, T4 2 -> (2,1,1,2,1,0). A29 Living Room Campout (30-90 min): fails strict `today.time` 15_30 (duration lower bound 30 is allowed only if `durationMin[0] <= 30`? `durationMin[0]`=30 passes): (2,0,0,1,1,0). A19 wins; reasons: R1 "You told us your dog enjoys sniffing and exploring.", R2 "This version works indoors.", R3 "It fits your available time." Another equivalent profile with `enjoy=[]` ties T2: the hash tie-break decides, reproducibly.

Tests: 31 (ranking group). The existing `engine` tests (family-ranking, matching-accuracy, discover-*) keep running against the legacy lane unchanged.

## 13. Preview selection

**Recommendation: server-side stateless evaluation.** Reason: reuses the existing anonymous `POST /api/previews/match` pattern and facts-only `pool` (F6), keeps the facts projection out of the browser, needs no account and **creates no server records** for anonymous visitors (the request is evaluated and discarded; no logging of the body, `api.ts` L497 comment).

```
POST /api/discovery/match      (public; same-origin POST, no CSRF, no cookie needed; rate: generalLimiter 120/min/IP)
req  { v:3, profile: AnonProfile, today?: TodayCircumstances, exclude?: CoreId[<=12], answers?: Partial<Record<ClarifyKey,"yes"|"no">> }   // <=4096 bytes, strict zod, unknown keys rejected
res  200 { ok:true, match: { coreId, editionLabel, card: PublicCard, reasons: string[<=3], conditions: string[] },
           alternativesRemaining: number }                      // only if an Eligible candidate exists
     200 { ok:true, match:null, state:"needs-clarification", ask: ClarifyKey[<=2], copy: Record<ClarifyKey,string> }
     200 { ok:true, match:null, state:"none-eligible"|"filters-too-narrow", relax: string[] }
     400 bad_profile | 413 | 429 rate_limited | 503 previews_unavailable        // no provider errors exposed
cache: no-store
```
Pool: the 12 approved candidates after the A22/A20 rule (8). The evaluator runs 11.2 against each candidate's editions from `eligibility-projection.json`, applies ranking (12), returns one card. The public card contains the approved synopsis and excerpt only; the **edition label** (e.g. "Indoor, comfortable dog") may be shown, its steps never. "Find another" re-calls with `exclude`; if no other Eligible candidate exists it returns `alternativesRemaining:0` and the UI hides the button (no invented alternative). Browse: `GET /api/discovery/catalog` returns public cards of all visible cores with an optional facts-free label, filterable client-side by collection, setting, duration, cost (no eligibility claims). Equipment needs and costs appear on every card before purchase (A22 floor edition says "no purchase needed").

Failure handling: store unreadable -> 503 with client copy "previews unavailable, browse the collections"; evaluator error -> generic 500 (no detail). Test requirements in 31.

## 14. Purchase verification

### 14.1 What the provider actually offers (OFFICIAL, accessed 2026-12-02; URLs in the verification file)
Gumroad's marketing/help pages (`gumroad.com/ping`, `/api`, `/help/article/*`) return only a title through the fetch tool (JavaScript-rendered), so the **official open-source repository `antiwork/gumroad`** (Gumroad's own API documentation components) was read instead:

| Capability | Verified? | Detail |
|---|---|---|
| License verification | Yes (also CODE-proven) | `POST /v2/licenses/verify` with `product_id`, `license_key`; response contains `purchase{id, email, refunded, chargebacked, disputed, dispute_won, license_disabled...}` (`docs/GUMROAD-SETUP.md` section 1, read from source 2026-11-28; unchanged by this phase) |
| Sales lookup by email | Yes (OFFICIAL source) | `GET /sales?email=&product_id=&license_key=&after=&before=&page_key=` needs OAuth scope `view_sales`; sale object has `email`, `purchase_email`, `order_id`, `product_id`, `refunded`, `partially_refunded`, `chargedback`, `disputed`, `dispute_won`, `paid`, `access_revoked`, `license_key`, `license_disabled`, `affiliate`, `offer_code`, `price`; 100 per page. **No `test` field is documented** |
| Webhook/Ping | Partly | Resource subscriptions: `PUT /resource_subscriptions` with `resource_name` in {sale, refund, dispute, dispute_won, cancellation, subscription_*}; POSTs go to `post_url`. **No request signing, no retry policy documented.** Payload for sale/refund/dispute refers to the Ping page, which returned no text. Ping field list: **UNVERIFIED** |
| Buyer email availability | Yes | in sale object and license verify response (`purchase.email`) |
| Complimentary ($0) orders | **UNVERIFIED** | whether a 100% offer-code order issues a license key and appears in `GET /sales` with `paid`/`price` 0: unproven (existing note in `GUMROAD-SETUP.md` section 1 "Test purchase: UNVERIFIED (licence)") |
| Offer codes | Yes (OFFICIAL source) | `POST /products/:id/offer_codes` (`name`, `amount_off`, `offer_type`, `max_purchase_count`, `universal`); percent codes; `max_purchase_count` caps redemptions. No creation done here |
| Affiliate links | Partly | official help article (search snippet only; page text not retrievable): affiliate link + `?offer_code=<code>`. Commission basis after discount: **UNVERIFIED** |
| Access token | UNVERIFIED how issued | the API uses `access_token`; creating one is an owner Gumroad-settings action (not authorized here) |

### 14.2 Recommendation (one model)
1. **Entitlement truth = Gumroad license verification, server-side, unchanged** (F2, F3). Email never grants entitlement.
2. **Do not build a webhook/Ping endpoint.** No signature scheme is documented, a request body is not proof, and refunds are already detected by the daily license recheck (a full refund disables the key, `provider.ts` L31-35). Reconciliation of purchase counts uses Gumroad's own sales export (24). This removes an attack surface (forged notifications) instead of defending it.
3. **First access without pasting a key ("Tier B", behind flag `PP_EMAIL_FIRST_ACCESS=1`)**: the server asks Gumroad `GET /sales?email=<typed>&product_id=<id>` using `GUMROAD_SALES_TOKEN` (new secret, `view_sales` only). A sale qualifies when `product_id` matches, `paid` is true or price is 0 with an `offer_code`, not `refunded`/`chargedback`/`access_revoked`/`license_disabled`, and (if the field is present) not a test. The link is emailed **only after** a qualifying sale exists, and redemption creates/loads the customer by the same `purchaseRefHash(provider, sale.id)` rule, stores the sale's `license_key` sealed (so the existing daily recheck keeps working with no token). If the Sales API or token is unavailable: respond with the **same generic response**, send nothing, log `access_email_lookup_unavailable`.
4. **Fallback ("Tier A", default, no new Gumroad credential)**: first access = license key as today (`/welcome`, `/restore-access`); immediately after, the customer is offered "Add your email for key-free sign-in" (15.5). Email sign-in works for any account that has a verified linked email. Until Tier B is verified in Phase 7, the Prompt 07 `/welcome` headline "Use the email address from your purchase" must read "Paste your purchase code, then add an email" `[P4]`. This is the **one place the Phase 4 copy depends on an unverified capability**.
5. Stale entitlement/outage policy (existing behaviour kept, plus a bound):

| Event | Behaviour |
|---|---|
| Daily recheck valid | `lastVerifiedAt` updated |
| `refunded` / `disputed` / `revoked` (disabled key) | status set, premium off at once, push/plans removed (`store.ts` L139-141), **progress retained**, banner `REVOKED_MESSAGE`, free preview continues |
| `invalid` on recheck | counted; revoke only after 3 in a row over 3 days (existing; wrong product id looks like invalid) |
| Provider unavailable (5xx/429/timeout) | no change; request served; **new bound:** if the last successful verification is older than 14 days, `GET /api/library` returns `503 verification_unavailable` (progress and profile still load; premium text pauses) until a check succeeds. Never grants a new session while unavailable (`access()` already returns 503) |
| Partial refund | access kept (documented Gumroad behaviour) |
| Cache invalidation | entitlement is in the customer record, strong reads; the client holds the library in memory only and drops it on 401/403/sign-out |
| Reconciliation | none needed server-side; a weekly owner-run script (`scripts/ops-report.mjs`, NEW) lists customers with `lastVerifiedAt` older than 7 days (counts only) |

Mapping to the Prompt checks: product identity (`product_id` matched by Gumroad and re-checked in Tier B), seller context (token belongs to the seller account), stable purchase identity (`purchase.id`/`sale.id` HMAC), no disqualifying status (above).

## 15. Passwordless authentication

### 15.1 Provider recommendation: **Resend**, via plain HTTPS from the existing function
| Provider | Price (OFFICIAL 2026-12-02) | Fit |
|---|---|---|
| **Resend** | Free: 3,000 emails/month, **100/day**; Pro $20/month for 50,000, overage $0.90 per 1,000; verified domain you own required, subdomain recommended; `POST https://api.resend.com/emails`, `Authorization: Bearer`, `Idempotency-Key` header (24 h); per-team API rate limit (number not published on the page) | **Chosen**: $0 fixed cost at the modelled volume, one secret, no SDK needed |
| Postmark | Free 100/month; paid from 10,000 at $15/month | Cheaper-than-nothing only above 100/month; paid minimum $15 |
| Amazon SES | $0.10 per 1,000; credits for new accounts; sandbox/production steps not on the page | Lowest per-mail cost, most setup (AWS account, production access) |
| Brevo | page returned no numbers | Not evaluated: **UNVERIFIED** |
Provider is swappable behind `interface Mailer { send(msg): Promise<{ok:boolean; retryable:boolean}> }`; the adapter never logs the body. Secrets: `RESEND_API_KEY`, `MAIL_FROM` (e.g. `Paws & Passage <signin@mail.pawsandpassage.com>`), `MAGIC_LINK_BASE` unused (derive from request origin, 15.3). Domain: add a verified **sending subdomain** with SPF/DKIM records the provider shows; add a DMARC record (Resend: DMARC recommended after verification). No signup/DNS change in this phase. Constraint: the free 100/day means the daily global cap below must be <= 80.

### 15.2 Data model (customers store; JSON values, etag CAS)
```ts
// key email/<hmac(dataKey,"email:"+normalizedEmail)>  -> { v:1, cus: CustomerId, verifiedAt: number }          // created only on a successful redeem
// key ml/<sha256(token)>  -> { v:1, purpose:"signin"|"attach", emailHash, cus?: CustomerId, created:number, exp:number, state:"issued"|"used", usedAt?:number }
// key rl/em/<emailHash>/<yyyyMMddHH>  -> { n:number, last:number }       // per-email: cooldown + hourly cap
// key rl/ip/<hmac(ip)>/<yyyyMMddHH>   -> { n:number }                    // per-IP hourly cap
// key rl/day/<yyyyMMdd>               -> { n:number }                    // global daily send cap (protects the 100/day free tier)
// CustomerRecord gains: email?: { hash: string; sealed: string; verifiedAt: number }   // sealed = AES-GCM of the normalized address, for the Account screen only
```
Normalization: trim, NFC, lowercase domain and local part (Gumroad addresses are matched case-insensitively), no plus-stripping. Tokens: 32 random bytes (`crypto.randomBytes(32).toString("base64url")`); only `sha256(token)` stored; the raw token exists only in the email link and in the redeem request.

### 15.3 Flow and contracts
```
POST /api/access/email/request   { email: string(<=254), localSave?: never }       (same-origin required; no cookie)
  -> ALWAYS 202 { ok:true, sent:"if-eligible", cooldownSec:60 } with the same body and similar latency (min 400 ms padded) for: unknown email, linked email, rate-limited, provider down.
  internal: ipOk && emailOk && dayOk else (silently) no send; if rate-limited by cooldown the response is still 202 (client shows its own 60 s timer).
  eligible = linkedEmail(emailHash) || (TierB && salesLookupQualifies(email)) ; then issue token, send mail.
POST /api/access/email/redeem    { token: string(43 chars base64url) }               (same-origin; no CSRF token exists yet; Origin required)
  -> 200 { ok:true, entitled:true, csrf, owner, save, rev, reason:"signed_in" } + Set-Cookie pp_session   | 400 { ok:false, error:"link_invalid" } (expired, used, unknown: indistinguishable) | 429
POST /api/account/email          { email }      (session + CSRF)  -> 202 generic ; issues purpose:"attach"|"change" token to the NEW address
```
Link: `https://<origin>/restore-access#t=<token>` where `<origin>` is the request's own origin from an **allow-list** (`www.pawsandpassage.com`, Netlify preview hosts in preview contexts), never a client-supplied URL; no `next`/`redirect` parameter exists (post-login destination is chosen client-side from a fixed enum: `passport`, `discover`, `welcome-selected`). **Scanner safety:** the token is in the URL **fragment** (not sent to the server on GET, not in `Referer`), the page `/restore-access` is noindex, `Referrer-Policy: no-referrer`, and the GET only renders a "Open my Passport" button; consumption happens on the button's `POST /redeem`. A link-scanner that fetches the URL therefore consumes nothing. The page calls `history.replaceState` to drop the fragment immediately.
Redeem pseudocode:
```ts
const rec = await kv.get(`ml/${sha256(token)}`); if (!rec || rec.value.exp < now() || rec.value.state !== "issued") return linkInvalid();
const won = await kv.update(key, { ...rec.value, state:"used", usedAt: now() }, rec.etag);  // CAS: exactly one redeemer wins
if (!won.ok) return linkInvalid();
const cus = rec.value.purpose === "attach" ? sessionCus : await resolveCustomer(rec.value);   // resolveCustomer: email/<hash> lookup, or Tier B sale -> activate(hash, sealedKey)
await kv.create(`email/${emailHash}`, { v:1, cus, verifiedAt: now() }) // onlyIfNew; if exists with another cus -> link_invalid (cross-account confusion guard)
issueSession(cus, amr:"email"); revokePreviousSessionIfAny(); return ok;
```
Defaults: lifetime **15 min**, resend cooldown **60 s**, per-email 5 requests/hour, per-IP 20/hour, global **80/day** (adjustable via constants; raise only after a paid plan exists). Idempotency: `Idempotency-Key = ml-hash-prefix` so a retry inside 24 h cannot send twice. No token, email address or link in logs (`log()` already takes non-secret fields only, `api.ts` L83-85): events `access_email_requested`, `access_email_sent`, `access_email_redeemed` carry no identifiers. Email body: plain text first, HTML minimal; includes "ignore if you did not ask"; no tracking pixels or third-party resources.

### 15.4 Why not managed auth
Netlify Identity: supported but custom SMTP/templates are Pro-only (`docs/AUTH-DECISION.md`); an external auth platform adds a second user database and a transfer burden. The custom flow is ~400 lines on primitives already in the repo (Blobs CAS, HMAC, AES-GCM) and keeps the entitlement model unchanged.

### 15.5 Linking an email to a license-key customer (legacy customers)
After key activation or restore, `POST /api/account/email` (session + CSRF) sends an attach link to the typed address; redeeming it (any browser, **but only while that browser holds the matching session** for `attach`) writes `email/<hash>` and `customer.email`. Abuse controls: one email per customer (change requires a link to the new address **and** a notice to the previous address), one customer per email (`onlyIfNew`), the per-email/IP/day caps above, and the existing access limiter. A guessed license key is as powerful as today (bearer credential); linking does not widen it, and the real purchaser can always sign out/revoke elsewhere only by contacting support (no "sign out everywhere", said plainly). Existing customers are never forced to link.

## 16. Legacy recovery and legacy-free preservation

### 16.1 License-key recovery (unchanged)
`/restore-access` and `/welcome` keep `POST /api/access/activate|restore` (`api.ts` L302-361): same purchase hash resolves to the same customer, no duplicates, local Save merged. UI relabel "Sign in" `[P4]`; the key form moves behind "Have a purchase code instead?".

### 16.2 Anonymous draft through checkout
```ts
// localStorage key pp.draft.v1 (functional storage; <=4 KB; TTL 30 days; never contains entitlement)
interface Draft { v:1; created:number; updated:number; consumedAt?:number;
  profile: AnonProfile; today?: TodayCircumstances; answers?: Partial<Record<ClarifyKey,"yes"|"no">>;
  selection?: { coreId: CoreId; editionId?: EditionId; shownAt:number }; ref?: { partner?: string; campaign?: string } /* only when analytics allowed */ }
```
After verified access (any path): (1) read draft, validate with the same zod as the match endpoint, drop on failure; (2) **merge only into the customer the session names** (`device-owner` tag must be `claimed`/`same`, never `conflict`); (3) re-evaluate `selection` through 11.2: eligible -> offer "Open our adventure", conditional -> ask the minimal question, ineligible -> explain and offer the next candidate; (4) profile merge: if the account profile is empty, adopt; if it exists and the draft materially differs (any safety fact differs or any preference set differs), show a two-way choice "Keep my saved profile" (default) / "Use my new answers" per section, never silent overwrite; (5) set `consumedAt`, then delete the draft; (6) private answers are never sent to Gumroad (no custom fields, no URL parameters). Cleared storage or another browser: say so and offer plain onboarding; no cross-device promise for an unidentified visitor (`[P4]` copy already states "on this device").

### 16.3 Existing-free-user preservation
| Group | Evidence available | Treatment |
|---|---|---|
| Existing verified paid customers | server record | full entitlement and all progress; legacy cards keep working subject to safety flags (20, 21) |
| Refunded/disputed | server record | premium off, progress kept, free preview only (as today) |
| New unpaid visitors | none | preview only: no complete instructions, no starter reveal, no completion, no keepsake creation |
| Legitimate historical free users | **only device-local**: `Save.starter {id, at, revealedAt}` and `done` ids in `pp.save.v1` (`progress.ts` L63-68); nothing on a server; the 17 texts are public | see 16.4 |
Limitation (stated, not hidden): a local `starter.revealedAt` is a plain JSON field. It cannot be distinguished from a fabricated one and is **not cryptographically verified**. The architecture therefore **never lets it grant paid content**.

### 16.4 Bounded preservation approach (one recommendation)
1. Release behaviour: `starter` and `done` stay in the Save and keep their meaning for **display and progress** (their stamps and counts are preserved by the snapshot in 21 on first paid activation, and shown locally before purchase as "your earlier adventure").
2. The 17 legacy-free texts move out of the public client bundle into the server premium projection with `legacyFree:true`; new visitors cannot reach them through any UI, bundle, sitemap or preview.
3. A single endpoint `POST /api/legacy/free/open {id}` (anonymous, same-origin, rate-limited 30/min/IP, `no-store`) returns the text of **only that id and only if it is one of the 17 legacy-free ids** and the request carries the device's own claim `{revealedAt|done}` timestamp earlier than the release cutover date (a **non-binding courtesy check**; the server cannot verify it). No other premium id is ever served this way. Blast radius of a fabricated claim: at most these 17 cards, already public in the repository, git history and every previously built bundle. This is documented as a courtesy for people who legitimately had them, not an entitlement.
4. The 100 premium legacy cards remain server-gated; the dev-time conflict is the public repo (7.4): the legacy and new libraries are visible in git regardless of runtime gating until privatization, and privatization cannot recall copies.
5. If the owner prefers zero residual public free text, drop step 3: legacy-free users keep progress/stamps but lose re-reading the text; this costs one line of copy and is the fallback.

## 17. Session security

| Aspect | Specification | Status |
|---|---|---|
| Cookie | `pp_session=<payload>.<hmac>`; `Path=/; HttpOnly; Secure; SameSite=Lax`; payload `{v:2,cus,exp,sid,iat,amr?}` (`amr` = `"key"` or `"email"`; optional claim, v2 verifiers ignore it) | CODE (`session.ts` L24-33, L137-140) + NEW `amr` |
| Lifetime | 30 days (`SESSION_DAYS`), sliding renewal when <15 days remain, hard ceiling 180 days from `iat`; renewal only for active entitlements and non-revoked sid, with a fresh revocation read before `Set-Cookie` | CODE on branch (`api.ts` L393-430) |
| Rotation | New `sid` at every login (key or email). On login while a **different** valid session cookie is present: write `revoked/<hmac(oldSid)>` then issue the new cookie (account switch), so the old cookie dies server-side | NEW (small change in `access()`/redeem) |
| Server validation | Customer id only from the verified cookie (`api.ts` L220-259); body `id`/`cus` fields ignored (`putProgress` L433); revocation read fails closed; unknown `cus` record -> 401 + clear cookie | CODE |
| Sign-out | `POST /api/session/signout` (session + CSRF): writes revocation marker, clears cookie; on marker failure the cookie is **kept** and the client retries (`api.ts` L228-244). Add response header `Clear-Site-Data: "storage"` **not** used (would wipe analytics consent and anonymous preferences); the client performs the scoped purge in 19 | CODE + NEW client |
| CSRF | State-changing requests need `Origin` equal to the request origin (`sameOrigin`, `session.ts` L143-151) **and** `x-pp-csrf` = `hmac(cus|sid)` (`csrfFor` L91-92); login endpoints (no session yet) rely on Origin plus the rate limits | CODE |
| Scope/Domain | Host-only cookie (no `Domain`), canonical host `www.pawsandpassage.com` (apex 301s to www, `netlify.toml`) | CODE |
| Account switch | New login replaces cookie; client purges prior account data first (19); `owner` tag changes | NEW |
| Email-session confusion | `email/<hash>` is `onlyIfNew`; a redeem for an email linked to another customer is `link_invalid` | NEW |
| Caches | Every API response `Cache-Control: no-store` (`json()` L93-100 plus `[[headers]] /api/*`); **`GET /api/discovery/catalog` is the only public-cacheable response**, no cookie dependence, `Vary` not needed because it ignores cookies; add `private` to authenticated HTML? SSR HTML is public shell only (paid data loads client-side after the session call) | CODE |
| Secrets | `SESSION_SECRET`/`PP_DATA_KEY` >= 32 chars (`MIN_SECRET_LENGTH`), HMAC sub-keys via `deriveKey(secret,label)`; add labels `email`, `ml`, `rl-ip`; **never rotate `PP_DATA_KEY`** once customers exist (purchase hashes depend on it, `api.ts` L58 comment); new env: `RESEND_API_KEY`, `MAIL_FROM`, optional `GUMROAD_SALES_TOKEN`, `PP_EMAIL_FIRST_ACCESS` | NEW |
| Preview contexts | `withPreviewDefaults` public throwaway secrets remain **preview-only**; the mailer must refuse to send in non-production contexts (uses a console/test mailer) so previews cannot email real people | CODE + NEW guard |


---

## 18. Synchronization (Save v3)

### 18.1 Identity and storage (kept)
Customer record `customer/<cus_random>` and lookup `purchase/<hmac>` stay; a repeated redeem/activation resolves the same customer (idempotent, `store.activate` L82-123); the verified identity (`cus`) is separate from the display email (`customer.email`, sealed) and from editable profile fields. No new customer record per email-link redemption: `email/<hash>` maps to the existing `cus`.

### 18.2 Save v3 shape (additive; keys not listed are v2 unchanged)
```ts
interface SaveV3 extends Omit<SaveV2,"v"|"memories"> {
  v: 3;
  journal: Record<MemoryId, JournalEntry>;            // replaces memories{adv->memory}
  earned: EarnedSnapshot;                             // 21
  legacy?: { appliedMap: number; migratedAt: number }; // migration marker only (idempotence)
  // done/favorites/saved/feedback/collections: same TimedSet/record shapes, keys are CanonicalId = `lib-...` | `adv-xxxxxx`
}
type MemoryId = `m-${string}`;                        // client-generated: "m-" + 16 base32 chars (crypto.getRandomValues); legacy-derived: `m-legacy-<advId>`
interface JournalEntry { id: MemoryId; adventure: CanonicalId; edition?: EditionId; kind: "memory"|"repeat"; text: string /*<=280, may be ""*/;
  created: number; edited: number; deleted: number /*0 = live; tombstone time*/; keepsake?: { family: KeepsakeFamily; theme: string; at: number } /* marker only; no image, no data URL */ }
```
`MAX_IDS`, `MAX_RECORD_CHARS` (60,000) stay; journal is capped at 400 live entries (older **repeat** entries without text are compacted first). The regexes `ADV_RE`/`COL_RE` (`progress.ts` L78-79) are widened to `CANON_RE=/^(adv-[a-z0-9]{6}|lib-[a-z0-9-]{3,60})$/`. `PROFILE_SPEC` gains the 9 fields.

### 18.3 Merge semantics (all commutative, associative, idempotent; unit-tested by property tests)
| Data | Rule |
|---|---|
| Profile/owner (whole objects) | last-writer-wins by `at` (existing `later`, L137-140); **profile edits write the whole `data` with a fresh `at`**; field-level merge is not attempted (a stale device must not resurrect a removed safety restriction: LWW per object is the conservative choice) |
| Favorites, saved, done | timed add/remove sets (existing `mergeSet`; newest action wins; remove then re-add works) |
| Completed adventures | `done` is a set of canonical ids: a retry cannot add a second completion; completing a second edition of a completed core is a **repeat**, not a new `done` |
| Repeats | one **journal entry** per repeat (`kind:"repeat"`, unique `MemoryId`); `repeatCount(core)` = live repeat entries + legacy `repeats[core]` (max-merge kept for v2 data). A retried request carries the same `MemoryId`, so duplicates collapse |
| Memories (edit) | per entry LWW by `edited`; ties broken by stable string compare (existing) |
| Memory delete | tombstone `deleted = now`; an entry is hidden while `deleted > edited`; a later edit on another device resurrects it (same rule as collections, `isLive` L148-150). Tombstones are compacted after 90 days |
| Feedback | LWW per canonical id (existing); values `liked | neutral | not-for-us` (third value additive) |
| Reward snapshot | set union with `min(at)` per key (never removed) |
| Out-of-order and duplicate requests | merge is order-independent; the server increments `rev` only when the merged result differs (`mergeProgress` `store.ts` L42-46) so duplicates change nothing |
| Concurrent updates | server CAS (`mutate`, MAX_RETRIES 6, `store.ts` L63-76) then HTTP 503 `busy_retry` + `Retry-After: 1`; client retries (debounce 2 s, `MAX_ATTEMPTS` 3, `sync.ts` L18-20) |

### 18.4 Synchronized / not synchronized
Sync: profile, owner prefs (durable), done, saved, favorites, journal (text, repeat markers, keepsake-created marker), earned snapshot, feedback, custom collections/plans as today. **Never** synced: original photos, generated keepsake images, camera data, local profile image, anonymous browsing history, tokens, TodayCircumstances. No claim of photo sync anywhere.

### 18.5 Versioning, compatibility and rollback
`migrate()` accepts v1, v2, v3 and always returns v3 in memory; `validateSave` accepts v3. **Rollback safety:** release N-1 (a small **tolerant-reader** patch shipped and observed **before** the v3 release) must accept `v:3` records and ignore `journal`, `earned`, `legacy` without error, because the current `validateSave` rejects unknown keys (`checkTree` L425-498) and would make every migrated customer look like a "bad save" after a rollback. The server stores the v3 record; it never down-converts. Old browser tabs sending v2 are upgraded on write and keep working for 30 days (cookie lifetime).

## 19. Shared-device isolation

```ts
// src/passport/account-scope.ts (NEW)
export const scope = { tag: null as string|null, epoch: 0 };            // epoch bumps on every sign-out/switch; fetch callbacks capture it
export const scopedKey = (base: string, tag = scope.tag) => `pp.${tag ?? "anon"}.${base}`; // pp.<ownerTag>.save.v1, pp.anon.draft.v1 ...
export async function enterAccount(tag: string) { if (scope.tag && scope.tag !== tag) await purgeScope(scope.tag); scope.tag = tag; scope.epoch++; broadcast({t:"switch",tag}); }
export async function leaveAccount(opts: {discardUnsynced:boolean}) { scope.epoch++; abortAllInflight(); clearMemoryStores(); revokeObjectUrls(); await purgeScope(scope.tag); scope.tag = null; broadcast({t:"signout"}); }
```
Rules:
1. **Identify before display:** every private route is wrapped in `AuthGate`: it renders a neutral skeleton until `GET /api/session` returns `owner` (`ownerTagFor`, `session.ts` L123-126) and `scope.tag === owner`. No private component reads storage before that.
2. **Storage partition:** the CUSTOMER_LOCAL_KEYS list (`device-owner.ts` L22-35: `pp.save.v1`, `pp.plans.v1`, `pp.revealed.v1`, `pp.mystery-saved.v1`, packing keys, push id, flags) is re-keyed under `pp.<ownerTag>.`; anonymous visitor data lives under `pp.anon.`; the existing anonymous preference keys stay unscoped (`ANONYMOUS_PREFERENCE_KEYS` L44-49). First sign-in on a device adopts `pp.anon.save` **once** into the first account (existing "claimed" behaviour) then clears it; a second account never inherits it.
3. **Sign-out sequence:** (a) if unsynced changes exist, ask: "Sync first" (online) / "Sign out and discard unsynced changes" (the choice is explicit; no silent transfer to anyone); (b) `POST /api/session/signout` (retry rules in `premium-client.ts` L139-168 kept); (c) cancel pending sync (`epoch++`, abort controllers, drop debounce timers); (d) clear in-memory Save and premium library, revoke every private object URL (keepsake previews), clear the keepsake editor state; (e) remove all `pp.<tag>.*`; (f) `location.replace("/")`.
4. **Account switch:** a login whose `owner` differs from `scope.tag` runs `purgeScope(old)` **before** any render; responses are applied only if `captured.epoch === scope.epoch && response.owner === scope.tag` (stale response from account A arriving after B signed in is dropped); `putProgress` bodies are built from the current scope's store only; an outbox is per tag and uploads only under a session with the same tag.
5. **Browser Back / bfcache:** private routes (`/passport`, `/memories`, `/discover` paid view, `/collections/mine/*`) send `Cache-Control: no-store` on the HTML (route headers in `start.ts`/Nitro route rules) and handle `pageshow` with `event.persisted` by re-running `AuthGate`; after sign-out the history entry is replaced.
6. **Multi-tab:** `BroadcastChannel("pp-auth")` plus a `storage` event listener on `pp.owner.v1`; any tab receiving `signout`/`switch` runs the same purge and redirects. Not dependent on component unmount.
7. **Expired session (401):** UI hides private content immediately; scoped data stays under its tag, unreadable by the app until a login with the same tag (then synced) or purged at once if a different tag logs in. Offline with an unvalidated session: show the sign-in screen unless `pp.owner.v1` matches and the last server validation was < 24 h ago (conservative default; otherwise isolation cannot be proven).
8. Stated limit: anyone with developer-tools access to an unlocked device can read localStorage between a session expiry and the next purge; downloaded files stay under the user's control; the site cannot delete them.
Tests: 31 "Data isolation".

## 20. Legacy equivalence comparison (12 proposed equivalents)

Method and depth (honest): legacy text read in full for all 12 (`content/adventures` and `private-content/premium`, objective, completion, every step, variations, supplies, limits); successor read at **synopsis, section D step headings, section G ending and edition list** depth (full successor edition text not re-read per pair: budget mode). Verdicts are **proposals**; the default in code is `approved:false` for all 12, and a credit is granted only when an entry in `legacy-equivalence.json` has `approved:true` **and** the owner has signed it. Fail closed: no entry means no shared credit.

| Legacy -> successor | Central experience | Mechanics / owner and dog roles | Prerequisites and safety | Completion meaning | Proposed verdict |
|---|---|---|---|---|---|
| adv-n8u3j5 Living Room Campout -> A29 | evening camp at home, toy hunt first | same shape; legacy draped blanket over chairs, lantern, two campsites; successor flat bed and blanket, nothing draped, no lantern (safety corrections) | same indoor, non-slip floor | calm time at the chosen camp vs evening ends when the dog does | **Equivalent** |
| adv-q6v2s9 Secret Detective Agency -> A19 Nosework Night | owner hides a toy, dog scent-searches | legacy drag-trail with sock and case-file framing; successor three-level hide-and-find | household items, no climbing | dog finds the item | **Equivalent** (framing differs, activity the same) |
| adv-w9n5t6 Tourists in Our Own Town -> A10 | three stops near home, dog sniffs, owner as tourist | legacy: photos and a written postcard; successor: feature stop, dog stop, shared stop, no recording | short walk, outdoor | legacy needs 2 to 3 stops plus postcard; successor ends at home | **Equivalent** (the postcard is an optional memory in the new product) |
| adv-2t8c7d The Tugboat Adventure -> A21 Tug Together | tug with start/stop and trade | legacy adds harbor set, manifest and customs search; successor pauses/swap focus; legacy adult-only | needs a dog who already tugs gently | tug crossings (+ search) vs a short tug session | **Equivalent** for the tug core; the customs search is dropped (credit only the tug) |
| adv-5b5d2u The Best Day, Reimagined -> A40 | remix a lifelong favorite gently | same: name the heart, turn pace/ground down, do it, rest | senior focus in both | enjoy the rebuilt version | **Equivalent** |
| adv-5h3n8z Lunch With a View -> A06 Scenic Lunch Date | lunch outing at a lookout | legacy builds on a stuffed chew ritual (H5 held component) and a walk; successor chooses a destination, one activity, lunch | chew removed, destination logic broader | reaching the lookout and the chew vs lunch at a checked place | **Insufficient evidence** (central chew ritual removed; needs a full edition read) |
| adv-d29326 The Missing Human Mystery -> A23 Hide and Seek | owner hides, dog finds by scent/sound | same | household, supervised | dog follows/finds | **Equivalent** |
| adv-k4b8h5 The Bookshop & Biscuit Date -> A05 Little Shopping Date | outing around books/shops | legacy: nose-led walk between 2 to 3 book spots, choose a book, Bookmark Find, read a page; successor: one dog-welcoming venue visit | venue-dependent | find a book and read beside dog vs visit and leave | **Not equivalent** (different mechanics) |
| adv-k8s4n1 Saturday Morning Mystery -> A07 Mystery Afternoon | draw a surprise from a jar | legacy: one outing slip with a dog veto; successor: two draws (dog activity + shared stop) from authored lists | outdoor vs either | outing done vs first surprise done | **Insufficient evidence** (needs list-by-list read) |
| adv-m9f2d7 The Field Is Ours -> A13 A Field of Our Own | visit a secure private field, let the dog lead | same Silent Visit idea; successor adds optional games | fenced field | exploration ends when dog is ready | **Equivalent** |
| adv-p2q6w9 Gotcha Day Expedition -> A51 A Day for Them | celebration day for the dog | legacy fixed three stops incl. a **New Thing** and a Welcome Hunt; successor deliberately uses established favorites only | different safety posture | legacy includes new experience and note | **Not equivalent** |
| adv-r7m4dz Garden Window Safari -> A39 Adventure Comes to You | window/doorway watching; dog chooses | legacy: bird feeder, scent trail, tally; successor edition `window-view` is similar, core is broader (bedside, object discovery) | puppy vs window | settle in the hide | **Insufficient evidence** at core level; edition-level only: a legacy completion may credit A39 **only** if the owner approves the `window-view` edition as the mapped target (`mapTo: {core, edition}`) |

Result: Equivalent 7 (A29, A19, A10, A21, A40, A23, A13), Insufficient 3 (A06, A07, A39), Not equivalent 2 (A05, A51). Only entries with `approved:true` ever alias. 3 of the 12 are legacy-free adventures (n8u3j5, q6v2s9, w9n5t6), 9 are premium.
Data contract:
```ts
// src/library/legacy-equivalence.json  (committed; owner-signed; default approved:false)
[{ legacyId:"adv-n8u3j5", mapTo:{ core:"lib-living-room-campout", edition?:"..." }, verdict:"equivalent", approved:false, reviewedBy:"", reviewedOn:"" }]
```
The 52 incorporated and 53 legacy-only ids have no `mapTo`: they keep their own id and never credit a successor. The six replacement cores (A17, A22, A37, A43, A47, A54) have no legacy mapping.

Legacy visibility: `legacy-registry.json` records for each of the 117 ids: `lane` (`free`|`premium`), `visibility` (`openable` | `restricted`), `restrictionReason` (the library's flagged H-codes: 8 ids flagged H10 direct water contact, others SD3/flame/string: the library lists them as "flags for correction", not an audit). Rule: **restricted** cards (H5 stuffed chew, H7, H8, H10, flame/lantern, string props, as flagged in library section 9) are not served in the premium lane: the card shows its history ("You enjoyed this on <date>"), earned stamps, memory and a plain restriction notice; no instruction text. Cards flagged only for SD3 (fabric swallow) or "none" stay openable until the content team publishes corrected text. Which flags withdraw a card is an **owner-confirmable list** (`legacy-restrictions.yml`); default = withdraw H1 to H10 hits, keep SD3-only. The legacy lane never appears in recommendations for new customers.

## 21. Reward preservation

### 21.1 Actual derivation (F8) and its fate
| Reward | How earned today (CODE `progress.ts` L760-787, `content/stamps.yml`) | In the new library |
|---|---|---|
| 9 adventure-associated stamps (first-adventure, cozy-companion, trail-blazer, city-explorer, playtime-champion, road-tripper, night-owl, sunshine-seeker, seasonal-explorer) | any completed card whose `stamps` lists the slug | mapped by `stamp_map` for all 9 (counts: 6, 19, 11, 10, 25, 5, 4, 8, 1) |
| beach-explorer | cards listing it: only `adv-3w1m4a`, `adv-m6s4a1` (both flagged H10 water contact in library section 9) | **no core maps it; both legacy cards are withdrawn.** Unearnable by anyone from now on. Kept for holders (snapshot). Hidden from the stamp wall for everyone else: not a compulsory collectible. Water/H10 content is not restored |
| memory-maker | automatic: a memory note on 3 distinct **completed** adventures (`MEMORY_MAKER_COUNT=3`, L744, L774-777); not card-associated | reachable, unchanged; counted over `journal` entries of kind `memory` with non-empty text, distinct canonical ids |
| adventure-legend | automatic: **every** `ALL_MILESTONES` threshold **including 75** and >=1 Collection Complete (`th.length === ALL_MILESTONES.length`, L777-783) | with a 52-core library the 75 threshold is unreachable, so the rule as coded **can never fire for new progress**. Resolution: the stamp's own text is "Reach all the achievement milestones. Awarded automatically." (`stamps.yml`): define "all" as **every threshold of the current ladder (1, 5, 10, 20, 30, 40, 50) and >=1 Collection Complete**. This is a reading of the existing rule, not a new condition; flagged for owner confirmation |
| Milestones | `[1,5,10,20,30,50,75]` capped to library size (`thresholds`) | `[1,5,10,20,30,40,50]`; 75 "Passport Master" retired (kept in snapshot if ever earned) |
| Collection Complete | curated collection, >=3 cards, all completed, judged on **current** membership (L769-771) | per new collection over **visible available cores** (8, 9, 9, 9, 6, 6, 5); 25 legacy collections preserved by snapshot only |
So of the 12 stamps, 11 are earnable (9 mapped + memory-maker + adventure-legend as redefined) and 1 (beach-explorer) is legacy-held only. This resolves the library's "unreconciled" note.

### 21.2 Grandfathering mechanism (additive, no recomputation against a changed catalogue)
```ts
interface EarnedSnapshot { v:1; stamps: Record<StampSlug, number>; milestones: Record<string /*"1".."75"*/, number>; collections: Record<string /*legacy or new slug*/, number>;
  computedAt:number; legacyLibrary: "117@565227a" }
// forward earned = union(snapshot, derive(currentSave, currentRelease))   // never removes; merge = key union with min(at)
function buildSnapshot(saveV2: SaveV2, legacyLib /* the 117-card registry incl. stamps+collections */): EarnedSnapshot
```
Computed once, **on the client at first v3 load and again on the server at first v3 write** (both use the same pure function over the same frozen `legacy-registry.json`, so results agree; union merge makes duplicates harmless). Derivation uses the registry's frozen `stamps[]` and `collections[]` for every legacy id, so withdrawing a legacy card never drops credit (fixes F8: `known` now includes legacy ids).
**Counting rule for forward unique credit:** `uniqueCount = |canonical(done)|` where canonical(id) = `mapTo` target if an approved equivalence exists, else the id itself; legacy-only completions count as their own identity (they were real completions). Repeats and editions never add. Milestones are compared against this count and unioned into the snapshot; they never decrease. Not lowered or raised per profile; optional; never shown as mandatory; unreachable ones are not shown.
**Idempotency/failure:** `legacy.appliedMap` marks completion; re-running yields the same object (pure function, key-union merge). On failure (exception) the snapshot is simply absent and derivation continues over the registry (still correct); nothing is written partially because Save writes are whole-record CAS.
Synthetic fixtures (committed, no customer data): `fixtures/save-v2/*.json` (free user with revealed starter; paid with 3 equivalents completed; paid with a retired water-card completion and beach-explorer; collection-complete on a legacy collection; memories on 3 legacy cards) with expected `earned` outputs in tests (31).

## 22. Keepsake storage behaviour (resolves Memories screen)

Existing (F16): photo chosen with `accept="image/*"`; `PhotoError("too-large")` above 20 MB, `"not-image"` unless `file.type` starts with `image/`; decode upright and downscale to 2,400 px long edge; canvas render with 10 families / 117 themes / 3 formats; export a **fresh PNG blob**, saved through a short-lived object URL (`download.ts` L5-13) or the Web Share API; nothing is written to storage or sent anywhere (AGENTS.md rule, `Keepsake.tsx` file input at L333-343).
Resolved behaviour:
1. **No image persists.** The Memories screen must not imply a gallery. A created keepsake is only an **in-session preview and a downloaded file**. After download the site holds nothing.
2. `JournalEntry.keepsake = { family, theme, at }` is a synced **marker** saying "a keepsake was made"; it carries no pixels, no filename, no data URL. Display: neutral placeholder tile (family icon + "Keepsake made <date>. Download it again by creating a new one on this device") `[P4 copy]`; never a broken image; never "saved online".
3. The Memories line "Your written memories sync with your Passport. Photos and keepsake images aren't backed up online. Download the ones you'd like to keep." is accurate as written (Prompt 07 section 22).
4. "Download a locally available keepsake where supported" in the Prompt 07 action list has **no implementation basis**: there is no local keepsake store. Phase 6 shows "Create a keepsake" only (decision outside the prompt, deviation recorded).
5. Templates: reuse `KEEPSAKE_FAMILIES` and `THEME_REGISTRY`; `keepsake.theme === null` resolves to `THEME_REGISTRY[family][0]` (7 null themes: A04, A08, A25, A28, A39, A47, A49); a theme not in the registry fails the build (6.3 stage 10); at runtime an unknown theme falls back to the family default and records nothing. Creation requires `entitled`; free visitors keep the static examples (`KeepsakeUnlock`).
6. Accessibility: file input has a label; errors in a live region with the four states (unsupported file, unreadable image, oversized, export failure); the preview canvas has an `aria-label` describing the keepsake text.
7. No upload, no AI, no external processor; analytics event carries `family` only (24).

## 23. Sitter sharing

Release implementation: **copy-instructions only** (no link, no server state, no token, no revocation, no expiry to manage). Revocable links are rejected as disproportionate: they would add a public unauthenticated read path to premium text, a token table, a revocation UI and abuse handling, all against the "no elaborate link-management service" rule.
```ts
// src/passport/sitter-summary.ts (pure, client-side, from the premium edition already in memory)
function sitterSummary(core, edition, profile, owner, opts:{includeDogName:boolean}): string  // plain text <= 3,500 chars
```
Shown only when: entitlement active, `edition.sitterOk === true`, and the edition is Eligible/confirmed for this profile. Contents in order: title (+ edition label); "Before you start" (materials from `edition.materials`); numbered steps (the resolved sequence, with `{dog}` replaced by the name if `includeDogName` else "the dog", `{reward}` by the owner's approved reward if any `motivators` intersect `edition.rewards`, else "their usual reward"); owner-established restrictions (only facts set to incompatible/yes: dietary, chewing, guarding, health, noise, crowds, as one plain line each); supervision line (edition `supervision`); stop conditions (section F verbatim); one-line disclaimer from the approved text. **Excluded:** account email, customer id, any profile fact not relevant to the activity, memories, purchase info, other adventures. Mechanism: `navigator.clipboard.writeText`, fallback to a selected `<textarea>` for browsers without permission; success is an `aria-live` "Copied". Event `sitter_instructions_copied {core}` only. No separate sitter account or printable. A49 "The Sitter's Favorite" is the one core written for this and is `caregiverOk` by design.

## 24. Analytics

Principles: reuse `src/passport/events.ts` and GA4 through `gtag`, consent-gated (`site.ga4MeasurementId`, `analyticsAllowed()` in `consent.ts`); **no server relay of marketing events** (bypassing consent is forbidden); properties pass the existing `FIELD` regex (slug-like, <=40 chars, no free text).

| Conceptual event | Existing/new GA4 event | Observable? | Notes |
|---|---|---|---|
| Landing visit | GA4 `page_view` + utm in `pp_campaign` (consent) | Yes (consenting visitors only) | not all traffic is measured |
| Quiz started | `pp_intro_started` (kept name) | Yes | |
| Quiz completed | `pp_intro_personalized` | Yes | props: `skipped` count bucket, not answers |
| Preview revealed | `pp_intro_recommended` + `core` (public slug) | Yes | |
| Another preview | `pp_intro_replaced` | Yes | |
| Public adventure viewed | `pp_preview_viewed` | Yes | |
| Purchase CTA clicked | `pp_purchase_cta_clicked` + `source`, `quiz_assisted:boolean`, utm | Yes (click) | |
| Checkout initiated | `pp_checkout_handoff` | **Only the outbound click**; not "checkout loaded" or "paid" (existing comment, `events.ts`) | dedupe 2 s |
| **Purchase verified** | **not a client event** | **No** from the browser. Source of truth = Gumroad Sales export (dashboard CSV) reconciled with the server's activation counts | `pp_purchase_confirmed` is renamed in docs to **first access** and fires on first activation (`reason==="activated"`); it is a product-usage event, never revenue |
| Refund verified | not a client event | Gumroad export / `refunded` count from the ops report | |
| First authenticated access | `pp_purchase_confirmed` (semantics clarified) | Yes (consenting) | complimentary and test orders are included here, so **do not** use it as paid acquisition |
| Adventure saved / completed | `pp_adventure_saved`, `pp_adventure_completed` | Yes | |
| Written memory created | NEW `pp_memory_created` (no text, no length) | Yes | |
| Keepsake downloaded | `pp_keepsake_downloaded` + `family` | Yes (the download action; the image is never read) | |
| Also NEW | `pp_signin_link_requested`, `pp_signin_link_redeemed`, `pp_sitter_instructions_copied`, `pp_draft_restored`, `pp_quiz_step_completed {step}` | Yes | |
Banned in properties: email, dog/owner name, memory text, medical/dietary detail, tokens, license keys, photos, sensitive answers, customer or purchase ids. Deduplication: events are per-interaction; paid counts are not derived from events at all.
**Operational records needed for entitlement and accounting (not marketing):** `customer.entitlement {purchaseRefHash, status, createdAt, lastVerifiedAt, kind}`, where `kind` = `paid | complimentary | unknown` is derived from `purchase.price` in the verify response (0 means complimentary) and `unknown` when the field is absent. The aggregate **ops report** (`scripts/ops-report.mjs`, owner-run with Netlify credentials, output counts only, no email/ids) prints per-day activations by kind, refunds/disputes/revocations, and stale verifications; the owner drops the report into Google Drive for Cowork. Cowork never receives profiles, memories, restrictions or customer ids (aggregate data suffices; Phase 8 `[P8]`).
Reconciliation: weekly compare `Gumroad sales export (paid, non-test)` against `ops-report activations (kind=paid)`; a mismatch is investigated, not auto-corrected. Attribution limits (stated): cross-domain gaps to Gumroad, declined consent, ad blockers and device changes lose attribution; no customer-level tracking is attempted.

## 25. Affiliate and referral attribution

| Question | Answer |
|---|---|
| What the provider does (OFFICIAL, partly) | Affiliates are Gumroad-side objects; an affiliate link plus `?offer_code=<code>` is the documented way to combine an affiliate with a discount (Gumroad affiliate help article, snippet only; page text not retrievable). Gumroad sets its own attribution cookie when a visitor opens the affiliate link; the reported last-click window of 30 days comes from a Mintlify-hosted Gumroad doc page (secondary). Commission basis after discount, partial refunds and whether a $0 order earns commission: **UNVERIFIED** |
| What the site must not do | fabricate affiliate ids or URL shapes; wrap or redirect checkout through an unsupported URL; overwrite a visitor's attribution with the plain product link when a partner link applies |
| Practical method (one) | `content/partners.yml` (NEW, public, no secrets): `{ slug, label, gumroadUrl }` where `gumroadUrl` is exactly the link the owner copies from Gumroad's affiliate dashboard (host-validated: `https` and `gumroad.com`/`*.gumroad.com`/`gum.co`, same validator as `src/config/checkout.ts`). A visitor arriving at the site with `?ref=<slug>` (allow-listed) gets `pp.ref.v1 {slug, at}` (functional storage, 30 days, no consent needed because it only selects an outbound link and is not analytics; the **analytics** copy `ref` goes into the draft only with consent). Every purchase CTA then links to that partner's `gumroadUrl` (adding `?offer_code=<code>` only for the audience code the owner supplied in the same file); no `ref` means the plain `checkoutUrl()`. A new `ref` replaces an older one only if the older one is expired or absent (first-eligible wins within the window, matching "do not overwrite an existing eligible referral") |
| 15% audience discount | applied by Gumroad at checkout via the offer code; the site **never calculates or displays a discounted price** unless the page is a verified partner page where the owner states the exact price (Prompt 07 section 13); otherwise "your eligible discount is applied at checkout" |
| 30% commission | calculated and paid by Gumroad under its affiliate rules (verify base: UNVERIFIED); the site stores nothing about commissions. Reporting for partners = Gumroad affiliate dashboard |
| Verification (Phase 7) | one authorized test purchase through a real partner link by a controlled recipient; confirm affiliate shown in Gumroad Sales, discount applied, commission amount |
| Limits | privacy browsers and cross-site cookie rules may drop Gumroad's cookie; an affiliate who links straight to Gumroad (not through the site) bypasses all of this and is the most reliable path |
No affiliate administration software, no partner agreement logic (Phase 7/8).

## 26. SEO reconciliation

Kept: all canonical routes, collection slugs (`/collections/<slug>`: the 25 legacy slugs stay live; the **7 new collections keep or alias to existing slugs** where one exists; unmatched legacy slugs 301 to the closest new collection page, **never** 410; mapping in `content/collections-map.yml`), Journal articles, the sitemap generator (`sitemap-entries.ts`), 410 rules for retired URLs, canonical host redirect, JSON-LD and canonical tags. The Search Console maintenance is complete; **no indexing requests, no sitemap resubmission** are part of this plan.
Required changes: sitemap adds nothing for adventures (no per-adventure URLs, none planned); `/previews` stays the single public teaser surface and is server-rendered from `public-projection.json` (no premium text; keep `noindex` on private routes); `/memories` is `noindex` (paid); `/restore-access` is `noindex` and `no-referrer`; structured data on `/unlock` keeps price $19.99 and drops count claims; no JSON-LD may state a count unless generated from `availableCores`.
**Release-time claim reconciliation checklist (exact locations, grep-derived 2026-12-02):**
| Claim | Locations to change | Replacement rule |
|---|---|---|
| "100+/over 100/over a hundred adventures", `LIBRARY_CLAIM_MIN=100` | `src/config/brand.ts` L7-9; `src/routes/unlock.tsx` L44, L143; `src/components/site/faq-content.ts` L25, L64, L252; `src/config/commercial.ts` (6 hits); `src/routes/index.tsx` (5); `src/components/passport/purchase-copy.ts`; `src/components/site/{about-content.ts, CompareTable.tsx, PurchasePrompt.tsx, ProductDemo.tsx, PassportNote.tsx, ReturningHome.tsx}`; `src/components/collections/{stats.ts, CollectionsLanding.tsx, CollectionDetail.tsx, WorldPage.tsx}`; `src/components/passport/{collections-shared.tsx, Shortcuts.tsx}`; `src/config/site.ts`; `src/routes/faq.tsx`; `src/passport/{content.ts, preview-view.ts, journal-context.ts}`; **Journal**: `content/journal/new-year-dog-adventure-bucket-list.md` L25, `content/journal/christmas-activities-with-your-dog.md` L25, `content/journal/things-to-do-with-your-dog-at-home.md`; Gumroad product text; Pinterest pin 027 (external, not edited here) | one generated `AVAILABLE_CLAIM` constant ("50+ adventures" only if `availableCores >= 50`, never "54"); `brand-copy.test.ts` re-pointed |
| "117 adventures", "25 collections" | same files via `collections.length`, `LIBRARY_CLAIM`, previews `total`/`collections` | derive from release: seven collections |
| "free adventure", "one free", "complete free first adventure", free keepsake/stamp | `src/passport/starter.ts` (5), `src/components/passport/FreeStarter.tsx` (3), `src/routes/index.tsx`, `src/design/quiz-v12.css`, `src/components/passport/RestoreAccessCallout.tsx`, `src/passport/progress.ts` starter comments | replace with preview-only copy; keep `starter` data for legacy users (16.3) |
| Old purchase access wording ("paste the key", "Gumroad receipt has the code") | `src/config/commercial.ts` `PURCHASE_CODE_NOTE`, `PURCHASE_DELIVERY_LINE`, `src/routes/{welcome,restore-access,unlock}.tsx`, `docs/GUMROAD-SETUP.md` content-page text, Gumroad receipt message and content page | Tier A/B wording (14.2); the Gumroad-side text is changed only with owner authorization |
| Previous library screenshots | `public/demo`, `public/examples`, `public/share`, OG images (do not show held or retired cards) | audit by filename list in Phase 7; none edited here |
Tests: `claims.test.ts` greps `src`, `content`, `public` for banned phrases ("over 100", "100+", "117", "54 adventures", "free adventure", "ball pit" outside A22 preview rules).


---

## 27. Security threat model

| # | Threat | Entry point | Existing mitigation (CODE) | Required mitigation | Verification test |
|---|---|---|---|---|---|
| T1 | Unauthorized premium-content access | `GET /api/library` (was `/api/premium/adventures`), client bundle, repo | session + active entitlement checked server-side (`api.ts` L453-458); library in memory only; leak scanner | release-status filter; extend `check-leaks.mjs` to `lib-` fragments; held content never in premium JSON; source maps off; SW never caches `/api` | `leak-scan`, `library-projection.test`, unauthenticated GET = 401, refunded = 403 |
| T2 | Forged purchase notification | any webhook | **none exists** | none built (no Ping/webhook endpoint); entitlement only from outbound verify calls | route-inventory test: no route accepts provider callbacks |
| T3 | Invalid/refunded/wrong-product purchase | `access`, Tier B | provider status mapping, product id in request, 24 h recheck | Tier B re-checks `product_id`, refund/dispute/disabled flags | provider contract tests (mock) + Phase 7 real |
| T4 | Account enumeration | `/api/access/email/request`, activate | restore returns reasons only for key flows | constant 202, padded latency, no "sent/not sent" signal, same cooldown UI | timing/body equality test across 5 cases |
| T5 | Token theft (mail scanners, referrer, logs, analytics) | magic link | n/a | fragment token, POST redemption, `no-referrer`, tokens hashed at rest, never logged, no third-party resources on the page | scanner-GET test consumes nothing; log-scan test |
| T6 | Token replay / double redeem | `/redeem` | n/a | CAS `issued -> used`, 15 min expiry, indistinguishable errors | concurrent-redeem test: one 200, rest `link_invalid` |
| T7 | Cross-account data leakage (server) | any authed route | customer id only from cookie; body ids ignored | email-to-customer `onlyIfNew`, rotate sid, revoke old session | cross-customer fuzz tests |
| T8 | Cross-account leakage (device) | localStorage, bfcache, tabs | owner-tag pauses merge (F12) | scoped storage, purge, epoch guard, BroadcastChannel, no-store HTML | isolation suite (31) |
| T9 | CSRF | state-changing API | Origin + `x-pp-csrf` | login endpoints: Origin + rate limits; no GET mutation | bad_origin/bad_csrf tests incl. new routes |
| T10 | XSS | memory text, names, library text | React escaping; Markdown safety tests | all new text rendered as text; library text through the existing safe renderer only; CSP is Report-Only today (`netlify.toml` comment) -> keep, review reports | `markdown-safety`, injection fixtures in names/memories |
| T11 | Malicious redirect | link/redirect parameters | n/a | no redirect parameter exists; origin allow-list for link host | link-host test with spoofed `Host`/`Origin` |
| T12 | Public cache leakage | CDN, SW, HTTP cache | `no-store` on `/api/*`; SW excludes `/api` | `no-store` on private HTML; catalog route cookie-independent; test headers on every route | header matrix test |
| T13 | Input injection / oversize | JSON bodies | `readBody` 64 KB, zod/strict `validateSave`, match body 4 KB | strict zod for all new bodies, email <=254, token charset check | fuzz and size tests |
| T14 | Rate-limit abuse / email bombing | request route | in-memory per-IP (not global) | durable per-email, per-IP, global daily counters in Blobs (CAS); 80/day cap; cooldown | counter tests with fake clock; two-instance simulation |
| T15 | Duplicate transactions | activate/redeem | purchase hash lookup, `kv.create onlyIfNew` | same for Tier B; idempotency key to mailer | duplicate activation test |
| T16 | Unauthorized customer record access | Blobs | store names per deploy context, strong reads | previews cannot reach production stores (kept); mailer disabled outside production | context-matrix test |
| T17 | Secret exposure | env, logs, repo | `MIN_SECRET_LENGTH`, no secrets in `VITE_`, `gumroad-wiring.test` | new secrets server-only; log whitelist; repo secret scan in CI | wiring test extended |
| T18 | Affiliate attribution manipulation | `?ref=` | n/a | allow-list slugs, host-validated URLs from file only, no client-built URLs | partner-link validator tests |
| T19 | Fabricated legacy-free claim | `/api/legacy/free/open` | n/a | 17-id allow-list, rate limit, documented non-binding | allow-list + rate tests |
| T20 | Library poisoning via build | ingestion | zod at build | fail-closed generator, identity ledger, drift test | ingestion negative tests |

## 28. Operating costs

All prices OFFICIAL 2026-12-02 unless marked. Netlify: Free $0 (300 credits, hard stop), Personal $9 (1,000), Pro $20 (3,000); web requests 2 credits per 10,000; compute 10 credits per GB-hour; bandwidth 20 credits per GB; **production deploy 15 credits** (`docs/OPERATING-COSTS.md` read earlier from Netlify docs; Blobs pricing not stated on the pricing page: **UNVERIFIED**, assumed within credits). Resend: free 3,000/month and 100/day; Pro $20 for 50,000. Gumroad: 10% + $0.50 per direct sale plus card processing (existing `GUMROAD-SETUP.md`, help article 66; **not re-verified**, official help text unavailable; card processing percentage not stated, excluded).

Assumptions (all stated; replace with real usage): 2% visitor-to-purchase conversion (visitors = N/0.02); 40 requests and 1.5 MB per public visit; paying customers accumulate for 12 months with no churn (worst case for returning load); 25% of customers active monthly, 6 sessions each, 21 requests per session (6 API + 15 page/asset), library fetched once per session at 143 KB gzipped (measured for the 100-card library; the new library with 190 editions will be larger, plan for 2x); 150 ms at 1 GB per function call; 8 production deploys/month; email: 1.5 link emails per new customer, 0.3 per active customer per month.

| Scenario (new paying customers/month) | Customers after 12 months | Active/month | Public visitors | Web requests | Bandwidth | Netlify credits/month (est.) | Link emails/month | New fixed cost |
|---|---|---|---|---|---|---|---|---|
| 20 | 240 | 60 | 1,000 | 48 k | 1.7 GB | about 166 (34 bandwidth, 10 requests, 3 compute, 120 deploys) | 48 | **$0** |
| 50 | 600 | 150 | 2,500 | 119 k | 4.2 GB | about 235 | 120 | **$0** |
| 100 | 1,200 | 300 | 5,000 | 238 k | 8.5 GB | about 350 (over the 300 Free limit) | 240 | $0 email; Netlify Personal $9 (existing plan **UNVERIFIED**) |
| **Returning-only** (1,200 customers, no new sales, no deploys) | 1,200 | 300 | 0 | 38 k | 1.2 GB | about 35 | 90 | $0 (fits Free) |
Reading: hosting cost is dominated by **public image bandwidth and deploys**, not by customers. Email stays under 3,000/month and under 100/day by two orders of magnitude; the global 80/day cap is a safety rail, not a constraint. The long-tail cost of an owned customer is about $0.03/month in credits (35 credits across 1,200 customers, at most $0.23 if credits were bought at Pro rates).
Per-sale economics (Gumroad fee only, before card processing): $19.99 direct = $2.50 fee, $17.49 net. 15% audience price $16.99 = $2.20 fee, $14.79. With a 30% affiliate on the discounted price (basis assumed list-price-before-fees, **UNVERIFIED**) = $5.10 commission, $9.69 net. Complimentary orders: $0 revenue; whether Gumroad charges any fee on a $0 order is **UNVERIFIED**.
Classification: **fixed** (none new; existing Netlify plan and domain are sunk); **variable** (Netlify credits, Resend overage beyond 3,000, Gumroad fees); **incremental new** ($0 at modelled volume; a new sending subdomain DNS record is free); **potential future** (Resend Pro $20/month only above about 90 emails/day sustained; Netlify Personal $9; Postmark/SES as alternates). Any new spend needs owner approval. Reproduce with `node scripts/cost-model.mjs` after replacing its constants.

## 29. Transferability

| Item | Requirement for a buyer | Note |
|---|---|---|
| Accounts | Gumroad seller account (product, offer codes, affiliates, payouts), Netlify site/team, domain registrar/DNS, GitHub repo, Resend account, Google (Analytics, Search Console, Drive) | **Do not assume transfer**: Gumroad account/product transfer terms, affiliate agreement assignability and payout setup are **UNVERIFIED** (help text unavailable); Phase 7 verifies with Gumroad support before listing |
| Secrets (names) | `SESSION_SECRET`, `PP_DATA_KEY`, `GUMROAD_PRODUCT_ID`, `RESEND_API_KEY`, `MAIL_FROM`, optional `GUMROAD_SALES_TOKEN`, `PP_EMAIL_FIRST_ACCESS` | `PP_DATA_KEY` must **move unchanged** (purchase hashes, sealed license codes depend on it); `SESSION_SECRET` may rotate (signs everyone out) |
| Domain/email | verified sending subdomain, SPF/DKIM/DMARC records at the buyer's registrar | |
| Deployment | `netlify.toml` (`NITRO_PRESET=netlify`, Node 22), build `npm run build` + `npm run library:check` | |
| Storage | Netlify Blobs stores `customers-production`, `premium-production`; no export tool exists today: add `scripts/ops-export.mjs` (customer records minus sealed fields on request, for backup) | backups: weekly encrypted export owner-run; recovery = import script; Blobs has no native backup stated (UNVERIFIED) |
| Content update | edit the library source, `npm run library:build`, commit, deploy; ledger prevents id removal | no AI account needed |
| Buyer handover | runbook (`OPERATIONS.md`, `TRANSFER-INVENTORY.md` updated), data-protection notice (customers' emails are personal data: privacy policy must state email storage; a buyer takes over as controller) | |
| Dependencies on owner's AI | none at runtime; Phase 8 Cowork is a separate operating layer and not required to run the product | |

## 30. File-level implementation sequence (Phase 6)

Dependency graph: **WS1 -> (WS2, WS3 in parallel) -> WS4 -> WS5 -> WS6 -> WS7**; WS6 analytics/claims can start after WS1 types exist. Shared modules with a single owner: `src/passport/progress.ts` (WS4 owns; WS3 requests changes through typed exports only), `src/server/passport/api.ts` (WS2 owns; WS1 adds routes only after WS2 merges), `src/passport/engine.ts` (WS3), `src/passport/profile.ts` + `quiz.ts` (WS3), `src/config/*` (WS6 last). Contracts frozen at start: `src/library/schema-v3.ts`, `SaveV3` types, API contracts (Appendix B) -- agreed in a Phase 6 "WS0" 1-day type commit.

| WS | Tasks and files | Depends on | Parallel-safe boundary | Done when |
|---|---|---|---|---|
| **WS1 Foundation and content** | create `src/library/{schema-v3,release,public-projection}.ts`, `scripts/library/{ingest,verify}.mjs`, `private-content/library/*` (synthetic fixtures first), `legacy-registry.json`, `legacy-equivalence.json` (all `approved:false`), `equipment-map.yml`, `clarify-map.yml`, `held-components.yml`, `identity-ledger.json`; collections map; `package.json` scripts `library:build/check`; extend `check-leaks.mjs`; tests 31 content group | WS0 types | only new files plus `package.json` and `check-leaks.mjs` | all content tests pass on fixtures and on the real source locally |
| **WS2 Identity and entitlement** | `src/server/passport/{email-access,mailer}.ts`; `provider.ts` `lookupByEmail`, `kind`; `api.ts` new routes + `amr` + rotation + stale policy; `session.ts` `amr`; `store.ts` `email` field and `email/<hash>` helpers; `config.ts` env types; `src/lib/passport-api.ts` client calls; N-1 tolerant-reader patch (separate earlier PR) | WS0 | server files only (no `src/passport/*`) | auth tests (31) pass with a mock mailer and mock provider |
| **WS3 Profile and recommendation** | `src/passport/{profile,quiz,engine,discovery,clarify-copy}.ts`; `src/server/passport/match.ts`; quiz mapping table as `QUIZ_DEFS`; tests | WS1 types | no edits to `progress.ts` (consumes `SaveV3` types) | eligibility and ranking tests pass; mapping snapshot test |
| **WS4 Sync and migration** | `src/passport/{progress,sync,local-store,device-owner,account-scope,legacy}.ts`; server `store.ts` v3 migrate; `fixtures/save-v2`; isolation logic | WS1, WS2 (owner tag), WS3 types | WS4 alone edits these files | migration idempotence, merge property tests, isolation suite pass |
| **WS5 UI** | routes `index, previews, unlock, welcome, restore-access, discover, passport, collections.*`, NEW `memories.tsx`; components under `src/components/{site,passport,collections}`; keepsake gate unchanged; per Prompt 07 final design `[P4]` | WS2, WS3, WS4 APIs | UI only; no logic changes outside hooks | route matrix (Appendix A) behaviours, a11y checks |
| **WS6 Measurement and reconciliation** | `events.ts`, `analytics` calls, `content/partners.yml`, `src/config/{brand,commercial,site}.ts` claim constants, copy files from 26 checklist, `scripts/ops-report.mjs`, sitemap check, cost controls | WS1 (counts), WS5 (call sites) | config and copy only | `claims.test`, event allow-list tests |
| **WS7 Integration validation** | full suite, local `NITRO_PRESET=netlify` build, `check-leaks`, mocked end-to-end journeys, security checks, preview-environment test only if authorized, Phase 7 handoff packet | all | none | green; handoff doc lists mocked-vs-real status |

Estimated size (planning only, not a commitment): WS1 largest content engineering; WS2 about 800 lines plus tests; WS3 about 700; WS4 about 600; WS5 UI is the bulk.

## 31. Test matrix

Tags: **M** mocked (unit/jsdom/fake KV/fake clock), **L** local integration (real handler + MemoryKV + mock provider, local build), **S** staging (deploy preview with test provider and test mailer), **R** real service (authorized real Gumroad transaction or real email send; **Phase 7 only; not run in Phase 5**). A passing M/L/S result is never evidence of real provider behaviour.

| Group | Test | Level | Notes |
|---|---|---|---|
| Content | duplicate core id rejected; duplicate edition id rejected; invalid metadata rejected; held excluded; pending excluded; public projection contains no premium text/forbidden keys; collection counts follow availability; A22/A20 substitution; A26 unavailable everywhere; theme fallbacks (7 nulls) resolve; excerpt-vs-D overlap; identity ledger blocks id removal; drift test | M/L | against fixtures plus real source locally |
| Eligibility | unknown safety values -> conditional; known restriction -> ineligible; unknown preferences neutral; puppy without clearance; senior with limited mobility; food-restricted; toy/food guarding; chewing; recently adopted unknown vs established; limited budget; no car; no equipment; busy owner; caregiver; skipped quiz (no near-full eligibility); no eligible edition; no incompatible base fallback; edition-level overrides core assumptions | M | re-run representative profiles as real engine tests; **do not** reuse editorial estimates |
| Recommendation | correct edition; preferred activity ranks higher; preference never overrides safety; reasons factual (source defined); stable tie-break across runs; find-another excludes current; saved profile vs today separate; no duplicate unique credit | M | |
| Purchase/auth | valid purchase; invalid; wrong product; duplicate activation; **no webhook route exists**; expired link; used link; scanner GET consumes nothing; invalid token; repeated redeem; generic email response (timing/body); rate limits (email/IP/day); resend cooldown; wrong email; legacy key; complimentary order (Tier B fixture with price 0); refund; dispute; disabled license; provider outage (never grants, 14-day bound); secure redirect (no param); session expiry; sid rotation on switch | M/L | **R**: real license verify, real $0 recipient order, real email delivery/spam placement, Tier B sales lookup |
| Data isolation | A signs out, B signs in, B never sees A; delayed A response after B signs in dropped; A's pending sync not uploaded as B; Back after sign-out shows nothing; multi-tab sign-out; expired session; interrupted sync choice; different browser; cleared data; concurrent updates from two devices | M (jsdom + BroadcastChannel fake) / S for real bfcache | real-browser Back/bfcache check is **S/R** (jsdom cannot prove it) |
| Legacy migration | approved equivalent maps without duplicate credit; unapproved does not; incorporated does not grant; legacy-only history visible; earned stamps/milestones/collections retained; historical free progress handled by 16.4; held legacy stays unavailable; migration repeated yields identical result; v3 tolerant reader (N-1) accepts a v3 record | M | synthetic fixtures only |
| Commercial | direct purchase path; quiz-based path; draft persistence; selected adventure survives; approved discount via offer code link; affiliate link allow-list; complimentary access; paid-sale reporting vs fixture export; refund reporting; no duplicate events; consent behaviour (no GA without consent); no sensitive properties | M/L; **R** for Gumroad-side discount/affiliate/commission, receipt delivery, single-use code |
| Keepsake | supported selection; oversized (>20 MB); invalid file; supported template; missing theme fallback; download; export failure; no network call during render (fetch spy); no storage write; no false sync claim (journal marker has no image) | M |
| Security | threat-model tests T1-T20; header matrix (`no-store`, catalog cacheable); SW cache contents; source maps absent; secret scan; dependency list unchanged except none new | M/L |
| Build | `tsc`, `eslint`, `vitest`, `NITRO_PRESET=netlify build`, `check-leaks` on `dist`, `library:check` | L |

## 32. Rollout and rollback

Principle: the production site stays on commit 565227a behaviour until the owner authorizes release; all work is on a separate branch; production data is not touched until release.
Order (each step needs its own owner authorization where it changes a live system):
1. **Content availability:** final library source committed (owner authorization for the public-repo commit, 6.2); `library:check` green; availability flags confirmed (A22 outcome decides the pool).
2. **N-1 tolerant-reader release** (tiny server+client patch accepting `v:3`, ignoring new keys) deployed and observed. This is the verified rollback target.
3. **Auth configuration:** Resend account + verified sending subdomain + secrets in Netlify (Production scope only; preview uses the test mailer); optional `GUMROAD_SALES_TOKEN`; a staged mail test to controlled addresses.
4. **Payment verification:** Phase 7 real recipient tests (paid, $0 partner, refund, discount, affiliate) on staging data stores first.
5. **UI release (feature flags):** `PP_V3` flag off by default; deploy dark; enable for the owner session; then everyone. Dual-run: API accepts v2 and v3.
6. **Marketing claim changes:** only after (5): generated `AVAILABLE_CLAIM`; Gumroad product text and Pinterest 027 changed by the owner/Cowork afterwards, never before the site matches.
7. **Repository privatization:** Phase 7, after the consultant's final review and Netlify/integration verification (D3); separate owner authorization; does not recall copies.
8. **Real-service verification and commercial launch:** production smoke checks (owner-run, read-only except one controlled recipient), then launch.
Existing customer preservation: no destructive migration; Save v3 is written lazily on first access; legacy lane stays; entitlement records untouched except additive `email`, `kind`.
Environment isolation: production stores only on `CONTEXT=production`; the mailer and the `TestProvider` stay disabled/enabled by context exactly as today.
Rollback: (a) flag `PP_V3` off restores UI; (b) redeploy N-1 (tolerant reader) restores API; v3 Saves remain readable; (c) library rollback = revert the generated files (the identity ledger prevents id loss); (d) email provider outage: key-based access continues; (e) incomplete migration: derivation falls back to registry-based computation (21.2), no partial state; (f) data-compatible changes only (additive keys; no deletes).
No production launch, deploy, secret creation or Gumroad change happens without owner authorization.

## 33. Active-requirement reconciliation

| Topic | Obsolete text (where) | Active requirement | Resolution in this architecture |
|---|---|---|---|
| Complete free adventure | Blueprint section 5 Journey B, section 12, D1, 3.2 "Free first adventure" | Preview-only (tracker master amendment 1; blueprint 23/24) | `starter` reveal flow removed for new visitors; legacy device-local state preserved for display (16.3-16.4) |
| Free personalized keepsake | Blueprint D1; Journey B | Keepsake creation paid | `KeepsakeGate` unchanged; static examples only |
| Free completion stamp | Journey B ("intro stamp") | No new free stamps | stamps only through paid completion; earlier ones kept |
| Purchase after completion | Journey C | Purchase from preview/direct | draft-through-checkout (16.2) |
| Library/collection counts | "117", "25 collections", "about 60", "64 cores", "100+" | 54 cores, 7 collections, "50+" provisional, derived from availability | release-derived claims (8, 26) |
| Home-alone concepts | Blueprint 14 supervision modes | No home-alone core; supervision vocabulary "together" / "together with active supervision" | no `home-alone` enum value in schema v3 |
| Mandatory professional review | Blueprint 18/20, earlier library text | Removed (Final Owner Correction) | none required; no "reviewed by" claim; A26 held, A22 internal verification |
| Unverified eligibility counts | library section 10 simulations | Preliminary only | engine re-runs (31), no counts in docs |
| Unapproved equivalence | library section 9 table | Not approved; compare first | `approved:false` default, verdicts proposed in 20 |
| Private cached data after sign-out | Blueprint L186 | Must be corrected | 19 |
| Milestones 75/50 conflict | blueprint 13 "75" vs ladder | 1,5,10,20,30,40,50 | 21 |
| Passwordless "no key under normal circumstances" | Prompt 07 /welcome copy | subject to Phase 5 | Tier A now, Tier B after verification (14.2) |
Exact blueprint/tracker corrections are in `PAWS_AND_PASSAGE_PHASE5_TRACKER_UPDATE.md`.

## 34. Actual unresolved dependencies

| # | Item | Class | Resolution path |
|---|---|---|---|
| U1 | Owner authorization to commit the real library into the public repo (6.2) | **blocks implementation of real-content ingestion** (fixtures unblock everything else) | Owner decision before WS1 real-content step |
| U2 | Reviewed `equipment-map.yml` (128 material strings) and `clarify-map.yml` (320 questions -> 17 keys) | **blocks implementation** of edition eligibility completeness (fail-closed fallback exists) | WS1 content engineer + owner skim |
| U3 | Gumroad Sales API token availability/scope and whether $0 orders appear/receive a key | **blocks release of Tier B** only; Tier A ships regardless | Phase 7 controlled recipient test after owner creates a token |
| U4 | Resend account, sending subdomain DNS, DMARC | **blocks release** | Owner authorization and DNS access |
| U5 | Owner confirmation of: Adventure Legend reading (21.1); counting legacy completions toward uniqueCount; `dogMobility` interpretation (`reduced_ok` vs very limited); `heat_vulnerable` handling; legacy restriction list; the 12 equivalence verdicts (7/3/2) | **blocks release** (defaults are safe: nothing is granted without approval) | consultant review then owner sign |
| U6 | Phase 4 final copy for `/welcome` (Tier A wording), memory placeholder, "Download a local keepsake" action removal | **blocks release** | Phase 4 reconciliation |
| U7 | Gumroad affiliate details: commission base after discount, $0 order commission, cookie window, offer-code link behaviour | **blocks release of affiliate claims**; deferrable for build | Phase 7 recipient test; Gumroad support |
| U8 | Netlify plan actually held; Blobs pricing; real traffic | deferrable (monitor) | after one month |
| U9 | A22 outcome (ball-pit editions released or not) | deferrable (pool rule handles both) | internal verification |
| U10 | Gumroad account/product transferability, DMCA-style terms for sale | deferrable until sale preparation | Phase 7/8 |
| U11 | Real-browser bfcache/Back behaviour on private routes | blocks release; verifiable in S/R only | Phase 7 |
| U12 | Public repository exposure of premium text until privatization | accepted (D3), not a blocker | Phase 7 |

---

## Appendix A. Route matrix (existing names reconciled; Phase 4 screen numbers from Prompt 07 sections)

| Route (file) | Intended destination | Access | Entitlement | Phase 4 spec | API | Loading | Error | Redirect/recovery | SEO |
|---|---|---|---|---|---|---|---|---|---|
| `/` (`index.tsx`) | Home | public | none | s9 | `catalog` (previews strip) | skeleton cards | static fallback copy | none | index |
| `/previews` | Public adventure browsing | public | none | s12 | `GET /api/discovery/catalog` | skeleton | "previews unavailable", browse collections | none | index |
| `/collections`, `/collections/$slug` | Seven collection shelves (legacy slugs aliased) | public (cards only) / paid (full) | none/active | s9 sec5, s17 | catalog / library | skeleton | empty shelf copy | retired slugs 301 | index |
| `/collections/mine/$id` | custom collection | paid | active | s17 | library, progress | skeleton | not-found card | sign-in | noindex |
| `/unlock` | Purchase page | public | none | s13 | none (draft read local) | none | checkout link missing state (existing) | none | index |
| `/welcome` | Post-purchase access | public | none | s14 | `email/request`, `activate` | spinner on submit | generic confirmations, provider unavailable | after success -> `/discover` or selected adventure | noindex |
| `/restore-access` | "Sign in" (key + email, token confirm) | public | none | s14, s26 | `email/redeem`, `restore` | button busy | `link_invalid`, rate limited, provider unavailable | success -> `/passport` | noindex |
| `/discover` | Explore (public quiz/preview when signed out; paid dashboard when entitled) | mixed | none/active | s10, s11, s16, s17 | `match` / `library`, `progress` | skeleton | no-match, filters-too-narrow, 401 -> sign-in | revoked -> unlock notice | noindex for paid view |
| `/passport` | My Passport | paid | active | s20, s21 | `session`, `progress`, `library` | skeleton | offline limited view | 401 -> sign-in with local data hidden | noindex |
| `/memories` (NEW) | Memories | paid | active | s22, s23 | `progress` | skeleton | empty state | 401 -> sign-in | noindex |
| `/passport#account` | account, export, delete, sign-out | paid | active | s26 | `account/*` | spinner | retry | | noindex |
| `/faq`, `/refund-policy`, `/terms`, `/privacy` | policy | public | none | footer | none | | | privacy page adds email storage | index |
| `/journal/*`, `/guides/*`, `/gear/*`, `/printables/*`, tools | existing content | public | none | s9 | none | | | unchanged | index (printables paid pages noindex) |
Adventure detail and completion are in-page states of `/discover` and `/passport` (no per-adventure URL; keeps SEO surface unchanged). Sitter and keepsake maker are panels, not routes.

## Appendix B. API contract summary (all JSON; every response `cache-control: no-store` except where noted; errors `{ok:false,error}` with no provider text)

| Method + path | Auth | Request | Response | Validation / errors | Rate limit | Idempotency | Cache |
|---|---|---|---|---|---|---|---|
| GET `/api/session` | cookie | none | `{ok,authenticated,entitled,status,csrf,owner,expiresAt}` | 401 clears cookie | general | safe | no-store |
| POST `/api/session/signout` | cookie+CSRF | none | `{ok:true}` + clear cookie | 403 bad_csrf, 503 busy_retry | general | idempotent | no-store |
| POST `/api/access/activate`, `/restore` | none | `{code, localSave?}` | `{ok,reason,entitled,csrf,owner,save,rev}` + cookie | `invalid_code_format`, 403 reasons, 503 provider_unavailable | access 12/min/IP | same purchase = same customer | no-store |
| POST `/api/access/email/request` | none (Origin) | `{email}` | always 202 `{ok,sent:"if-eligible",cooldownSec}` | 400 only for malformed JSON/email shape (shape errors return the same 202 to avoid leaks except unparsable body) | per email 5/h + 60 s, per IP 20/h, global 80/day | mailer Idempotency-Key | no-store |
| POST `/api/access/email/redeem` | none (Origin) | `{token}` | `{ok,entitled,csrf,owner,save,rev,reason}` + cookie | 400 `link_invalid` | access limiter | single-use CAS | no-store |
| POST `/api/account/email` | cookie+CSRF | `{email}` | 202 generic | | per customer 3/day | | no-store |
| GET `/api/progress` / PUT | cookie (+CSRF on PUT) | `{save: SaveV3|V2, baseRev}` (<=64 KB) | `{ok,save,rev,changed,stale}` | `bad_save` with detail, 413 | general | merge idempotent | no-store |
| GET `/api/library` | cookie, active | none | `{ok, release:{version,counts}, cores, editions, legacy}` (held/pending excluded; restricted legacy without text) | 403 not_entitled, 503 `verification_unavailable` (14-day bound) | general | safe | no-store, `private` |
| GET `/api/discovery/catalog` | none | none | public cards + release counts | 503 previews_unavailable | general | safe | **public, max-age=300** (no cookies) |
| POST `/api/discovery/match` | none (Origin) | see 13 (<=4 KB) | see 13 | 400 bad_profile | general | stateless | no-store |
| POST `/api/legacy/free/open` | none (Origin) | `{id, claim:{revealedAt|doneAt}}` | `{ok,adventure}` for the 17 ids only | 404 otherwise | 30/min/IP | safe | no-store |
| POST `/api/account/export`, `/delete` | cookie+CSRF | `{confirm:"DELETE"}` for delete | file / `{ok,deleted}` | | general | delete idempotent | no-store |
Existing push/notification/schedule routes (`api.ts` L261-276) are untouched and remain disabled by flag. `/api/previews*` and `/api/premium/*` remain as deprecated aliases for one release (old clients) then are removed.
