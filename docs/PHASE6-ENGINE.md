# Phase 6 profile and recommendation engine (Workstream 3)

Status: implemented and locally verified 2026-12-02 (Prompt 09 sections 12 to 16, 21, 29, 40, 41). Pure local computation: no provider, no network, no runtime AI. Nothing here is real-provider verification. The live engine, quiz, context and UI are untouched; the engine lives in new files and the UI worker integrates it at cutover.

Files: `src/passport/v2/` (`profile`, `clarify`, `facts`, `eligibility`, `rank`, `recommend`, `quiz`, `draft`, `library`, `index`), `src/server/passport/preview-v2.ts`, tests `src/test/engine-v2-*.test.ts`. All v2 modules are browser-safe (no node imports, no premium text). Library facts come from W1's records (`buildEngineLibrary(cores, editions)` keeps only customer-visible cores and available, non-rejected editions; availability is read from the records, never from ids). Field names follow `src/passport/library/types.ts`; life stages use the library vocabulary (puppy, young_adult, adult, mature, senior).

## 1. Profile (known / unknown / incompatible, durable vs temporary)
`ProfileV2` (zod, strict): `lifeStage` (puppy, young_adult, adult, senior, unknown); `recentlyWelcomed`; `ability` (full, gentler, limited, unknown); `comfort` per dimension (familiarIndoor, quietOutdoor, unfamiliarPeople, unfamiliarDogs, busierPlaces) = comfortable / uncomfortable / unknown; `concerns` (dietary, chewing, guarding, health, noiseSensitive, newPlacesSensitive, heatVulnerable) = yes / no / unknown; `enjoy`, `motivators` (+ unsure flags; soft only); `owner` (`movement[standing|floor|brief_walking|sustained_walking|stairs] = yes|no|unknown`, hasCar, `equipment[key] = have|none`); `skills`; `clarifications[key] = {a: compatible|incompatible, at, scope?}`; `updated[key]` (last edit). Engine meaning: comfortable/no = known compatible (ok), uncomfortable/yes = incompatible (bad), unknown or absent = unknown. Absence is never compatible. `TodayV2` (intention, time, spend, transport, caregiver, weather, setting) is temporary and is never written into the profile. No age in years, breed or free-text health is used.

## 2. Quiz as data and the exact mapping
`QUIZ_QUESTIONS` (rendered by the UI) and `QUIZ_MAPPING` (derived from the same rows: screen, option id, stored effect, durable/temporary, hard effect, soft effect, unknown behaviour, clarification) are one source; a test asserts one row per option. `applyQuiz(profile, today, selections, now, name?)` is driven by the same rows.
- Comfort: ONE compact grid on screen 4, three states per dimension. Uncomfortable is storable.
- "None that I'm aware of" sets only the six listed concerns to `no`; it never touches comfort or heat. "Not sure" sets the six to unknown. Selected concerns are `yes`; an unselected concern that was `yes` becomes unknown (never `no`). "Sensitivity" sets noise and new-places `yes` and busier places `uncomfortable`, and wins over a compatible grid answer in the same submission.
- Enjoy and motivators never write dietary, chewing or equipment facts. Equipment and owner mobility are not quiz questions (profile editor or clarification).
- Editing replaces; a changed fact deletes its mapped clarification (no stale contradictory fact); an unchanged resubmission keeps it; "not sure" clears; a skipped question changes nothing.
- An explicit incompatible fact beats a compatible one from any source (`combine`: bad > ok > unknown).

## 3. Clarification freshness (`clarify.ts`)
Answers are stored as suitability (compatible or incompatible), so one engine-authored wording per key (`CLARIFY_COPY`) serves any edition. Classes (owner movement ability: restriction, 365 days; car "yes": 180 days; fees: activity, 14 days): durable (stays until edited), restriction (compatible answer expires after 180 days: ability, diet, vet advice, skills, equipment), state (30 days: puppy clearance, vaccination, settled; a puppy life-stage answer 120 days), activity (14 days and only for the edition it was given for: secure space, usual-food use, toy use), temporary (never reused from storage: today's car availability). An incompatible answer never expires by time (safe direction). A stale compatible answer is treated as unknown and re-asked. At most `MAX_QUESTIONS_PER_SCREEN = 2` questions per screen and `MAX_CLARIFY_SCREENS = 2` screens, after which the engine returns an honest no-match (`clarification_limit`).

## 4. Edition-level eligibility (`eligibility.ts`)
Each edition is evaluated independently; verdicts eligible / conditional (minimal ask keys) / incompatible (structured reasons). Rules, all against the resolved edition:
1. Not available, rejected, unmapped material or clarification, unknown token: incompatible (fail closed).
2. Life stage (all branches braced): a known stage must be accepted (adult accepts adult or mature; young adult only young_adult). **Unknown stage stays unknown.** An edition is independent of life stage ONLY if it lists every stage AND has no puppy token AND no age-dependent text (`AGE_DEPENDENT`, three editions whose resolved text carries a puppy or older-dog adjustment, verified by script) AND is an indoor, minimal-demand version (outdoor, venue, either, car, moderate physical, active or full_only dog mobility depend on age). The all-stages label alone never clears it; every other edition asks "how old is your dog". A puppy outdoors needs the individual outdoor clearance.
3. Dog mobility: gentler excludes full_only; very limited passes only `any` (approved); unknown ability asks for non-`any`.
4. **Owner movement** (`owner-movement.ts`): the coarse tier is NOT read as prolonged walking. Requirements are per edition, from the resolved text and recorded by id: standing, floor (sit/kneel/crouch with no seat alternative), brief walking, sustained walking, stairs; each is material (unknown asks one question) or ordinary (disclosed, unknown does not ask); "no" always excludes. The 13 `full_only` editions: 6 need only standing or brief walking (field, two events, treasure hunt, scenic drive, nature sniffari), 4 need sustained walking (three trail versions, walkable town), and 3 are UNRESOLVED because the text states no walking extent (two day trips, neighbourhood sniffari): they ask, never clear silently. Ten `any`/`limited_ok` editions require floor-level sitting. Editions with no entry: `any`/`limited_ok` carry no material requirement; an unlisted `full_only` edition is unresolved. Every entry has a cue pattern verified against the text by `engine-v2-local.test.ts`.
5. Transport: car_required is excluded by "no car" or today's home/walking (relaxable); a car "yes" is today's choice or a stored answer that expires after 180 days; unknown asks. Car availability today is temporary (`answerTodayAsk`), never stored.
6. Caregiver: sitter context excludes every edition with `sitterOk` false.
7. Tokens: crowds, noise, people, dogs, guarding, chewing, diet, vet advice, frustration, separation, car, secure space, confined resolve through their facts. Heat: known vulnerability or heat today (not for a weekend idea) excludes; unknown adds a concise pre-start check and is NOT conditional. Recently welcomed: no waiting period, no vet requirement; the token clears when `not_recent`, `known_comfortable` (confirms no other fact), `recentlyAdoptedOk`, or every other applicable fact token is established; otherwise the individual facts are asked.
8. **Diet**: usual-food use may be confirmed by the owner ONLY where the edition explicitly allows it (it carries its own diet clarification). An edition that needs food (ration token, not food-free, or a required food reward) and does not allow it is incompatible for a restricted diet, and a compatible confirmation does not substitute. An incompatible answer is never overridden. Within a core a non-food version is preferred for a restricted diet.
9. Environment: explicit uncomfortable setting comfort excludes; moderate or high exposure with an explicit uncomfortable/sensitive fact excludes; unknown never blocks; environment strings add pre-start checks only.
10. Materials: required specialist equipment (owned acceptable; `existingAcceptable=false` still needs acquiring; unknown ownership asks `equip:<key>` for safety-critical items and for every item when spending is restricted; an owned "have" expires after 180 days); compatibility keys diet, chewing (asks toy confirmation), car comfort, skill. Optional equipment is never a requirement, so a compatible no-equipment version is never excluded and the version with fewer acquisitions wins.
11. Every mapped clarification row is consumed: quiz facts, skills and equipment are enforced; safety and practical prechecks become pre-start checks; owner-ability rows become a disclosed check; fee rows add "fees not included"; preference rows have no eligibility effect by design. `engine-v2-local.test.ts` proves, against the real manifest, that every released string has a disposition and that every required fact is asked or decided.
12. Today's filters: time cap on the UPPER expected duration; setting; little = upper cost 20. **No extra spending** (strict): the resolved activity must be achievable with zero additional purchases. A cost range that only starts at zero proves nothing. Excluded: an authored minimum cost; required equipment still to acquire (owned suitable equipment never counts, whatever its price); a venue, entry or parking charge (asked as `fees`, bound to the edition, when a venue edition or a fee row may apply; a fee excludes, "no fee" passes). Not excluded: optional purchases, a car the owner has (fuel is not an additional purchase). Unknown ownership or fees clarify. An explicit zero-cost alternative in the same core wins. The reason "Nothing required for it needs to be bought." is only given when this evidence passed.

## 5. Pipeline and ranking (`recommend.ts`, `rank.ts`)
Order: exclude unavailable; evaluate editions; classify; group by core (eligible needs at least one eligible edition; no incompatible base fallback); rank versions; best version; rank cores; factual reasons; clarification or no-match. Lexicographic tiers, higher wins: T1 today's intention (0 to 2), T2 enjoyed matches (0 to 2), T3 compatible motivators (food void with a restricted diet, toys void with a chewing concern), T4 practical fit (0 to 3: no acquisition, prep 15 or less, preferred setting, recentlyAdoptedOk for a getting-to-know dog), T5 novelty, T6 feedback. Ties: fnv1a(seed|core id), then id; seed = profile fingerprint + today + excluded ids + rotation, so renders are stable. Edition choice uses the same tiers, then a non-food version for a restricted diet, then fewest acquisitions, then lower cost ONLY when the owner expressed a spending preference (none or little), then the seeded hash of the edition id (never alphabetical id order: see section 10).
Feedback: "not for us" cores leave ordinary results (`suppressed`), stay in `mode: "browse"` with a flag, and return when the entry is removed from history. Completed cores go to `repeatable` ("Do it again", `mode: "repeat"`); when only repeats remain the state is `only_repeats`. Saved or started compatible cores lead the default list. "Find another" (`findAnother`, or `exclude`) never returns the shown core; with none left, state `no_match` reason `no_alternative`.
Reasons: at most three, each carrying its `source` (a real answer or edition attribute), no enjoyment promises; a profile with no stated preferences gets no reasons. Conditions are generated from structured needs and prechecks (car, equipment to acquire, walking, pre-start checks).
Result state: `match | needs_clarification (<=2 keys) | only_repeats | no_match` with `reason` (`none_eligible | filters_too_narrow | no_alternative | clarification_limit`), `relax` keys, and counts.

## 6. Anonymous draft (`draft.ts`)
`pp.draft.v2`: strict schema {v, created, updated, consumedAt?, profile, today?, selection {coreId, editionId?, shownAt}?, ref {partner?, campaign?}?}. At most 4096 characters, 30-day lifetime; unknown keys (entitlement, premium, email, token) are rejected. `mergeDraft(account, draft, {now, relation})`: relation other than `same_account` (from the verified session's device-owner claim, never from the draft) is refused; consumed draft returns `already_consumed`; an empty account adopts; otherwise unknown account fields are filled and a material difference (both sides known and different) returns `conflict` with the account profile UNCHANGED and the draft unconsumed. `resolveConflict(account, draft, {section: keep|use})` defaults to keep, fills unknown fields, and returns the consumed draft. Today's circumstances and the selection are returned for re-evaluation (`recommend`), never written to the profile. The caller persists `consumed` and deletes the draft; no private answers go to Gumroad.

## 7. Preview handler contract (not wired into api.ts)
`handlePreviewRequest(body, {lib, cards, now}) -> {status, body}` in `src/server/passport/preview-v2.ts`. Integration: mount at `POST /api/discovery/match` (public, same-origin, `cache-control: no-store`, 120/min/IP, never log the body, store nothing). Inputs the integration step must supply: an `EngineLibrary` JSON produced by `buildEngineLibrary` at build time (facts, edition labels and dispositions; no instructions) placed with the server-only artifacts, and the public cards from `public-projection.json` keyed by core id.
Request (strict, at most 4096 characters): `{v:2, profile: ProfileV2, today?, exclude?: coreId[<=12], clarifyScreensShown?: 0..10, rotation?}`.
Responses: 200 `{ok:true,state:"match",match:{coreId,version:{editionId,label,setting,durationMin,costUsd,transport,supervision},card:PublicCard,reasons:string[<=3],conditions:string[]},alternativesRemaining}`; 200 `{ok:true,state:"needs_clarification",match:null,ask:[{key,question,options}] (<=2)}`; 200 `{ok:true,state:"no_match",match:null,reason,relax,alternativesRemaining:0}`; 400 `bad_request`; 413 `too_large`; 503 `previews_unavailable` (also for an empty library). Pool: A01 A07 A11 A17 A18 A19 A20 A29 A37 A39 A44 A50 (A20 replaces A22; A22 and A26 are never customer-facing); a pool core without a public card is skipped. Skipped quiz: the response is `needs_clarification` (life stage first) or no-match, never a recommendation resting on unknowns.

## 8. Representative profile simulations (FINAL manifest: 52 cores, 181 available editions, after W1 commit 564dc35; corrected rules; NOT tuned)
Run by `src/test/engine-v2-sim.test.ts` (skipped when `.private/library-v2` is absent); profiles are built through `applyQuiz`. E/C/I = eligible / conditional / incompatible. Asks = distinct clarification keys across conditional cores (a screen shows at most two, for the best candidate). Where one concern was selected, the other listed concerns are set `no` as in the profile editor; otherwise they stay unknown and nearly everything is conditional. The burden figures use the COMPLETE mapped requirements (see section 4 item 11).

| Profile | Cores E/C/I | Editions E/C/I | Preview eligible (of 12) | Distinct asks | State |
|---|---|---|---|---|---|
| ordinary adult | 33/19/0 | 51/126/4 | 10 | 10 | match |
| puppy without outdoor clearance | 10/10/32 | 12/13/156 | 6 | 7 | match |
| senior with health restriction, vet advice unconfirmed | 3/9/40 | 3/18/160 | 2 | 12 | match |
| senior with health restriction, vet advice confirmed | 16/20/16 | 21/48/112 | 6 | 10 | match |
| senior with very limited movement | 16/20/16 | 21/48/112 | 6 | 10 | match |
| food-restricted | 21/23/8 | 29/104/48 | 5 | 12 | match |
| guarding | 16/22/14 | 20/72/89 | 2 | 10 | match |
| chewing / ingestion | 20/24/8 | 24/89/68 | 6 | 11 | match |
| recently adopted, unknown facts | 28/24/0 | 42/135/4 | 10 | 11 | match |
| recently adopted, facts established | 43/9/0 | 118/59/4 | 11 | 4 | match |
| limited budget (no extra cost) | 33/19/0 | 51/122/8 | 10 | 11 | match |
| no car | 33/16/3 | 51/116/14 | 10 | 8 | match |
| no equipment | 33/19/0 | 53/124/4 | 10 | 9 | match |
| busy owner (under 15 min, quick) | 15/7/30 | 26/30/125 | 5 | 5 | match |
| sitter / caregiver | 8/7/37 | 15/26/140 | 3 | 5 | match |
| skipped quiz | 0/52/0 | 0/181/0 | 0 | 18 | needs_clarification |
| no eligible edition (stacked constraints) | 0/0/52 | 0/0/181 | 0 | 0 | no_match |

The pool is thin in places and that is reported, not tuned: guarding leaves 2 of the 12 preview candidates; the senior with a restriction and unconfirmed vet advice leaves 2; the sitter profile 3 (few editions are written for a sitter: 15 are eligible for this adult); a skipped quiz has no eligible edition, because every released edition still has at least one unanswered requirement (the preview asks one question, vet advice); the stacked-constraints profile is an honest no-match.

### Ten reviewer profiles: exact resolved pick
Ranking has no signal where nothing was stated, so the ordinary profile's pick rests on the stable tie-break and carries no reasons (none are claimed). Material lists are the edition's required materials. Justifications were written from the edition's own metadata and resolved text (read by script), not copied.

| Profile | Resolved edition (id; core / version) | Reasons (max 3) | Material prerequisites and pre-start checks | Required clarification | Why it suits |
|---|---|---|---|---|---|
| Ordinary adult | `lib-scenic-lunch-date-V-accessible-viewpoint`; The Scenic Lunch Date / Accessible viewpoint | none stated | leash, non-slip blanket, camp chair, water and bowl, usual food portion; checks: temperature and shade, gear, route and seating for you both | none | Outdoor 60-90 min, no concern or comfort fact conflicts, no purchase; the owner-ability row is disclosed as a check |
| Puppy, outdoor clearance declined | `lib-play-style-menu-V-puppy`; The Play Style Menu / Appropriate puppy version | none stated | puppy-sized soft toy, usual ration; check: clear non-slip floor | none (the edition's vet row is satisfied by the stated "no health restriction"; flagged for review) | Lists puppy only, indoor, 10-12 minutes, no outdoor exposure so the declined clearance is irrelevant |
| Senior, very limited movement | `lib-treasure-basket-V-scent-objects`; The Treasure Basket / Familiar scent-object exploration | It suits gentler movement, as you told us. | two or three familiar hard-wearing objects | none (chewing was stated as no concern) | dogMobility `any` (the only tier allowed for very limited movement), indoor 5-15 minutes, minimal and calm |
| Recently adopted, unknown facts | `lib-trick-of-the-day-V-food-free`; The Trick of the Day / Food-free appropriate reward | none stated | familiar toy or sniffing spot | none | Authored as `recentlyAdoptedOk`, indoor, 3-8 minutes, reward is play or a sniff, no unfamiliar exposure |
| Food-restricted | `lib-a-day-for-them-V-low-budget`; A Day for Them / Low-budget celebration | none stated | items you own | none | Food-free capable (food only an optional example), no ration use, no purchase |
| Guarding | `lib-little-nature-retreat-V-garden-edge`; The Little Nature Retreat / Short garden-edge exploration | none stated | lead, water and bowl; checks: gear, the garden hazard check printed with the version | none | Outdoor 15-30 minutes with no toy or food involved, so guarding is not engaged |
| Busy owner (under 15 min, quick) | `lib-ten-minute-escape-V-indoor`; The Ten-Minute Escape / Comfortable indoor change-of-scene | You asked for a quick activity. It fits your time: up to 10 minutes. | none; check: the space is secure | none | Upper duration 10 minutes meets the strict cap; indoor, no materials |
| Sitter | `lib-treasure-basket-V-toy-exploration`; The Treasure Basket / Familiar toy exploration | This version is written for a sitter or caregiver. | two or three familiar toys | none (guarding was stated as no concern) | `sitterOk`; indoor 5-15 minutes, familiar toys only |
| Skipped quiz | none; best conditional `lib-pick-our-break-V-two-gentle` (Pick Our Break) | none | none | one question: has your vet said gentle activities like this are fine? | Nothing is known, so no recommendation rests on unknowns; one question unlocks the nearest version |
| Stacked constraints | none: no-match (`none_eligible`) | none | none | none | Puppy, very limited movement, restricted diet, getting-to-know, under 15 minutes, no spend, sitter and outdoor leave no version; no incompatible fallback is offered |

## 9. Judgement calls and limits
1. Very limited dog movement passes only `any` editions (approved). Owner movement: the tier is not converted into a requirement; the table in `owner-movement.ts` records what each edition's text needs, and three `full_only` editions are unresolved and ask. Ordinary requirements (standing, brief walking, floor) are disclosed and only an explicit "no" excludes; this is a judgement the consultant may tighten.
2. Diet: substitution only where the edition itself asks the diet question; otherwise a restricted diet excludes any version that needs food. A non-food version is preferred.
3. Strict spending: no lower-bound rule. An authored minimum cost excludes (an authored minimum is treated as an expected required spend; a café-style version therefore does not qualify for "no extra cost"). Fuel is not treated as additional spending for an owner with a car; entry and parking charges are asked.
4. Unknown life stage is cleared only by the structural and text checks in section 4 item 2. `AGE_DEPENDENT` and `OWNER_MOVEMENT` are ids and short reasons derived from the resolved text; they must be re-verified (the local test does) whenever W1 re-resolves instructions.
5. Ranking has no signal for a dog with no stated preferences: ordering is the stable tie-break, reasons are empty, and the doc does not present it as a personalised pick. Soft effects added to practical fit: gentler prefers minimal demand, very limited prefers calm, a version authored for a recently welcomed dog loses one point for a dog that is not recently welcomed, and a restricted diet prefers a non-food version.
6. The live `engine.ts`, `quiz.ts`, `context.ts` and the Save schema are unchanged; Save v3 field registration (`PROFILE_SPEC`: note `owner.movement` replaces the earlier `owner.mobility`) and the server `DOG_ENUMS` are the integration step's job.

## 10. Why a version won, and whether the engine favours the easiest version (consultant request)
Factor vector of a version: `(intention, enjoyed, motivators, practical, diet, -acquisitions, -cost)`, compared left to right, higher wins; cost only ranks under a stated spending preference. A core's vector is its best version's first four factors plus novelty and feedback. Equal vectors are separated by a seeded hash (profile, today, excluded ids), never by id order or by demand. Hard gates (safety, materials, spending, caregiver, transport) are applied BEFORE any of this: only eligible versions are ranked.

### 10.1 Per-profile inputs, pick and ranking (real library; generated by `engine-v2-bias.test.ts`)
All profiles are adult, no concerns, not recently welcomed. The first row is the doc's reference adult (comfort not stated); the others state all five comfort dimensions as comfortable so that more versions are independently suitable. "Other versions" are the next eligible versions of the SAME core.

**reference adult as simulated in the doc (comfort unknown)**
- Inputs: intention not stated; interests not stated; motivators not stated; time not stated; spending not stated; transport not stated; owner movement not stated.
- Selected adventure and version: The Scenic Lunch Date, `lib-scenic-lunch-date-V-accessible-viewpoint`. Reasons: none (nothing stated to match)
- Top versions of this adventure: `accessible-viewpoint` (0, 0, 0, 2, 0, 0, 0) (minimal/calm, outdoor); `senior` (0, 0, 0, 2, 0, 0, 0) (minimal/calm, outdoor). Winner vs runner-up: identical on every factor: decided by the seeded hash, not by demand.

**reference adult (nothing stated)**
- Inputs: intention not stated; interests not stated; motivators not stated; time not stated; spending not stated; transport not stated; owner movement not stated.
- Selected adventure and version: The Ten-Minute Escape, `lib-ten-minute-escape-V-near-home`. Reasons: none (nothing stated to match)
- Top versions of this adventure: `indoor` (0, 0, 0, 2, 0, 0, 0) (minimal/calm, indoor); `near-home` (0, 0, 0, 2, 0, 0, 0) (low/moderate, outdoor). Winner vs runner-up: identical on every factor: decided by the seeded hash, not by demand.

**searching and sniffing, food-motivated**
- Inputs: intention not stated; interests sniffing, food_puzzles; motivators usual_food; time not stated; spending not stated; transport not stated; owner movement not stated.
- Selected adventure and version: The Backyard Festival, `lib-backyard-festival-V-gentle`. Reasons: You told us your dog enjoys sniffing and exploring. / It uses usual food or familiar treats, which you said motivates your dog.
- This adventure has one independently suitable version (`gentle` (0, 2, 1, 2, 0, 0, 0), minimal/calm); it won as a core: top three cores The Backyard Festival (0, 2, 1, 2), The Firsts Jar (0, 2, 1, 2), The Perfect Picnic (0, 2, 1, 2); ahead of the others by the stable hash where the vectors are equal.

**play and toys, toy-motivated**
- Inputs: intention not stated; interests toys; motivators toys, play_together; time not stated; spending not stated; transport not stated; owner movement not stated.
- Selected adventure and version: The Mystery Afternoon, `lib-mystery-afternoon-V-short`. Reasons: You told us your dog enjoys playing with toys. / It uses playing together, which you said motivates your dog.
- Top versions of this adventure: `indoor` (0, 1, 1, 2, 0, 0, 0) (minimal/moderate, indoor); `no-car` (0, 1, 1, 2, 0, 0, 0) (low/moderate, outdoor); `short` (0, 1, 1, 2, 0, 0, 0) (low/moderate, either). Winner vs runner-up: identical on every factor: decided by the seeded hash, not by demand.

**exploring outings, active owner**
- Inputs: intention outdoor_adventure; interests places, sniffing; motivators sniffing_exploring; time not stated; spending not stated; transport not stated; owner movement sustained walking yes, floor yes.
- Selected adventure and version: The Dog-Friendly Event, `lib-dog-friendly-event-V-perimeter-visit`. Reasons: You asked for a little outdoor adventure. / You told us your dog enjoys going somewhere different. / It uses exploring and sniffing, which you said motivates your dog.
- Top versions of this adventure: `perimeter-visit` (2, 2, 1, 3, 0, 0, 0) (minimal/calm, outdoor); `quiet-community-event` (2, 2, 1, 1, 0, 0, 0) (low/moderate, venue); `small-dog-oriented-event` (2, 2, 1, 1, 0, 0, 0) (low/moderate, venue). Winner vs runner-up: ahead on practical (3 vs 1).

**cozy and quiet, relaxed owner**
- Inputs: intention gentle_slow; interests quiet; motivators attention; time not stated; spending not stated; transport not stated; owner movement sustained walking no, floor no.
- Selected adventure and version: Adventure Comes to You, `lib-adventure-comes-to-you-V-bedside`. Reasons: You asked for a gentle, slower experience. / You told us your dog enjoys quiet time together. / It uses attention and companionship, which you said motivates your dog.
- This adventure has one independently suitable version (`bedside` (2, 1, 1, 2, 0, 0, 0), minimal/calm); it won as a core: top three cores Adventure Comes to You (2, 1, 1, 2), The Play Style Menu (2, 1, 1, 2), The Sitter's Favorite (2, 1, 1, 2); ahead of the others by the stable hash where the vectors are equal.

**food-motivated, fun at home**
- Inputs: intention fun_home; interests food_puzzles; motivators usual_food; time not stated; spending not stated; transport not stated; owner movement not stated.
- Selected adventure and version: The Play Style Menu, `lib-play-style-menu-V-seated-owner`. Reasons: You asked for something fun at home. / You told us your dog enjoys finding food or solving puzzles. / It uses usual food or familiar treats, which you said motivates your dog.
- Top versions of this adventure: `seated-owner` (2, 1, 1, 3, 0, 0, 0) (minimal/calm, indoor); `preference-unknown` (1, 1, 1, 3, 0, 0, 0) (low/calm, either). Winner vs runner-up: ahead on intention (2 vs 1).

**toy-motivated, outdoor adventure**
- Inputs: intention outdoor_adventure; interests toys, places; motivators toys; time not stated; spending not stated; transport not stated; owner movement sustained walking yes, floor yes.
- Selected adventure and version: Park Play Day, `lib-park-play-day-V-scent-curious`. Reasons: You asked for a little outdoor adventure. / You told us your dog enjoys playing with toys. / It uses favorite toys, which you said motivates your dog.
- Top versions of this adventure: `scent-curious` (2, 2, 1, 3, 0, 0, 0) (low/moderate, outdoor); `small-space-quiet-park` (2, 2, 0, 3, 0, 0, 0) (minimal/calm, outdoor). Winner vs runner-up: ahead on motivators (1 vs 0).

The reference adult's pick (`lib-scenic-lunch-date-V-accessible-viewpoint`): nothing is stated, so every factor except practical fit is zero for every core and version; the three top cores tie on (0, 0, 0, 2) and are separated by the seeded hash, and inside the core `accessible-viewpoint` and `senior` have identical vectors (both minimal and calm, same cost) and are separated by the same hash. The pick therefore does NOT show a preference for the least demanding version; it shows that with no stated preference the order is arbitrary but stable. Practical fit (+1 for no acquisition, +1 for preparation of 15 minutes or less, +1 for a stated setting) is the only demand-adjacent factor and it is neutral between these versions.

### 10.2 Is the easiest version systematically favoured? (measured)
Over the real library, for every adventure with at least two independently eligible versions, compared with the least demanding eligible version (demand = physical demand, then engagement, then a long duration). "Chance" is the number of cores in which a uniformly random choice would pick a least-demanding version.

| Profile | Cores with 2+ eligible versions | Winner is a least-demanding version | Chance expectation | Winner harder than an eligible alternative | Version with higher intention or motivator match lost |
|---|---|---|---|---|---|
| reference adult as simulated in the doc (comfort unknown) | 13 | 11 | 9.8 | 2 | 0 |
| reference adult (nothing stated) | 27 | 17 | 16.4 | 10 | 0 |
| searching and sniffing, food-motivated | 27 | 16 | 16.4 | 11 | 0 |
| play and toys, toy-motivated | 27 | 12 | 16.4 | 15 | 0 |
| exploring outings, active owner | 28 | 17 | 16.3 | 11 | 0 |
| cozy and quiet, relaxed owner | 25 | 24 | 15.4 | 1 | 0 |
| food-motivated, fun at home | 27 | 17 | 16.4 | 10 | 0 |
| toy-motivated, outdoor adventure | 28 | 14 | 16.3 | 14 | 0 |

Reading: for the profiles without a gentle intention the rate is at or near chance (11 to 17 against 10 to 16), and where several versions tie on every factor the winner is easier in 41 and harder in 39 cases in total, i.e. no systematic tilt. A version matching the stated intention or motivators never lost to a version matching less (0 in every profile; guaranteed by the tier order and asserted by the test). The cozy profile picks the least demanding version in 24 of 25 cores because it asked for a gentle, slower experience and states a relaxed owner: that is the stated intention working, not a bias.
Limits stated honestly: an enjoyed activity (for example sniffing) is a property of the adventure, so it separates adventures, not the versions inside one; among versions of one adventure the stated interests act only through today's intention and motivator rewards. Hard gates and material prerequisites were not touched by any of this.

### 10.3 Deficiency found and fixed (evidence)
Before the fix, versions with equal factors were separated by alphabetical id, and cost ranked versions even when no spending preference was stated. Both favour the easier versions (names such as accessible, gentle, indoor sort first; cheaper versions are the simpler ones): among versions decided only by that tie-break, the winner was the easier one in 28 cases against 14 harder across the eight profiles (and 21 of 27 cores picked a least-demanding version for the nothing-stated adult against a chance expectation of 16). Fix (minimal): ties go to the seeded hash and cost ranks only under a stated spending preference (`rank.ts`). After the fix the figures above hold. Regression tests: `engine-v2-corrections.test.ts` ("version choice is not biased to easier versions": easy `a-` and demanding `z-` versions both win across cores, cost does not rank without a preference but does with one, a matching version beats an easier one) and the measurement in `engine-v2-bias.test.ts`.
