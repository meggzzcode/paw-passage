# Paws & Passage: Product Blueprint (Phase 2)

Status: **Specification only. Nothing here is implemented, tested or deployed.**
Written 2026-12-02 against production commit `565227ad` (`main`, 2026-11-30). Repo read-only clone; live site spot-checked at `/unlock`.
Verification labels used throughout: **CODE** = read in the repository at 565227ad; **DOC** = stated in a repo doc, not re-proven; **LIVE** = seen on the production site; **UNVERIFIED** = not proven; **NEW** = proposed, not built.
Where docs conflict with code, code wins and the conflict is listed in section 18 and the handoff.

**Amended 2026-12-02 (Phase 2 close).** Consultant amendments D1 to D8 and eight experience amendments are recorded below; D3 and D4 follow the later owner amendment, which supersedes the earlier recommendations. A decision here is **product direction**; it is not authorization to change a live system. Authorizations still needed from the owner are listed separately in section 18.

---

## 1. Approved product identity and business objective

- **Product.** A personalized digital dog adventure and memory experience: adventure discovery, research-informed enrichment, personalized activities, collectible stamps and progress, written memories and personalized photo keepsakes, as one cohesive product.
- **Promise.** "Different dogs. Different adventures. One beautiful story together." We sell a curated, personalized experience that removes the effort of deciding and makes the memory worth keeping, not a list of activities.
- **Business objective.** Finish a polished product at $19.99 one-time, build about three months of genuine traffic and revenue history, then sell the business. Low running cost, minimal founder time, transferable documented systems, no unnecessary dependencies, revenue without constant content creation.
- **Audience.** Dog owners in their 20s and 30s who treat their dog as family, like aesthetic lifestyle products, have many photos, may live small and be busy. Must not feel like a children's activity book, pet-supply site, clinical training program, AI activity database, corporate dashboard or productivity app.
- **Existing brand lines (CODE, `src/config/brand.ts`).** "A lifetime of little adventures." / "Because every dog deserves a little adventure." / "One payment. Yours to keep." The Phase 2 promise line is new and is not yet in the brand file (NEW; copy phase).

## 2. Fixed product scope and exclusions

Fixed (not reopened): $19.99 one-time, no subscription; Gumroad retained; 15% audience discount and 30% affiliate commission; complimentary partner access keeps working; Netlify hosting, functions and Blobs retained, extend existing sessions and entitlement verification; secure passwordless email access (new, needs a transactional email provider chosen in Phase 5); legacy license-key recovery retained; no SMS; no new payment processor; no native app; PWA must not become a separate experience or cause data crossover; secure editable customer profile; reliable sync of supported profile data, progress, written memories, stamps and favorites; customer data isolated; existing access and progress preserved; photos processed locally; downloadable keepsakes stay; no cloud photo storage; locally stored vs synced content made clear in plain words.

Excluded: personalized PDF Passport export; subscriptions; native apps; social networking; runtime AI-generated adventures; separate sitter accounts; custom affiliate software; new community challenges; unlimited cloud image storage; extensive gamification; unnecessary features.

Library direction (**superseded by section 24: fixed 54 cores**; formerly about 60, acceptable 50 to 75), set by the Phase 3 editorial research. Not forced to a number. Seven provisional collections (section 11 mapping). One stable identity per adventure; repeats add memories, never raise unique completion counts.

## 3. Current-state inventory (verified against production code)

### 3.1 Stack and deployment
| Item | Fact | Status |
|---|---|---|
| Production branch | `main` (565227ad, 2026-11-30). Other branches exist (`lucid`, `lucid2`, `main2`); not production | CODE |
| Framework | TanStack Start (React, Vite, Tailwind), server-rendered; Netlify preset; one Netlify Function `netlify/functions/api.ts` with a framework-free handler `src/server/passport/api.ts` | CODE |
| Storage | Netlify Blobs: `customers-<env>`, `premium-<env>`; compare-and-set with etags; production vs preview isolation by deploy context | CODE |
| Content | Free adventures as YAML (`content/adventures`, 17 files), collections, stamps, achievements; Journal markdown (13 articles); guides (13); build-time zod validation | CODE |
| Premium adventures | 100 JSON files in `private-content/premium/adventures`, bundled into the API function, served only to an entitled session; Blobs store overrides the bundle | CODE |
| Hosting / cost | Netlify credit-based plan; builds skip only for docs-only changes | CODE/DOC |

### 3.2 Customer-facing features
| Feature | How it works today | Status |
|---|---|---|
| Free first adventure | 4-screen quiz (`quiz.ts`, `IntroQuiz.tsx`), `selectStarter` ranks the free pool, mystery card, accept or "another" (unlimited before reveal), steps revealed on accept, completion gives the intro stamp. Stored in the local Save (`starter` field). No account, no network | CODE (tests with fake data) |
| Free keepsake | **Static examples only. Creating a keepsake from a photo is paid** (owner decision 2026-11-26; `KeepsakeGate.tsx`, lazy loader) | CODE |
| Purchase | `/unlock` to Gumroad checkout. Customer receives a license key (receipt, content page), opens `/welcome`, pastes it. `POST /api/access/activate` verifies with Gumroad, creates the customer, merges the device Save, sets cookie `pp_session` (30 days) | CODE; Gumroad field behavior partly UNVERIFIED (DOC) |
| Returning / other device | `/restore-access` with the same key; same purchase hash maps to the same customer, no duplicates | CODE |
| Entitlement checks | Re-verified with Gumroad at most every 24 hours; refund, dispute or disabled key switch premium off and keep progress; provider outage never grants or revokes | CODE |
| Complimentary partner access | Gumroad 100% single-use codes issue a key that activates exactly like a paid key. Seller-side test verified; real recipient order reported by owner, not confirmed in Gumroad Sales (2026-11-30 19:20 ET) | LIVE seller-side; recipient UNVERIFIED |
| Discovery (paid) | `/discover` tabs: Made for You (engine rank with up to 3 reasons, held items with a question), Surprise Me, Browse All; today's filters (soft) | CODE |
| Collections | 25 curated (`content/collections.yml`, 11 `premiumOnly`), custom handpicked or smart collections (max 30, 100 items each), favorites and done as scopes | CODE |
| Profile | Dog and owner fields all optional (`profile.ts`); intro quiz and `ProfileEditor` | CODE |
| Progress | Save v2: add/remove-timestamped sets (done, favorites, saved), memories (280 chars), repeat counts, feedback (`liked`/`not-for-us`), custom collections; derived stamps and milestones | CODE |
| Keepsakes | 10 families, 117 themes, 3 formats, canvas, photo in memory only (20 MB, 2,400 px), exports a fresh PNG | CODE |
| Sync | Browser pulls, merges and pushes the Save (about 2 s debounce) when this browser has activated (`pp.acct.v1`); owner tag detects a different customer on the same device | CODE (fake-server tests); real-service behavior UNVERIFIED |
| Sign-out / export / delete | Sign out this device; JSON export; delete synced record | CODE |
| Itineraries, printables (4 pages), packing list, calendar `.ics` reminders | Shipped | CODE |
| Journal / SEO | 13 Journal articles, hub `/things-to-do-with-your-dog`, 410 rules for retired URLs, sitemap | CODE |
| Analytics | Allow-listed event names, consent-gated GA4, no free text | CODE |
| PWA, push notifications, gifting | Paused or off by flag | CODE |

### 3.3 Library facts (full-mode inventory, DOC `LIBRARY-INVENTORY.md`, consistent with file counts in CODE)
117 published cards = 17 free + 100 premium; 25 collections; 12 stamps; 8 achievements; 258 authored variations; 50 public preview teasers; library **expansion frozen** 2026-11-26. Dog energy: gentle 80, moderate 26, lively 11. Setting: indoor 46, outdoor 46, either 25. Apartment-friendly 114. Limited-mobility-suitable 69.

### 3.4 Capability gaps against the Phase 2 direction (CODE-verified absences)
| Phase 2 need | Today |
|---|---|
| Passwordless email access | None. Access is purchase key plus cookie. No email stored or sent; no transactional email provider |
| Owner first name, optional lifestyle prefs | No owner name. Owner prefs exist (walking, effort, car, budget, prep, supplies) |
| Separate concepts: enjoys / rewards / dislikes / restrictions | `enjoy` (6 values), `favoriteTypes`, `personality`, comfort fields (people, dogs, crowds, noise), `keepInMind`, `restrictions` free text. **No reward/motivation field**; dislikes only as comfort and sensitivity fields |
| Supervision modes (together, independent but supervised, home alone) | **Not in the schema.** Only a water-adventure supervise line |
| Sitter-friendly view | **None.** No public instruction view; no sitter sharing |
| Reward-based variations | Variations are authored text options on a card; not driven by profile fields |
| 3-value feedback | 2 values (`liked`, `not-for-us`) already feed rank |
| Dog profile photo | None (keepsake photos are never stored) |
| Memories as a destination | Memories live in an accordion inside My Passport; no `/memories` route; no keepsake route (keepsake opens from the adventure card, My Passport and milestone card) |
| Free keepsake creation | Not offered (static examples only); approved direction D1 changes this |
| Private local data after sign-out or account switch | Merge and upload are paused for a different customer, but earlier local data stays readable unless "Sign out and clear this device" is chosen (`device-owner.ts`) |

## 4. Proposed product architecture, from the customer's perspective

One passport, three places: **Explore** (find something suited to us), **My Passport** (our dog, our progress, our collection), **Memories** (what we wrote and made). Behind them: one dog profile, one adventure library with stable identities, one deterministic recommender, one Save.

```
            Profile (dog + owner)  <--edits update--  Picked for us
                  |                                        |
   Explore  -- Today's circumstances (temporary, not saved to profile)
      |   \
      |    All adventures (full library, suitability shown, safety never hidden)
      |    Our favorites
      v
   Adventure (one stable id, optional reviewed variation)
      |  complete (enjoyed, not just checked off)
      v
   Memory (written, optional)  +  Keepsake (photo, device only, optional)  +  Stamp (derived)
      |
   My Passport (progress, stamps, milestones, favorites)  <-- synced Save --> account
```

Principles: safety before preference; unknown is never safe; nothing the customer does today overwrites the profile; locally held items are labeled in plain words; repeats create memories, not extra completions.

## 5. Customer journey specifications

Common rules: no streaks or pressure; every screen has a calm empty and error state; photos never leave the device; analytics names stay on the existing allow-list unless Phase 5 adds some.

### Journey A: First-time visitor
- **Entry:** home page (search, pin, Journal article). **Intention:** understand what this is and what to do next.
- **Screens:** Home (promise, one sentence what you get, one free adventure) then either "Find our first adventure" (free) or Explore Adventures (previews) or Journal.
- **Primary:** start the free adventure. **Secondary:** browse previews, read Journal, see price (`/unlock`).
- **Navigation:** free nav (Home, Explore Adventures, Journal, Our Story). **Required info:** none. **Saved:** nothing. **Entitlement:** public.
- **Outcome:** within one screen the visitor knows what it is, that the first adventure is free, and that purchase is one payment.
- **Errors:** storage blocked gives the existing in-memory fallback notice.

### Journey B: Free adventure (no registration or payment)
- **Entry:** "Find our first adventure". **Intention:** meet an adventure made for my dog.
- **Screens:** profile questions (4 default, "not sure" always available) then one recommendation card showing time, cost, setting, effort, restrictions but not steps then accept or "another" then revealed steps then complete then stamp, memory line, **one personalized keepsake** then a calm "here is what the full Passport adds".
- **Primary:** accept and do it. **Secondary:** ask for another, skip questions, save for later (local).
- **Saved / where:** profile, starter pick, completion, stamp, memory text in the local Save (`pp.save.v1`, device only). Photo never saved.
- **SUPERSEDED (see sections 23 and 24). Entitlement (D1, formerly approved):** the free entitlement is limited to one adventure and the keepsake associated with it, not to one generation attempt. The customer can edit, regenerate and download that keepsake as often as they like. No mandatory registration or payment; no intrusive watermark. No additional free adventures or keepsakes.
- **Outcome:** the emotional value is fully demonstrated.
- **Build status:** today the free path ends with a static keepsake example, not a personalized one (CODE). The approved direction changes `KeepsakeGate` for the free adventure only; implementation is Phase 6 and a live change needs owner authorization (section 18).
- **Errors:** no eligible free adventure leaves the fallback in section 10.9; photo too large or unreadable gives a plain message and the keepsake card (illustrated) option.
- **Honest limit:** the free allowance is enforced locally only (one adventure, its keepsake); clearing browser data resets it. There is no free account, by design. Photos stay on the device and are never uploaded.

### Journey C: Purchase after the free experience
- **Entry:** unlock prompt after completion, `/unlock`. **Intention:** keep going.
- **Screens:** `/unlock` then Gumroad checkout (optionally an affiliate or 15% link) then Gumroad receipt then return to the site then **verify by email** (section 6) then Passport welcome.
- **Primary:** pay and open. **Secondary:** restore, read refund terms.
- **Saved / where:** on first verified access the device Save (profile, starter, stamp, memories) merges into the new customer record in Blobs. Photos and keepsakes stay on the device.
- **Entitlement:** becomes paid at verification. **Duplicate prevention:** customer id derives from the purchase hash, so repeating verification returns the same record (CODE).
- **Outcome:** same dog profile, same stamp, same memories, full library.
- **Errors:** see Journey L.
- **Direction (D2):** investigate passwordless email access on existing infrastructure, prioritizing a verified Gumroad purchase notification or webhook that associates the purchase with the buyer's verified email so no key is pasted. The license key stays as the recovery fallback. Architecture, security requirements, email provider and cost are Phase 5 deliverables.

### Journey D: Direct purchaser
- **Entry:** `/unlock` straight from a pin or article. **Screens:** checkout then verify then a short welcome (3 profile questions, skippable) then dashboard with defaults (section 8).
- **Required info:** none beyond email; profile optional. **Saved:** profile and Save to the customer record. **Outcome:** a personalized dashboard within about a minute, valid with an empty profile.

### Journey E: Returning customer
- **Entry:** site open, bookmark, home-screen. **Intention:** continue.
- **Behavior:** a valid session (30-day cookie today) goes straight to the dashboard. Re-verification with Gumroad stays silent (24 hours) and never interrupts the customer on a provider outage.
- **When verification is needed:** one screen, "Enter your email, we'll send a link", reassurance copy, no key.
- **Saved:** nothing new. **Errors:** expired session shows the sign-in screen with local progress still visible and unharmed.

### Journey F: Returning on another device
- **Steps:** Sign in (email link) then the synced Save loads then the dashboard.
- **Synced:** profile, owner prefs, done, favorites, saved, memories, stamps (derived), custom collections, feedback.
- **Local only (said plainly):** photos, keepsake images, a profile photo, notification choices on that device.
- **Memories without images:** the Memories screen must stay meaningful when photos or keepsakes are not on this device: the written memory, adventure, date and stamp carry the entry; a quiet placeholder (not a broken image) marks where a keepsake was made elsewhere. No wording may imply images are backed up.
- **Wording (NEW):** "On this device only: your photos and keepsakes. Download a keepsake to keep it." Shown at the point of use, not as a settings lecture.
- **Errors:** first sync fails then the local Save is kept and the screen says progress will sync when back online (existing retry behavior).

### Journey G: Complimentary partner
- **Entry:** personalized Gumroad complimentary checkout link (100% code, `?wanted=true`). **Screens:** Gumroad (email only, $0) then receipt then the same verify step as a paid customer then dashboard.
- **Entitlement:** identical to paid. **Saved:** same. **Tracking:** redemption recorded in the outreach sheet, not in the product.
- **Verified:** seller-side only; real recipient order UNVERIFIED. Friction: today the partner pastes the key at `/welcome`; the passwordless flow must work for $0 orders (D2).

### Journey H: Editing preferences
- **Entry:** My Passport then "Our dog". **Screens:** profile sections (about us, what we love, what motivates, what we'd rather skip, keep in mind), save.
- **Saved:** profile in Save (last write wins by timestamp). **Rule:** edits re-rank immediately; done, favorites, memories and stamps are untouched (they are sets keyed by adventure id, CODE).
- **Errors:** invalid or oversized input is refused by `validateSave`; the edit stays on screen.

### Journey I: Busy owner
- **Entry:** dashboard chip "I'm a little busy" (also "Staying inside", "A little time together"). **Screens:** a short list filtered by time, effort, supervision mode, then adventure.
- **Rule:** presets set today's filters only. Independent or home-alone-type adventures appear only if authored for it and only when profile conditions are met (section 14). **Saved:** nothing to the profile.
- **Outcome:** a suitable option in two taps; "nothing suits right now" gives the fallback.

### Journey J: Caregiver
- **Entry:** an adventure marked "Sitter-friendly" then "Share with our sitter". **Screens:** the owner picks a style (link or print) then a simple public instruction page.
- **Public view shows only:** the adventure's own title, short instructions, supplies, safety lines, the dog's first name if the owner chooses. **Never shows:** profile, email, photos, memories, other adventures, account links.
- **Mechanism (D7):** a simple, secure, mobile-friendly way to share one activity's instructions. Preferred: a revocable, limited link that carries no customer id and exposes only that adventure's sitter-safe instructions. If revocable limited sharing proves disproportionately complex, use a copy-instructions alternative. No sitter accounts and no new designed printable product. No private customer data and no unrestricted premium library access may be exposed.
- **Entitlement:** paid. **Errors:** revoked or expired link shows a neutral "this link is no longer available".

### Journey K: Repeat adventure
- **Entry:** My Passport history, favorites, or the adventure card of a completed adventure. **Rule:** "Do it again" opens the same adventure (same id, optionally another variation) and adds a memory; the unique count and stamps do not change (CODE: repeat counts exist). **Saved:** repeat count and memory. **Outcome:** repeat memories are first-class in Memories.

### Journey L: Recovery and exceptional cases
| Case | Handling |
|---|---|
| Verification email missing | Resend (cooldown), check-spam note, "different email?" help, support link. Never reveal whether an address has a purchase |
| Link expired or used | Plain message and a new-link button; links single-use, short-lived (values set in Phase 5) |
| Different purchase email | Sign in with the email on the Gumroad receipt; fallback to license-key entry (retained) |
| Legacy license-key customer | Existing `/restore-access` key flow stays; after key use the customer can attach an email for future sign-ins |
| Failed purchase verification | 403 reason shown plainly; provider outage (503) never grants or revokes; retry later |
| Refunded or disputed | Premium off at next check, progress kept, message explains and offers support; free features continue |
| Interrupted sync | Local Save kept, retry on reconnect, status shown quietly; merge is order-independent |
| Account switching on a shared device | **Requirement (amendment 5):** the previous customer's private local data (profile, memories, favorites, progress, keepsakes, plans) must not be shown or reachable to the next person, not merely kept out of uploads. Today (CODE `device-owner.ts`) the owner tag only pauses merge and upload; the earlier data stays readable on the device unless the customer chooses "Sign out and clear this device". Phase 5 must make sign-out and account switch clear or partition customer-specific local data by default |
| Cleared browser data | Free: local progress is gone, said plainly. Paid: sign in and synced data returns; photos and keepsakes are not backed up |
| Multiple devices | Both write safely (set union with tombstones, up to 6 retries) |
| Sign out | This device only; default sign-out also clears or hides this customer's private local data (see above); "sign out everywhere" is not built and is not promised |

## 6. Proposed sitemap and navigation

**Rule:** keep every existing URL and add only `/memories`. Rename labels, not routes (avoids redirect, indexing and link risk). Old `/discover`, `/collections`, `/passport` remain canonical.

| Primary destination | Label | Route(s) | Contents |
|---|---|---|---|
| Explore | Explore | `/discover` (paid), `/previews` (public), `/collections`, `/collections/<slug>` | Picked for us, All adventures, Our favorites, collections as filters/shelves (today the Collections tab is separate; merge as a shelf and keep the URLs) |
| My Passport | My Passport | `/passport` | Our dog (profile), progress, stamps, milestones, saved bucket list, plans, history |
| Memories | Memories | **NEW `/memories`** | Written memories, keepsake creation (entitled), repeat memories, downloads |

Secondary (no competing with core): Journal, Guides, Gear, Printables, Packing list, Our Story, FAQ, Contact, Settings and account (`/passport#acct-h`), policy pages, `/unlock`, `/welcome`, `/restore-access` (relabel "Sign in").

| Audience | Header nav | Notes |
|---|---|---|
| Public visitor | Home, Explore Adventures, Journal, Our Story, Sign in, Get your Adventure Passport | As today (CODE `freeNav`) |
| Free user (intro done) | Same plus "My first adventure" | A Passport-lite view of the one stamp; unlock notes in context only |
| Purchased customer | Explore, My Passport, Memories; More: Journal, Our Story, Settings and account, Support | Replaces Discover / Collections / My Passport; purchase actions hidden |
| Returning customer (session valid) | Same as purchased; lands on dashboard | |
| Returning, session lapsed | Public nav plus Sign in; local progress visible but nothing synced is shown | `limitedNav` offline case stays |

Mobile: bottom three-item bar (Explore, My Passport, Memories) plus a menu for secondary links (today's phone menu already lists secondary links under the main ones). Desktop: header with the three, "More" menu for secondary.
Redirects: none required. Collection renames keep slugs (precedent: `five-minute-wonders` retitled "Quick Wonders"). Existing 410 rules and 301s unchanged.

## 7. Screen inventory

Reuse column names existing code. "E" = entitlement, "P" = public, "F" = free (no purchase), "$" = paid.

| # | Screen | Audience | Purpose and required content | Entry | Primary / secondary | E | Empty and error states | Reuse | Depends on |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Home | All | Promise, what you get, free first adventure, price, FAQ | any | Start first adventure / browse previews | P | n/a | `routes/index.tsx` | Creative |
| 2 | Intro profile (quiz) | F | 4 short questions about our dog | Home | Continue / Not sure, skip | P | blocked storage notice | `IntroQuiz.tsx` | Profile spec |
| 3 | First recommendation card | F | Practical info, no steps | Quiz | Accept / Another | P | none eligible: fallback | `FreeStarter.tsx` | Recommender |
| 4 | Adventure (free) | F | Steps, safety, completion | Accept | Complete / Save | P | | `AdventureCard.tsx` | |
| 5 | Completion + stamp + keepsake | F | Stamp, memory line, one keepsake, what the Passport adds | Complete | Make keepsake / Continue | F | photo errors | `CompletionPanel.tsx`, `KeepsakeGate` (changes per D1) | D1 |
| 6 | Previews | P | Selected previews, match | Nav | Open preview / Unlock | P | previews unavailable: local counts | `PreviewsPage.tsx` | |
| 7 | Unlock (purchase) | P | Price, what is included, free vs full, refund | CTAs | Buy / Learn | P | | `routes/unlock.tsx` | Copy phase |
| 8 | Sign in | P | Email entry, link sent, resend, key fallback | Sign in / after purchase | Send link / Use a license key | P | missing, expired, wrong email, rate limited | `restore-access.tsx`, `AccessForm` | D2, Phase 5 |
| 9 | Welcome | $ | Confirmation, short onboarding | First access | Open dashboard / Add dog | $ | provider error | `WelcomePage.tsx` | |
| 10 | Dashboard | $ | Section 8 | Nav / return | Open recommended adventure | $ | first-time, empty, completed, partial | `PaidDiscover.tsx`, `PassportCover.tsx` | Recommender |
| 11 | Explore: Picked for us | $ | Ranked list with one-line reasons, held items with a question | Nav | Open / Another | $ | few suitable: fallback | `DiscoverTabs.tsx` | |
| 12 | Explore: All adventures | $ | Full library, filters, suitability label per card | Nav | Open / Filter | $ | filters empty: "relax these" | `DiscoverPage.tsx`, `FilterPanel.tsx` | |
| 13 | Explore: Our favorites | $ | Saved and loved | Nav | Open | $ | none yet: gentle prompt | `CollectionsFavorites.tsx` | |
| 14 | Collection (shelf) | $ | A collection's adventures | Explore | Open | $ | | `collections.$slug.tsx` | Collections mapping |
| 15 | Adventure (paid) | $ | Intro, time, cost, setting, supervision mode, prep, steps, variation choice, safety, ending | any | Do it / Save / Share with sitter | $ | | `AdventureCard.tsx` | Editorial schema |
| 16 | Complete adventure | $ | Optional enjoyed rating, memory, keepsake, stamp, simple celebration | Complete | Save / Skip | $ | save fails: kept locally | `CompletionPanel.tsx` | |
| 17 | My Passport | $ | Our dog, progress, stamps, milestones, saved, history | Nav | Edit profile / Open | $ | new customer: gentle empty | `routes/passport.tsx` | |
| 18 | Our dog (profile) | $ | Section 9 | My Passport | Save / Cancel | $ | invalid input | `ProfileEditor.tsx`, `OwnerPrefsEditor.tsx` | |
| 19 | Memories | $ | Written memories, repeats, keepsake tools, downloads | Nav | Add memory / Make keepsake | $ | no memories yet | **NEW** (today `PassportSection`, `StoryTimeline`) | |
| 20 | Keepsake maker | $ (F once per D1) | Photo, name, memory line, format | Adventure, Memories | Download / Share | $ | bad photo, too large | `Keepsake.tsx`, `PhotoEditor.tsx` | |
| 21 | Sitter view | Public by link | Instructions only | Shared link | Print | P (token) | revoked | **NEW** | Phase 5 |
| 22 | Account and privacy | $ | Email, sign out, export, delete, "what stays on this device" | More | Sign out / Export | $ | | `AccountIcon`, `passport.tsx#account` | |
| 23 | Refund and recovery help | All | Refund terms, lost access | footer | Contact | P | | `refund-policy.tsx`, `LostCodeHelp` | |
| 24 | Journal, guides, gear, printables, FAQ, policies | All | Existing content | nav | | P | | existing routes | none |

## 8. Dashboard functional specification

Emotional intent: a warm journal cover, not a control panel. Simplified hierarchy (amendment 6): **three things compete for attention, in this order; everything else is secondary and quiet.**

| Tier | Block | Behavior | Data |
|---|---|---|---|
| 1 (primary) | **One prominent personalized adventure** | Top eligible pick with one plain reason ("gentle, indoors, and Biscuit loves sniffing"), the approved variation that fits, and practical suitability visible while the mystery is preserved (time, effort, setting, supervision, supplies; never the steps). Actions: Start, Save for later, Ask for something else | engine rank, profile, today's filters |
| 1 | **Today's circumstances** | Chips: A little time together, Let's explore, Staying inside, I'm a little busy, With our sitter, Surprise us. Temporary presets of today's filters; never written to the profile | session filters |
| 1 | **The evolving Passport** | Stamps earned, one small next step, resume prompt for anything started but not finished. No percentages, no streaks | derived Save |
| 2 (secondary, collapsed or one line each) | Greeting and dog name (first line of the page, not a block); favorites; recent memories; saved for later; profile and preferences link; one or two shelves | Save, profile | |

Greeting: "Good morning, Megan. Ready for something with Biscuit?" The dog's photo shows only if this device holds one, labeled "photo stays on this device"; otherwise a monogram.

**Variety and resuming (amendment 3).** The dashboard must not repeat the same card day after day. Rules: resume an unfinished adventure before suggesting a new one; do not show the same adventure twice within a short window unless the customer saved it or it is a favorite; "Ask for something else" always returns a different suitable option; saved-for-later and favorites are one tap away; revisiting a favorite is a first-class offer once enough suitable variety has been seen. If only a few suitable adventures remain, say so kindly and offer the fallback (section 10.1 step 9).

**Two discovery modes, kept distinct (amendment 7).** *Curated surprise*: a mystery reveal that communicates practical suitability but not the steps ("Surprise us", the dashboard pick, Surprise Me). *Intentional browsing*: All adventures with filters and plain suitability labels, collections and favorites. Neither mode hides a safety restriction.

States: **first-time** (short profile prompt, recommendation from conservative defaults), **returning**, **empty** (no memories or favorites: gentle one-liners, no zero counters), **completed** (revisit favorites, repeat memories), **partial** (some unknowns: held cards carry the one question). Offline or unverified: limited dashboard with local progress and a quiet sign-in line.
Do not: show the whole library, charts, streaks, countdowns, or required daily actions.

## 9. Profile and preference specification

Tone: introducing a favorite companion, not an intake form. Everything optional except what the customer chooses to fill. Most changes save instantly.

**Owner:** first name (NEW), verified email (server-side, sealed; NEW), optional lifestyle (walking, effort, car, budget, prep, supplies: existing `OwnerPrefs`).

**Dog, four distinct concepts (must not share a field):**
| Concept | Meaning | Today | Proposed |
|---|---|---|---|
| Enjoys | Activities the dog likes | `enjoy` (6), `favoriteTypes`, `personality` | Keep; multi-select |
| Rewards | What motivates the dog | none | **NEW `rewards[]`**: treats, toys, praise and affection, play with people, food puzzles, "not sure" |
| Dislikes | What the dog would rather skip | partial via `noiseSensitive`, `people`, `dogs`, `crowds`, `water` | **NEW `dislikes[]`** (soft ranking down), kept separate from restrictions |
| Restrictions and suitability | Hard safety facts | `limitedMobility`, `foodActivities`, `dietaryRestrictions`, `swims`, `carTravel`, `home`, `yard`, `keepInMind`, `restrictions` note | Keep; these are hard eligibility. Unknown is held, never safe |

Other dog fields kept: name (one or several), life stage or age, size, energy (and "varies"), comfort with unfamiliar places (people, dogs, crowds), noise, home type, yard, birthday and adoption dates. Breed stays free text and a soft hint only (never eligibility).
Optional dog photo: device only, never synced or uploaded (consistent with photo privacy). Labeled so on screen.

**Persistent vs temporary.** Persistent: the table above. Temporary (never written to the profile): available time today, weather, budget today, staying inside, going somewhere new, working from home, with a sitter, preparing for alone time. These are session filters (CODE) plus new presets for supervision and alone-time (NEW).
**Defaults when unknown:** conservative (the existing "most cautious answer wins" rule); fewer, safer suggestions; clear prompt to answer the one question that unlocks more.
**Edits:** profile changes update rank immediately; existing progress, memories, favorites and stamps are unaffected (CODE: sets keyed by adventure id).

## 10. Personalization and recommendation requirements

Deterministic, no runtime AI, no machine learning. Existing engine (`engine.ts`: `eligibility`, `rank`, `pickSurprise`) is the base; additions are NEW.

### 10.1 Pipeline
1. **Eligibility (hard).** Exclude any adventure with a known conflict (life stage, size, mobility, owner effort, comfort, food, water, car, home, yard, draft, entitlement). Missing deciding fact then **held** with one question. Safety always wins; preferences and filters never override.
2. **Supervision filter (NEW hard rule).** Each adventure declares a supervision mode (section 14). Together-time is the default. "Independent but supervised" shows only when the owner picked a today preset or profile allows. "Home alone" shows only for adventures authored and reviewed as such, only when the owner chooses "preparing for alone time", and always with the conservative safety block.
3. **Variation selection (NEW, amendments 1 and 2).** Personalization affects both which adventure is recommended and which approved variation is presented. Pick the variation whose tags (reward, difficulty, duration, intensity, environment, preparation) best match the profile and today's filters. **Suitability and safety are checked per variation as well as per core adventure. Never fall back to an incompatible base variation:** if no variation of an adventure passes, the adventure is excluded or held for the customer, not shown in its base form. Never create a separate core adventure for a reward change.
4. **Score.** Existing additive score (profile and owner matches, favorites, feedback, budget, preparation, supplies, seeded jitter); add `rewards` match and `dislikes` penalty (soft).
5. **Today's circumstances.** Soft filters from the entry-point chips.
6. **Repetition control.** Penalize recent completions and recently shown cards; completed adventures only reappear via Repeat or favorites unless the pool is small.
7. **Variety.** Cap near-duplicates by activity type and collection in the top results.
8. **Explain.** One short natural reason from up to three reasons the engine already returns; never expose scores or rules.
9. **Fallback.** If fewer than three eligible: say so kindly, offer relaxing a named filter, offer held questions that would unlock more, and offer a few evergreen gentle options that pass eligibility. Never present an excluded adventure as suitable.

### 10.2 Browsing modes
Picked for us (rank), All adventures (full library, each card labeled suitable, held, or not suitable with the plain reason), Our favorites. Switching modes never removes safety notes; unsuitable items stay labeled, never presented as recommended. Two experiences stay distinct: curated surprise (mystery that shows practical suitability, not steps) and intentional browsing (section 8).

### 10.3 Medical wording
No claim an activity is medically appropriate. Restriction-bearing profiles get one line: follow your veterinarian's advice. Enrichment is never marketed as treating separation anxiety.

### 10.4 Feedback
Three optional choices after an adventure: Loved it, Pretty fun, Not our thing. Today two values exist and feed rank (`liked`, `not-for-us`). Adding a third neutral value is an additive Save change and small (NEW). Effect: loved raises similar types; not our thing lowers and hides from Picked for us only (still in All adventures). If this grows beyond that, keep favorites and explicit profile preferences only.

## 11. Adventure identity and variation model

- **Identity:** permanent id `adv-xxxxxx` (CODE). One core adventure per id. Collections are tags on the card; an adventure may be in several without duplication (CODE).
- **Variation:** a reviewed, authored option inside one adventure (reward, difficulty, duration, intensity, environment, preparation, optional components), carried as tagged data. Phase 3 defines the field list; Phase 5 maps it to schema v3. Existing 258 variations are free-form text today.
- **Variation safety (amendment 2):** each variation carries its own eligibility facts (supervision mode, intensity, supplies, ingestion or choking considerations, life stage, mobility). Eligibility is evaluated on the variation actually shown. There is no automatic fallback to a base version that the profile excludes.
- **Completion:** completing adventure X once earns its stamp and raises unique count; repeats add memories and a repeat count only (CODE).
- **Library consolidation (117 to about 60):** each retired card keeps its id as a **legacy alias** that resolves to either (a) a surviving card it was merged into, recorded as `mergedInto`, or (b) a hidden "retired" card still readable by customers who completed or saved it. Never delete a record that appears in any customer's Save.
- **Provisional collection structure (7) vs current 25 curated:**

| Proposed | Closest existing (slug) |
|---|---|
| Little Dates Together | Doggy Date Club (`doggy-date-club`), Life Together (`our-story`) |
| The Curious Explorer | The Curious Explorer, City Explorers, The Great Outdoors |
| Play, Learn & Bond | The Playful Pup, Creative Companions, Taste & Treat |
| Cozy Days In | Rainy Day Club, Home Sweet Home, Apartment Adventures |
| Life in the Slow Lane | The Golden Years, The Gentle Soul, After Hours |
| Busy Days & Little Breaks | Quick Wonders (`five-minute-wonders`), Adventures Without Spending |
| Days Worth Remembering | Holidays & Celebrations, Birthday and Gotcha Day, Seasons Together, Little Splurges |
| (no home yet) | Beach Days & Waterside, Road Trip, Camping, Puppy's First Chapter, Rescue & New Beginnings: Phase 3 decides whether they become filters or fold in |

The collection page slugs are indexable (`/collections/<slug>`); retain slugs or 301 (section 16).

## 12. Free versus paid entitlements

| Capability | Free | Full Passport ($19.99) | Today (CODE) | Status |
|---|---|---|---|---|
| One personalized adventure with steps | Yes | Included | Yes | match |
| Intro stamp | Yes | Included | Yes | match |
| One personalized keepsake for the free adventure (edit, regenerate, download; no watermark) | Yes (approved D1) | Keepsakes for every adventure | Free = static example only | Direction approved; build NEW (Phase 6) |
| Previews of the larger library | Yes | n/a | 50 teasers | match |
| Account or registration to start | No | Email verified | None / key | matches direction |
| Editable profile and dashboard | Local profile only | Synced, personalized dashboard | Local / synced | gap (dashboard NEW) |
| Complete library, variations, collections | No | Yes | Yes (library) | variations NEW |
| Favorites, progress, stamps, written memories | Local | Synced | Yes | match |
| Keepsake creation (unlimited) | No | Yes | Yes | match |
| Sync | No | Supported | Yes (UNVERIFIED live) | |
| Repeat adventures | n/a | Yes | Yes | |
| Sitter share | No | Yes | None | NEW |

Reconciliation: do not lead with adventure quantity (D5): move the marketing promise to personalization, enjoyment and memory, and update counts and collection claims only after Phase 3 sets the final portfolio (public copy says "Over 100" today). Prior customers keep their purchased entitlements and progress. Do not promise perpetual updates (existing P9). Free is one adventure and the keepsake associated with it; editing, regenerating and downloading that keepsake is unlimited and has no watermark; no additional free adventures or keepsakes. Free-to-paid: the device Save merges into the customer record at first verified access; attribution is Gumroad's (affiliate links, discount codes), not the site's.

## 13. Memory, progress and reward relationships

- **Adventure completion** adds the id to `done` (timestamped set). **Stamps** and **milestones** are derived from `done` plus named stamps and are recomputed, never stored, so nothing is awarded twice (CODE).
- **Memories**: a text of up to 280 characters per entry, optional; one adventure can have several (repeats). Memory Maker needs notes on three different completed adventures (CODE).
- **Keepsakes** carry a headline, dog name, date and memory line (140 chars); they live on the customer's device or download; the Save stores no image.
- **Favorites** and **saved** are separate sets; **feedback** is separate again (ranking input only).
- **Milestones (superseded by section 24: 1, 5, 10, 20, 30, 40, 50).** Thresholds 1, 5, 10, 20, 30, 50, 75 were capped to library size. A library of about 60 makes 75 unreachable: Phase 3 must set thresholds for the final count (NEW; `ALL_MILESTONES` in `progress.ts`).
- **Collection Complete** needs a curated collection with three or more cards, judged against current membership. Merging or removing cards can change who has completed a collection; adding cards can unearn one. Plan alias handling before consolidation.
- No streaks, points, rankings, timers.
- **Grandfathering (D6):** earned stamps, milestones and collection awards are never removed because the library is reorganized. Earned rewards are preserved with the alias and legacy rules in sections 11 and 16.
- **Synced vs device-only (amendment 4):** synced: profile, progress, favorites, saved, written memories, stamps, feedback, custom collections. Device-only: photos, keepsake images, a profile photo. The Memories screen stays visually meaningful without images (Journey F) and never implies images are backed up.

## 14. Busy-owner and sitter requirements

Supervision modes (NEW, schema field with controlled values): `together`, `independent-supervised`, `home-alone`. Default `together`. **Update (section 24): no home-alone activity core is authorized; the library uses "together" or "together with active supervision" only.**
- **Home alone:** deliberately conservative. **Conditional on evidence (D8):** included only if credible evidence and responsible editorial judgment support a specific unattended activity; no target quantity; unsupported activities are deferred, possibly leaving only a preparation-and-comfort category or none. Never labeled universally safe. Excludes unfamiliar chews, homemade puzzles, ingestibles, anything with foreseeable choking or ingestion risk. Emphasizes known behavior, established routines, appropriate environment and rest. Authored only with the Phase 3 evidence base and safety review. Never marketed as a treatment for separation anxiety.
- **Independent but supervised:** owner nearby and able to intervene; one visible supervision line on the card.
- **Sitter-friendly (D7):** an authored flag meaning a trusted caregiver can run it with no private knowledge. Shared as a simple, secure, mobile-friendly instruction view or, if revocable limited sharing is disproportionately complex, a copy-instructions alternative (Journey J). No sitter accounts, no new designed printable product, no private profile, photos, email, memories or unrestricted premium access exposed. No existing share feature covers this (CODE: only share-of-keepsake exists). What a sitter instruction may carry versus what stays individualized caregiver guidance is set in the Phase 3A research foundation.
- Do not force keepsakes onto practical enrichment; the ending type is per adventure.
- Busy-owner entry points use today's filters (time, effort, supervision mode) and never change the profile.

## 15. Existing functionality preservation requirements

| Function | Keep | Verification status |
|---|---|---|
| Gumroad purchase, $19.99, 14-day guarantee | Keep | Product live; configuration DOC; recipient flow UNVERIFIED |
| Complimentary partner access | Keep; works with the new email flow (D2) | Seller side verified; recipient UNVERIFIED |
| Affiliate links and 15% / 30% | Keep | Gumroad discount codes in place; commission behavior UNVERIFIED |
| Purchase verification (24 h recheck) | Keep | CODE; live Gumroad edge cases UNVERIFIED |
| Existing sessions (`pp_session`, 30 days) | Keep, extend | CODE |
| Legacy license-key recovery | Keep as fallback | CODE |
| Adventure discovery, saved, completion, memories, stamps, milestones | Keep and adapt | CODE; fake-server tests only for sync |
| Keepsake creation (device-only photos) | Keep; free allowance per D1 | CODE |
| Printables, itineraries, packing, `.ics` reminders | Keep | CODE (printables DOC-verified 2026-11-30) |
| SEO content, sitemap, 410/301 rules | Keep | CODE/LIVE |
| Analytics, consent, privacy controls (export, delete, sign out) | Keep; privacy page must add email storage | CODE |
| Refund handling | Keep | CODE (403 on refund) |
| Customer support | Keep (`/contact`, support email) | CODE |
| Existing mobile behavior | Keep; PWA stays off | CODE (`PWA_ENABLED=false`) |

Rule: do not assume a documented feature works; each row's verification status above is the status to carry forward.

## 16. Migration considerations

| Concern | Finding | Approach |
|---|---|---|
| Existing customers | Customer count UNVERIFIED. Gumroad Sales showed no orders on 2026-11-30 19:20 ET; Blobs not queried | Count customers from Blobs before any change; treat every record as real |
| Progress and ids | Save v2 keys everything by adventure id | Legacy alias map; never drop an id present in any Save |
| Saved, favorites | Sets of ids | Resolve aliases at read; display retired cards read-only |
| Stamps, milestones, collection completion (D6) | Derived from `done` and current membership | **Grandfather** earned stamps, milestones and collection awards: keep a record of earned awards or alias handling so a reorganization never removes an earned reward; recalculate forward only |
| Purchase promises (D5) | `/unlock` says "Over 100 adventures" and "25 themed collections" (LIVE); preview and FAQ counts are also tied to the library (DOC); guarded by `LIBRARY_CLAIM_MIN` and `brand-copy.test.ts` | Decide wording and Gumroad product text before consolidating; buyers before the change keep access to everything they bought (D5) |
| URLs, indexing | Adventures have no individual URLs (CODE routes); collection pages `/collections/<slug>` and Journal articles are indexed and linked by Pinterest | Keep slugs; 301 any retired collection to its closest; no new 410 for live pages |
| Internal links, marketing | Pins and Journal point at `/collections`, `/previews`, Journal slugs | Inventory destination list before release (Pinterest register in project docs) |
| Email binding (D2) | Existing records hold no email | Phase 5 evaluates a verified Gumroad purchase notification or webhook first; license key stays the recovery fallback; one customer per purchase hash, no duplicates |
| Local to account | Device Save merges at first verified access | Keep existing merge; owner tag prevents cross-customer merge |
| Free local data after changes | Local Saves use ids and schema v2 | Keep v2 readable; version up additively |

## 17. Dependencies between upcoming workstreams

```
Phase 2 Blueprint (this) -> approvals D1..D8
   |-> Phase 3 Adventure research and editorial (needs: supervision modes, variation tags, rewards taxonomy, library target, collection structure, safety rules)
   |-> Phase 5 Technical architecture (needs: D2 auth approach, email provider choice, sitter share mechanism, schema v3 scope, migration plan)
   |-> Phase 4 Creative direction (needs: sitemap and screen inventory, dashboard hierarchy; independent of Phase 3 content)
Phase 3 + Phase 5 -> Phase 6 Implementation (auth, dashboard, recommender, migration)
Phase 6 -> Phase 7 QA and release -> Phase 8 Marketing and revenue validation
```
Independent now: Phase 3 evidence research; Phase 4 creative direction; provider and cost research for email (Phase 5 investigation). Blocked on another spec: authentication engineering (needs D2), recommendation integration (needs Phase 3 taxonomy), data migration (needs Phase 3 final library and alias map), dashboard engineering (needs Phase 4 and the recommender spec), QA (needs all).

## 18. Decisions and authorizations

**Product decisions** (direction recorded; none authorizes a live change):

| # | Decision | Status |
|---|---|---|
| D1 (**superseded 2026-12-02; see section 23**) | One complete free personalized keepsake experience for the free adventure: edit, regenerate, download; limit the adventure and keepsake entitlement, not generation attempts; no mandatory registration or payment; no intrusive watermark | **Approved for the specification.** Build is Phase 6 |
| D2 | Investigate passwordless email access on existing infrastructure; prioritize a verified Gumroad purchase notification or webhook; license key stays as recovery fallback; architecture, security, provider and cost are Phase 5 deliverables | **Direction approved; investigation in Phase 5** |
| D3 | The repository stays **public** through development, implementation and QA (owner amendment 2026-12-02; the consultant's review uses the public repo). Owner acknowledges the temporary exposure of premium content and accepts the risk. Do not change visibility during current phases. Never commit credentials, API keys, customer information or private records. Before any visibility change, verify Netlify deployment and all integrations keep working. Privatize as a scheduled **Phase 7** task after the consultant's final review and explicit owner authorization. Privatizing does not remove content already downloaded or copied | **Resolved. Not an open decision.** |
| D4 | Existing testimonials, names, ratings and early-tester social proof are confirmed authentic by the owner and stay as is (owner amendment 2026-12-02). Keep representing the feedback accurately as early tester feedback; do not remove, rewrite or redesign it merely because testers are not paying customers. Maintain attribution and existing consent documentation where available | **Resolved. Not an open decision.** |
| D5 | Adventure quantity stops being the primary marketing promise; update counts and collection claims after Phase 3 sets the portfolio; preserve prior customers' entitlements and progress | **Approved** |
| D6 | Grandfather earned stamps, milestones and collection awards | **Approved** |
| D7 | Simple, secure, mobile-friendly sitter instruction sharing; no sitter accounts; no new designed printable product; copy-instructions fallback if revocable sharing is disproportionate; no private data or unrestricted premium exposed | **Approved direction; mechanism in Phase 5** |
| D8 | Home-alone content conditional on credible evidence and responsible editorial judgment; no target quantity; defer what cannot be responsibly established | **Approved; evidence review in Phase 3A (see research foundation)** |

**Owner authorizations still needed** (separate from the decisions above; none has been given or acted on):
1. Any live change to the website, including the keepsake gate, copy, sign-in or sharing, when implemented.
2. Any Gumroad settings or webhook configuration (D2).
3. Choosing and paying for a transactional email provider, if any (Phase 5).
4. Repository visibility change (scheduled Phase 7, after the consultant's final review). Verify Netlify and integrations first.
5. Any change to customer records or the production data store, including the migration.
6. ~~Editorial and qualified-professional review spend~~ **Not required** (Final Owner Correction 2026-12-02). No external review, quotation, consultation or related expenditure is needed for release; no "reviewed by" claim may be made without an actual review.

Minor decisions already made (recorded): keep routes, change labels; add only `/memories`; three-value feedback; supervision default is together; dog photo stays device-only; no new analytics events until Phase 5.

## 19. Source references

Repository (all at 565227ad): `docs/ARCHITECTURE.md`, `PRODUCT-SPEC.md`, `DECISIONS.md`, `LIBRARY-INVENTORY.md`, `INTRO-AUDIT.md`, `AUTH-DECISION.md`, `CUSTOMER-DATA.md`, `PREMIUM-IN-REPO.md`, `GUMROAD-SETUP.md`, `TRANSFER-INVENTORY.md`, `EMAIL-NUDGES.md`; `AGENTS.md`.
Code: `src/passport/{engine,profile,progress,schema,starter,quiz,sync,keepsake/*}.ts`; `src/server/passport/{api,provider,session,store,bundled-library,previews}.ts`; `netlify/functions/api.ts`; `src/components/shell/nav-items.ts`; `src/components/passport/*`; `src/components/site/{WelcomePage,EarlyTesters}.tsx`; `src/routes/*`; `src/config/{brand,commercial,testimonials}.ts`; `content/{adventures,collections.yml,stamps.yml,achievements.yml,testimonials.yml,journal}`; `private-content/premium/`.
Live: `https://www.pawsandpassage.com/unlock` (read 2026-12-02).
Project (Website Flipping) docs used for context: `claude/complimentary-access-test-results-2026-11-30.md`, `claude/gumroad-integration-handoff-2026-11-28.md`.
Drive: folder "Paws & Passage" and private premium and free adventure documents exist (titles only, contents not opened here).

## 20. Phase completion and handoff requirements

Phase 2 is **closed** on the product decisions above (consultant amendments plus the owner's D3 and D4 amendment). This file and `PAWS_AND_PASSAGE_RELEASE_TRACKER.md` still need to be committed to `docs/` by whoever has repository write access.
Handoff must state: location of both files; what was confirmed in code; discrepancies (section 18 and 3.4); approvals needed; the Phase 3 dependency list (supervision modes, variation tags, rewards taxonomy, library target and collection structure, safety standards, milestone thresholds); limitations.
Limitations of this phase: repository read-only (files saved locally, not committed or pushed); no tests or builds run; premium adventure text intentionally not read; Netlify Blobs and Gumroad dashboards not queried (customer count and live sync behavior unverified); only `/unlock` was fetched from the live site; Drive materials listed, not opened.

## 21. Phase 3B portfolio amendments (2026-12-02)

Editorial direction recorded with `PAWS_AND_PASSAGE_ADVENTURE_PORTFOLIO.md`; nothing implemented, tested or deployed.

- **Portfolio shape (superseded by section 24: fixed 54 cores):** 64 core adventures in the seven working collections (inside the 50 to 75 range; no collection added); 117 legacy IDs all mapped; 6 new core concepts; 9 free introductory adventures.
- **Balance (directional):** about 45/40/15 shared/enrichment/quiet and about 30/45/25 gentle/moderate/lively engagement; see the portfolio section 1 for the proposed result and the honest variance. Physical demand is kept as a separate suitability attribute.
- **D8:** no unattended enrichment; a preparation-and-comfort resource sits outside the adventure count.
- **Personalization:** distinguish unknown preference from unknown safety-critical information; food compatibility is a nuance, not a blanket exclusion; a failed variation never falls back to an unsuitable base version.
- **Primary audience hypothesis:** owners in their 20s and 30s with dogs about 1 to 4 years, with new puppy and recently adopted dog owners as a secondary audience; to be validated by customer behavior. The identity stays inclusive and seniors are fully served. Phase 8 marketing segments: young adult dog owners; new puppy and recently adopted dog owners; established owners wanting to break routine; senior dog owners seeking memories and gentle experiences. Same product, not separate products or website features.
- **Migration requirement (Phase 5):** stamps, milestones and collection awards are derived from completed IDs over the current library; consolidation must keep legacy IDs counted or snapshot earned rewards. Never remove earned stamps, milestones or awards.
- **Held (internal content checks decide; no external review required):** see portfolio section 12 (H1 to H10).



## 22. Phase 3C.1 amendments (2026-12-02; specification only)

- **SUPERSEDED by section 24 (twelve-candidate personalized preview pool; no complete free adventure).** The free intro pool was nine: Toy Showdown, Cover Star, Listening Post, Living Room Campout, Dog's Choice Walk, Scent Trail Detective, Taste-Off, The Firsts Jar, The Weekend Wander. Handshake Club and Ball & Retire leave the pool (they stay in the paid portfolio).
- Milestones are fixed unique-adventure thresholds 1, 5, 10, 20, 30, 40, 50; earned stamps, milestones and awards are grandfathered.
- Variations are complete authored alternatives with structured suitability and supervision fields; a variation that fails the dog's facts is excluded, never replaced by the core steps.
- Supervision vocabulary: "together" or "together with active supervision"; no unattended objects; sitter instructions are shareable without the private profile.
- Future-phase requirements (Phases 4, 5, 7, 8) and the partner and launch acquisition amendments are recorded in the release tracker. Editorial standards: `PAWS_AND_PASSAGE_SIGNATURE_ADVENTURES.md` section 10.

## 23. Commercial conversion amendment (2026-12-02; specification only)

Supersedes any earlier text in this blueprint that describes a complete free adventure or free keepsake (including the D1 direction). The free experience is a **personalized adventure discovery**: quiz without payment or mandatory registration, then a genuine recommendation, title, synopsis, why-it-suits explanation, time, cost, preparation and suitability information, and a partial preview. Complete instructions, personalized variations, completion, rewards and keepsake creation require purchased access. Direct purchase remains; $19.99 one-time; no subscription, artificial urgency, deceptive scarcity or mandatory pre-result email capture; previously revealed free experiences and purchased legacy entitlements are preserved subject to safety corrections. Phase 4 to 8 requirements, revenue objectives, safeguards and risks are recorded in `PAWS_AND_PASSAGE_RELEASE_TRACKER.md` (section "Master roadmap amendment"). Phase 8 is renamed Goal-Driven Marketing Operations & Revenue Validation. This is a commercial hypothesis to validate with real behavior.

## 24. Phase 3C.2 Stage B: final adventure library (2026-12-02; editorial specification only)

Source of truth for the adventures: `PAWS_AND_PASSAGE_FINAL_ADVENTURE_LIBRARY.md`. Where an earlier section of this blueprint conflicts, this section and section 23 govern. Nothing here is implemented, tested or deployed, and no veterinary or behavior-professional review has occurred.

- **Library (fixed):** 54 core adventures in seven collections (Little Dates Together 8, The Curious Explorer 9, Play, Learn & Bond 11, Cozy Days In 9, Life in the Slow Lane 6, Busy Days & Little Breaks 6, Days Worth Remembering 5). Six cores were replaced by the amendment (Park Play Day, The Doggy Ball Pit, The Indoor Activity Arcade, The Treasure Basket, The Trick of the Day, The Backyard Festival). The `A01` to `A54` references are temporary production references; stable IDs use `lib-<slug>` and variation IDs `<core>-V-<slug>`. Status (corrected under the Phase 3 Closing Decisions): 53 cores have editorially complete content (52 fully complete; A22 partially held), **A26 The Big Ball Game is held** and excluded from customer-facing counts; 184 authored editions are editorially complete, 2 (A22 indoor and edge-access ball-pit editions) are pending equipment-specific safety verification, and 4 are held (A22 outdoor; A26 all three). Provisional marketing count: "50+ adventures".
- **Entitlement (current decision, supersedes D1):** new unpaid visitors get the $19.99 price, an optional quiz, a personalized recommendation, synopsis, reasons it suits, time, cost, preparation and suitability details, a partial preview, and genuine Passport and keepsake examples. Complete instructions, authored editions, completion, rewards and personalized keepsake creation are paid. Direct purchase without the quiz remains. No registration before the quiz result; no artificial scarcity, countdowns or hidden pricing; no premium instruction text sent to unpaid visitors; profile and selected adventure persist through checkout (Phase 5 and 6). Previously revealed legitimate free experiences and previous paid entitlements are preserved subject to safety corrections.
- **Preview pool (fixed, twelve):** A01 Coffee for Two, A07 The Mystery Afternoon, A11 The Little Day Trip, A17 Park Play Day, A18 The Play Style Menu, A19 Nosework Night, A22 The Doggy Ball Pit, A29 Living Room Campout, A37 The Indoor Activity Arcade, A39 Adventure Comes to You, A44 Seven Minutes Together, A50 The Firsts Jar. Replaces the ten-, nine- and eight-candidate pools. **Conditional rule:** if the actual ball-pit editions of A22 are unavailable at launch, A22 is excluded and A20 Teach Me Something New is the fixed replacement (no alternative). Equipment needs and costs are shown before purchase; equipment-based adventures are never automatically preferred; eligibility precedes preference.
- **Milestones and stamps:** 1, 5, 10, 20, 30, 40, 50 unique completed cores (the 75 milestone is superseded). Completable cores 53 if A22 counts through its floor-level edition, otherwise 52 (A26 held and excluded), margin of three or two over 50; milestones are optional; held content is excluded from denominators; the claim that all twelve stamps are reachable is unreconciled and is a Phase 5 dependency. Twelve stamps and the existing keepsake families are reused; no new keepsake subsystem, PDF export, photo editor or cloud photo storage.
- **Legacy:** all 117 IDs mapped as a provisional migration inventory; 12 are proposed equivalents (not approved for automatic completion migration until complete original and successor instructions are compared in Phase 5), 52 incorporated and 53 legacy-only (neither grants completion of unrelated experiences). The six replacement cores have no legacy completion mapping. Earned stamps, milestones, memories, favorites and purchased access are preserved (Phase 5 migration, including a snapshot of derived achievements).
- **Safety:** H1 to H10 unchanged and unauthorized. No home-alone activity core is authorized. Optional familiar chews are accepted only with a complete no-chew alternative and every H5 restriction, with no universal chew recommendation. Open reviews are in library sections 11 and 15.
- **Commercial and marketing direction preserved:** Phase 4 (conversion design with the adventures as hero), Phase 5 (measurement from visit to verified purchase and refund, secure server-side entitlement, no new marketing platform), Phase 6 (approved scope only), Phase 7 (QA, launch readiness, about 50 prepared launch prospects), Phase 8 (Cowork as the coordinating marketing department within authorized boundaries; one complimentary Passport per approved partner, 15 percent audience discount, 30 percent affiliate commission; replaces founder-managed task-by-task marketing). The roadmap and phase list are unchanged; no phase is added.
- **Owner decisions: resolved** by the Phase 3 Closing Decisions (library section 15). No owner approval for external review is needed: the Final Owner Correction removed mandatory external professional review.

## 25. Phase 3 closing decisions and carried-forward dependencies (2026-12-02; editorial closure only, not release approval)

Phase 3 is editorially closed. Full wording is in library section 15 and the release tracker; nothing is implemented, tested, deployed or professionally reviewed.

- **Held and pending content:** A26 is held and excluded from customer-facing counts, recommendations, previews, collection-completion requirements and promotion. A22's actual ball-pit editions are pending equipment-specific safety verification; no ball-pit experience is advertised until approved, and a ball-pit title or preview must not imply one when only the floor-level alternative is available. Conditional pool rule: A22 out and A20 in if ball-pit editions are not released at launch.
- **Eligibility requirements for Phase 5 (implemented in Phase 6, verified in Phase 7):** missing safety-critical information is never confirmed suitability; missing preferences are not dislikes; missing restrictions are not confirmed absence; no incompatible base-edition fallback; one compatible-looking edition does not grant global eligibility; conditional eligibility needing clarification is distinct from confirmed eligibility; public browsing works without the quiz; no-match states are honest and helpful. Replace any blanket recently-adopted exclusion with an individualized distinction; time since adoption is context, not prohibition or clearance. Investigate the near-full eligibility reported for skipped-question visitors. The editorial profile simulations are preliminary estimates, not verified coverage.
- **Migration and rewards (Phase 5):** compare complete original and successor instructions before approving any of the 12 equivalent completions; incorporated and legacy-only mappings never credit unrelated experiences; preserve entitlements, history, favorites, memories, stamps, milestones and collection achievements without deleting original completion IDs; reconcile stamp reachability with the actual reward-derivation logic (Beach Explorer, Memory Maker, Adventure Legend); prevent duplicate legacy and successor credit.
- **Professional review (corrected):** mandatory external veterinary and behavior-professional review is **not** a release requirement; independent professional review has not occurred and no endorsement is claimed. Safety relies on the research-informed requirements, internal content checks, the general recreational-product disclaimer and proportionate activity-specific precautions; a disclaimer never overrides an identified hazard, and unresolved material safety concerns keep the affected activity or edition held. A26 stays held; A22 stays subject to equipment-specific internal verification without mandatory external approval.
- **Old 100+ adventure claims:** reconcile existing public claims (live /unlock page, Pinterest pin 027 and related counts) with the provisional "50+ adventures" in Phase 6 coordinated implementation and Phase 7 release preparation.
- **Affiliate Partner Agreement (future):** Phase 7 standardized, professionally reviewed agreement with electronic acceptance covering the 30 percent commission, 15 percent audience discount, one complimentary Passport, Gumroad tracking, fees and refunds, no mandatory posting, minimum sales or exclusivity, disclosures, truthful conduct, termination, intellectual property, independent relationship and possible assignment; verify Gumroad transfer and affiliate terms; Phase 8 records acceptance and agreement version in Cowork's partner onboarding using existing Google Drive and email infrastructure, with no custom affiliate platform and no negotiation without owner approval. No legal document has been drafted.
