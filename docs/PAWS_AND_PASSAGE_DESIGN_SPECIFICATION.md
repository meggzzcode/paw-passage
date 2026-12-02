# Paws & Passage: Design Specification (Phase 4)

Status: delivered for independent consultant review. Production commit inspected: `565227ad77c9e606907ba32ab879e7d4b19e0bfc` (origin/main, 2026-11-30, "UI tweaks: grey secondary purchase button..."), confirmed as the latest by `git fetch` on 2026-12-02.
Companion: the isolated, clickable prototype in `design-prototype/` (open `index.html`; hash routes such as `#/home`) and about 185 rendered screenshots in `design-prototype/screenshots/`.

Scope guard: nothing in production was changed. No commit, push, deploy, payment, email, customer or affiliate contact, or asset purchase occurred. The shared Blueprint and Release Tracker were not edited (Phase 5 runs in parallel); a proposed tracker update is in section 17.

**Prototype is not implementation.** Everything here is visual and interaction behaviour on mock data. Mock owner "Sam", mock dog "Juno", mock history. The Buy button charges nobody, "Send my sign-in link" sends nothing, quiz routing is a stand-in, not the Phase 5 recommendation engine.

---

## 1. Design decisions

1. One direction: modern editorial lifestyle, warm cream and sage, serif headlines, quiet travel-journal touches (dashed stamp ring on the logo, stamps, a dotted divider). No paper textures, no faux-torn edges.
2. Public header: Adventures, How it works, Journal, Our story, Sign in, and an emphasised **Get the Passport** button. Mobile: wordmark plus a labeled **Menu** button; purchase action is inside the menu. No public bottom nav.
3. Paid header (desktop): Explore, My Passport, Memories, a "More" menu and a profile chip. Paid mobile: persistent bottom nav, three text-labelled items. No purchase buttons anywhere in the paid shell.
4. Two primary actions on the homepage hero: quiz (filled) and direct purchase (outlined). The quiz is optional and collects no email.
5. The free offer is a **personalized preview only**. No new free complete adventure, keepsake or stamp is depicted anywhere. The completion screen exists only in the paid area.
6. Locked content uses neutral blurred placeholder bars (empty `<i>` elements), never real text behind CSS blur.
7. Seven collections appear everywhere as a balanced grid (4 + 3), never a carousel, with no counts.
8. Progress is one quiet line ("12 adventures enjoyed together"). No streaks, leaderboards or stat tiles.
9. Testimonials: three of the existing approved entries, wording, names and ratings unchanged, under the heading "Lovely words from dog lovers."; no "Early tester" label; no verified-purchase claim; no aggregate. (Owner confirmation 2026-12-02: genuine, personally obtained.)
10. Commercial safeguards (spec section 32): no countdowns, scarcity, counters, popups, forced registration or guilt copy. The refund line shown is the confirmed live term (section 4).

### Decisions made outside the written prompt (recorded per section 33)

| # | Decision | Reason |
|---|---|---|
| D1 | Typography is **Fraunces (serif) + Figtree (sans)**, not Playfair Display + Inter. | The prompt says to retain existing licensed fonts that give an editorial serif plus readable sans. Fraunces (OFL file in `public/fonts/`, status VERIFIED in `docs/DESIGN-ASSET-LICENSES.md`) is bundled but currently unused; Figtree is in use and has an OFL file. Nothing needs downloading. Bricolage Grotesque and Caveat are retired from the interface. |
| D2 | Added token **control border `#7A8473`** (3.59:1 on page, 3.81:1 on card). | The specified border `#DDDCD2` is 1.27:1, fine for decoration but it fails the 3:1 non-text contrast needed to identify inputs, option tiles and chips. `#DDDCD2` is kept for decorative dividers and card edges only. |
| D3 | Added **focus ring `#2F4A8A`** (7.82:1) and **error tint `#F6E9E6`**, plus a warm caution tint `#F3E8D5` with text `#5E4318` (7.55:1). | A focus ring that is distinct from the green and sage brand colors; a non-color-only background for error and caution notes. |
| D4 | Hero and card imagery uses the six AI-declared concept images, labelled "Illustrative image". | They are the only people-and-dog "shared activity" images in the repo (see section 4). Genuine CC0 dog photographs are used where they fit. |
| D5 | Paid adventure detail uses **placeholder step text**, labelled as such. | The repo is public until Phase 7. Premium instructions must not appear in a public or shared artifact. Structure, order and states are exact; wording is marked layout sample. The public excerpt and synopsis text are the approved library text. |
| D6 | Browse and Explore show a **6-adventure sample**, not 54. | Enough to demonstrate every card state. Filters operate on the sample. |
| D7 | Collection one-line descriptions are written from the library's collection summaries. | Needs owner copy approval; counts deliberately omitted. |
| D8 | Account switching/signing out/deleting use a native `<dialog>`. | Real semantics, focus trap and Esc handling for free. |

---

## 2. Inventory: retain / adapt / replace

Inspected from the repo at the production commit. **Limitation:** paid screens are behind a purchase and cannot be viewed live. They were inspected from `src/components/passport/*`, `src/routes/*` and content files. The live public home page was viewed (it still shows the older "What shall we do today?" layout).

| Asset | Where | Verdict | Notes |
|---|---|---|---|
| Wordmark and mark | `src/components/shell/Logo.tsx` (paw inside a dashed ring) | **Retain** | Drawn in code. Reused as the only icon motif in the stamp artwork. |
| Fonts | `public/fonts/` (Fraunces, Figtree, DM Sans, Bricolage Grotesque, Caveat; OFL texts present) | **Adapt** | Fraunces and Figtree become the pair. Retire Bricolage, Caveat, DM Sans from the UI. Housekeeping: `src/styles.css` cites `docs/recovery/FONT-LICENCES.md`, which does not exist. |
| Color tokens | `src/styles.css` (oklch ivory, deep green, red-terracotta button) | **Replace** | New tokens, section 3. The saturated red primary buttons ("Reveal your adventure") are retired in favour of sage. |
| Shared UI | `src/components/shell/Button, Card, SiteHeader, MobileNav, SiteFooter` | **Adapt** | Restyle to the new tokens; restructure nav items. |
| Adventure card | `passport/AdventureCard.tsx`, `PreviewCard.tsx` | **Adapt** | Add state badges (picked, completed, saved, check first, not a match). |
| Quiz | `passport/IntroQuiz.tsx`, `DiscoverToday.tsx` | **Replace** | Becomes the five-step quiz with unknown/skip handling (section 9). |
| Match result | `passport/PreviewMatch.tsx`, `RevealFoil.tsx`, `RevealSurface.tsx`, `FreeStarter.tsx` | **Replace** | The reveal-foil and free-first-adventure flow belongs to the obsolete free-completion model. |
| Stamp artwork | no standalone stamp asset files; stamp slugs in `content/stamps.yml` (12), art generated in code | **Adapt** | Prototype redraws a stamp from the logo mark. Production should reuse the existing art; confirm in Phase 5. |
| Milestones | `content/achievements.yml` (legacy thresholds 1, 5, 10, 20, 30, 50, 75, plus collection-complete) | **Retain, revise** | Fixed thresholds for new customers: 1, 5, 10, 20, 30, 40, 50 unique completed adventures; 75 dropped; repeats do not count; earned milestones preserved. Phase 5 decides derivation and migration. No name exists for 40. |
| Keepsakes | `src/components/passport/Keepsake.tsx`, `PhotoEditor.tsx`; examples in `public/examples/` (7 families + before/after) | **Retain** | Reuse the editor and families; restyle surround only. |
| Photography | `src/assets/concept/*` (6, AI-declared per C2PA), `public/examples/*` (CC0 dog photos), `public/demo/*` (old UI screenshots) | **Adapt / Replace** | Concept images: use only labelled illustrative until licence is verified. `public/demo/*` shows the old UI: replace with prototype-derived screenshots. |
| Testimonials | `content/testimonials.yml`, `src/config/testimonials.ts` (10 approved, no label field used) | **Retain** | Wording unchanged. Owner confirmed authenticity; no label needed (07A). |
| Footer and policy pages | `refund-policy`, `terms`, `privacy`, `disclaimer`, `faq`, `contact`, `our-story`, `journal` | **Retain** | Existing items only. Footer wording to update (section 13). |
| Routes | `src/routes/*` | **Retain / adapt** | Mapping in section 11. |
| Icons | `lucide-react` is the only icon library | **Retain** | Prototype icons are lucide-style inline SVG; no second icon system. |

---

## 3. Design tokens

| Token | Value | Use | Contrast (on page `#F8F5EE` / card `#FFFCF6`) |
|---|---|---|---|
| `--bg` | `#F8F5EE` | page | n/a |
| `--card` | `#FFFCF6` | cards, inputs surround | n/a |
| `--sage-soft` | `#E7E9DD` | panels, selected tiles, soft surfaces | n/a |
| `--primary` | `#53694B` | primary action, links | 5.53 / 5.88 (white text on it: 6.02) |
| `--primary-hover` | `#42563B` | hover | white text 8.00 |
| `--text` | `#333A31` | body | 10.77 / 11.45 |
| `--text-2` | `#626A5E` | secondary | 5.15 / 5.48 (4.57 on sage) |
| `--border` | `#DDDCD2` | **decorative** dividers and card edges only | 1.27 |
| `--terracotta` | `#BF9276` | **decorative only** (stamp inner ring, dotted divider). Never text. | 2.54 |
| `--on-primary` | `#FFFFFF` | text on primary | 6.02 |
| `--error` | `#9C3932` | error text/icons | 6.33 / 6.73 |
| `--control` (added) | `#7A8473` | input, tile, chip and button outlines | 3.59 / 3.81 |
| `--focus` (added) | `#2F4A8A` | focus ring | 7.82 |
| `--error-bg` (added) | `#F6E9E6` | error notes (text `#333A31`/`#9C3932`: 5.82 for the latter) | |
| caution (added) | bg `#F3E8D5`, text `#5E4318` | suitability cautions, "check first" | 7.55 |

All text tokens as specified already pass AA, so none was darkened. Terracotta and `--border` do not pass and are restricted to decoration. A rendered-text scan of all 34 screens at 1440 flagged only a disabled "Resend" button, which was then darkened (disabled controls are exempt, but it now passes too).

Other tokens: card radius 16, control radius 10, max width 1200, reading width 720, mobile padding 20, section spacing 80 desktop / 48 mobile, 8-point rhythm, shadow `0 1px 2px rgba(51,58,49,.06), 0 6px 18px rgba(51,58,49,.06)`.

## 4. Typography

| Role | Family | Desktop | Mobile |
|---|---|---|---|
| Home H1 | Fraunces 600 | 56 | 40 |
| Interior H1 | Fraunces 600 | 40 | 32 |
| H2 | Fraunces 600 | 34 | 28 |
| H3 | Fraunces 600 | 23 | 21 |
| Body | Figtree 400 | 17 | 16 |
| Supporting / metadata | Figtree | 14 | 13.5 |
| Buttons, nav, forms, safety, pricing | Figtree 500 to 700 | 16 | 16 |

Serif is used for the hero, headings, adventure names and emotional statements (quotes, memories). Sans for body, nav, buttons, forms, metadata, safety text and pricing. Fonts are self-hosted (`design-prototype/fonts/`, OFL texts alongside).

### Asset sources and permissions

| Asset | Source | Permission status |
|---|---|---|
| `picnic, date, cozy, trail, puppy, portrait .jpg` (hero, collection and card art) | `src/assets/concept/` | AI-generated per embedded C2PA metadata; licence **owner-confirmed 2026-12-02** (`docs/DESIGN-ASSET-LICENSES.md` section A). Shown with an "Illustrative image" label. **Not suitable for final production use as photographs of real customers or as the founder.** |
| `detective-photo, birthday-photo, postcard-photo, certificate-photo, magazine-photo .webp`; keepsake examples (`birthday, postcard, trading-card, magazine, certificate, detective, seasonal .webp`) | `public/examples/` | CC0 Wikimedia Commons per `docs/IMAGE-CREDITS.md` (checked by an earlier worker; not re-verified offline). |
| `then-and-now.webp` | `public/examples/` | Illustration; authorship UNVERIFIED. Copied, not used. |
| `assets/ui/*.png` | Screenshots of this prototype | Own work, mock data. |
| Fonts | `public/fonts/` | SIL OFL 1.1, texts included. |
| Dog "Juno" and owner "Sam" | Invented | No real person. The profile photo is a CC0 dog photograph standing in. |

No founder photograph exists on file, so none is shown. No stock was purchased, no customer photographs invented.

**Refund terms (confirmed):** the live `/refund-policy` page and `src/config/commercial.ts` agree: a 14-day money-back guarantee; contact within 14 days; after a refund access to the full Adventure Passport ends. The prototype shows exactly this. Note the live page also says "You can keep using the free Passport" after a refund, which belongs to the obsolete free-completion model (section 15).

---

## 5. Component specifications

Common rules: minimum target 44x44; primary buttons 48 tall (52 large); card radius 16; control radius 10; subtle border plus shadow; no card nested inside a card with rounded corners; no color-only state (every state also has text, an icon, a check mark or an outline change). Focus-visible: 3px `--focus` ring with 3px offset on every interactive element. The prototype implements each in `styles.css`; classes in brackets.

| # | Component | Spec | States |
|---|---|---|---|
| 1 | Public header [`header.site`, `.nav`] | Wordmark left; four text links; Sign in; emphasised primary button right. Below 860px: Menu button (labeled, `aria-expanded`, `aria-controls`). Current page: bold plus underline bar. | default, hover (sage bg), focus, current, menu open |
| 2 | Paid header and bottom nav [`.bottomnav`] | Desktop: three links plus More and profile chip. Mobile: fixed bottom bar, 3 equal 64px-high targets, icon plus text, 3px top indicator for current. Content gets 84px bottom padding so nothing is obscured. | default, current, focus |
| 3 | Primary button [`.btn-primary`] | Sage fill, white text, 10px radius, bold 16. | default, hover `#42563B`, focus, pressed `#344630`, disabled (flat grey, text 4.5:1), loading (spinner, `aria-busy`, label hidden), error (not applicable; errors sit beside the control) |
| 4 | Secondary button [`.btn-secondary`] | Transparent, sage 2px outline and text. | default, hover (sage-soft fill), focus, pressed, disabled, loading |
| 5 | Quiet text link [`.link`] | Sage text, 44px tall hit area, underline on hover. | default, hover, focus, visited unchanged |
| 6 | Adventure card [`.card`] | Image 4:3, title (serif 20; links via stretched link so the whole card is one action), hook, metadata row, optional reason or check line. One tab stop per card. | default, hover (border darkens), focus-within, picked-for-us, completed, saved, check-first, not-a-match (no link, no start action) |
| 7 | Featured card | Two-column card, large image, reasons, primary and secondary actions (dashboard "Picked for you"). | default, saved, loading |
| 8 | Collection card [`.coll`] | Image 3:2, title, one sentence (home); title only on the dashboard. 7 in a 4 + 3 grid, 2 columns on mobile. | default, hover, focus |
| 9 | Metadata row [`.metarow`] | Time, setting, cost, prep; each with icon and text, `aria-label="Practical details"`. | n/a |
| 10 | Suitability message [`.suit`] | Rounded 12 note with icon plus bold lead ("Check whether this suits your dog."). Variants: info (sage), caution (warm), error. Always text plus icon. | info, caution, error |
| 11 | Locked-content preview [`.locked`] | Dashed outline, 4 to 5 blurred neutral bars (`aria-hidden`), heading, one sentence, full-width purchase button, "One payment. No subscription." | default |
| 12 | Option tile [`.tile`] | 56 min height, real `<input>` radio or checkbox (visually hidden but covering the tile), circle or square indicator, selected = sage fill, outline and check. | default, hover, focus, selected, disabled |
| 13 | Profile field | Visible label, input 48 tall, helper text linked by `aria-describedby`. | default, focus, error, disabled |
| 14 | Quiz progress [`.progress`] | Five segments plus the text "Step n of 5" and `role="img"` label. | n/a |
| 15 | Filter chip [`.chip`] | 44 tall pill, `aria-pressed`. Selected = filled plus a leading check. | default, hover, focus, pressed |
| 16 | Stamp tile [`.stamp`] | 84px stamp, name, "Earned" or "Not yet earned", `role="group"` with a full label. | earned, not yet earned (greyscale plus text) |
| 17 | Achievement indicator | Milestone card with an "Earned" pill plus name and reward line. Uses only existing milestone names. | earned, not yet |
| 18 | Memory card [`.mem`] | Thumbnail or neutral heart tile (no broken image), date, optional repeat and stamp pills, serif quote, actions. | with keepsake, without, repeat |
| 19 | Keepsake example card | Existing example image, one caption. | default |
| 20 | Empty state | Heading, one sentence, one button ("Your story starts here." / "Find an adventure"). | n/a |
| 21 | Loading state | Button spinner (`aria-busy`); full-screen skeletons are a production decision, with no artificial delay (quiz has none). | n/a |
| 22 | Error and retry | `.suit.error` with `role="alert"`, icon, plain-language cause and a retry or alternative. Field errors: `aria-invalid`, `aria-describedby`, red text plus icon, focus returns to the field. | n/a |
| 23 | Confirmation dialog | Native `<dialog>` with `showModal()`; heading names the action; Cancel is the initial focus; Esc closes; focus returns to the trigger; destructive button uses the error color plus text; backdrop covers the bottom nav. | open, closed |
| 24 | Account-access panel | Centered 720 column; one input per task; never discloses whether an email has purchased. | default, error, sent, cooldown |
| 25 | Accessible accordion [`details.acc`] | Native `<details>/<summary>`, 56 tall summary, plus/minus marker. Never hides essential safety or stopping conditions. | closed, open, focus |

---

## 6. Screen hierarchy and final copy

The prototype is the reference for layout; this section fixes order and copy. Where the prompt supplied exact copy, it is used verbatim. Dev-only flags (the beige "Wording conditional on Phase 5" tags) appear only in the prototype.

**6.1 Homepage `#/home`**, 11 sections plus footer, in the prescribed order: Hero ("MORE THAN YOUR USUAL WALK", H1 "Life with your dog is an adventure.", buttons "Find our adventure match" and "Get the Passport · $19.99", "One payment. No subscription.", "Take a quick quiz and see your personalized preview. No sign-up needed."; one overlapping example card, no floating badges; mobile order 1 to 7 as specified). Examples (Park Play Day, Nosework Night, Living Room Campout, The Little Day Trip; public hooks from the approved library). How it works (3 steps, prototype screenshots, no free completion shown). Personalization demo (Example A Park Play Day, Example B Adventure Comes to You, labeled "Example match ... not your result"). Seven collections. Passport demonstration. Memories and keepsakes (before and after from a CC0 photo; "Download your photo keepsakes to keep them."). Founder story (exact copy). Lovely words from dog lovers (testimonials). Purchase offer ("Ready for your next adventure?", $19.99, six features, "Get my Adventure Passport", "Find our adventure match first", 14-day guarantee line). 10 FAQs (answers in the prototype; FAQ 6, 7 are tagged conditional).

**6.2 Quiz `#/quiz/1` to `#/quiz/5`**, one question group per screen, title "Let's find your next adventure.", progress, Back, Continue, "Skip for now", a visible "Browse adventures instead" link, final button **"Find our adventure"**. Full field mapping in section 12.

**6.3 Match `#/match`**, strict 13-item order: label "YOUR ADVENTURE MATCH"; headline "Here's something you [and name] might love doing together."; image; title; synopsis; metadata; required equipment and suitability; "Why we picked this for you" with two or three reasons generated only from answers or edition facts (an explicit "you skipped the questions" line appears when personalization is not possible); public excerpt; locked block ("There's more to discover." / "Unlock the complete experience, the version suited to your dog and the full Adventure Passport." / "Unlock my Adventure Passport · $19.99" / "One payment. No subscription."); secondary actions Show another match (disabled with a reason when no alternative exists), Edit our answers, Browse adventures.
**No-match `#/nomatch`**: "Let's find something that fits."; the prompt's copy; one necessary question (here, everyday movement) inline; actions Answer the necessary question, Browse adventure previews, Edit answers. No fallback adventure is shown.

**6.4 Public browse `#/browse`** and **preview `#/preview?a=`**: collection, indoor/outdoor, time and low-cost filters (chips, `aria-pressed`, live count region); cards carry "Check whether this suits your dog."; no complete instructions, completion or keepsake actions.

**6.5 Purchase `#/unlock`**: two columns. Left: Passport and dashboard screenshots, two adventure cards, a keepsake example. Right (sticky on desktop): "Your Adventure Passport", $19.99, "One-time purchase", four features, "Get my Adventure Passport", "Complete your purchase securely through Gumroad.", the 14-day guarantee (accordion), access explanation, sign-in link. With a selected match: "Your adventure match will be waiting for you after purchase on this device." No discount is calculated; no checkout URL is built (affiliate discount wording: "the eligible discount will be applied or confirmed at checkout", mechanism is Phase 5).

**6.6 Welcome `#/welcome`**, `#/welcome/sent`, `#/welcome/verified`: exact copy from the prompt. The sent screen: "Check your inbox", "If this email is associated with an eligible Passport, you'll receive a secure sign-in link.", spam tip, resend with a visible cooldown, Change email, Use your purchase code, Contact support. Verified: "Open our adventure" and "Explore my Passport"; variant `?x=ineligible` explains the unavailable selection and offers a gentler alternative.

**6.7 Explore dashboard `#/explore`**: greeting ("Hello, [owner]." or "Ready for a little adventure?"), "What shall you and [dog] do together today?", small avatar; **Picked for you** (image, title, description, time, cost, setting, 1 to 2 reasons, equipment, "Let's do this", Save for later, Find another); "What sounds good today?" 8 chips; seven collections; saved adventures; one quiet progress link. Variants: empty profile ("Let's get to know your dog."), no eligible recommendation.

**6.8 Full Explore `#/library?v=picked|all|saved`**: three views as a segmented control; filter panel (time, setting, cost, preparation, type, collection) and "Reset today's filters"; card states picked, completed, saved, check-first and not-a-match (no start action). Held content is never shown.

**6.9 Adventure detail `#/adventure?a=A17&e=0..2`**, in the specified 17-part order: Back to Explore; image; collection; title; short intro; practical row; **Your version** with "See other ways to do this" (incompatible editions not listed; the row updates time, cost, prep and materials); Before we begin; supplies; suitability and safety; numbered steps with rewards inside the relevant steps; **Know when to pause** (always visible, never in an accordion); natural ending; "A moment worth capturing" (no video upload); "Mark adventure complete" and "Save for later"; sitter link (only for sitter-compatible editions); optional memory and keepsake after completion. Step text is placeholder (D5).

**6.10 Completion `#/complete`**, `?r=1`: "Another little adventure together." with the newly earned stamp and Add a memory, Make a keepsake, Back to Explore; repeat: "Another lovely moment to remember." with no stamp and no new unique credit. Animation is a 0.6s scale and fade, removed under `prefers-reduced-motion` (verified: computed `animation-name` is `none`).

**6.11 My Passport `#/passport`**, 9-part hierarchy: dog identity; Edit profile; "12 adventures enjoyed together"; stamps; milestones; saved; history with repeat markers; earlier adventures; account and settings.

**6.12 Profile `#/profile?sec=`**: five sections (About us, What we enjoy, What motivates us, Comfort and abilities, Our everyday life), "Save our profile", returns to My Passport with recommendations updated; today's filters never persist.

**6.13 Memories `#/memories`**, `?add=1`, `?empty=1`: "Our little memories" / "The moments worth remembering."; sync notice verbatim; reverse-chronological entries with or without a photo; empty state "Your story starts here." / "Find an adventure".

**6.14 Keepsake `#/keepsake`**: sequence 1 photo (optional), 2 style (the seven existing families), 3 preview, 4 caption, 5 download; error states for unsupported file, unreadable image, oversized image and export failure; device-local processing; no cloud, backup or video.

**6.15 Sitter `#/sitter`**: selected activity, materials, owner-approved rewards, essential restrictions, supervision, stopping conditions; "Copy sitter instructions" copies text only; no account, profile, memories or purchase data.

**6.16 Safety `#/safety`**: the approved disclaimer, verbatim, plus how safety appears inside adventures. No veterinary review is claimed; external review is not a dependency; the page states a disclaimer cannot override a known hazard.

**6.17 Account and exceptional states `#/account?s=`**: all 12 designed: sign in, email sent, expired or used link, resend, license-key recovery, invalid purchase code, provider unavailable, refund or access unavailable, offline or interrupted sync, account switching, sign out (dialog), data export and account deletion (dialog). Plain language, no technical codes, a support route on every state, no private data before verification.

---

## 7. Interaction and state behaviour

- Quiz: Back preserves answers; draft persists in `sessionStorage` where available (verified); "Skip for now" stores nothing, so unknown stays unknown; exclusive options ("We're still figuring that out", "None that I'm aware of", "Not sure", "It depends") clear the others (verified).
- Filters and mood chips change what is shown today only; an `aria-live` region announces changes; "Reset today's filters" clears them.
- Edition switching updates the version name, time, cost, prep and materials.
- Save toggles use `aria-pressed` and announce via a polite live region.
- Mock buy: spinner, then a message that nobody was charged.
- Sign-out and delete confirmations open a native modal dialog; focus starts on Cancel and returns to the trigger.

## 8. Route mapping (proposal; Phase 5 decides)

| Experience | Existing route at the commit | Proposed |
|---|---|---|
| Home | `/` | keep |
| Public browsing / previews | `/previews` (plus `/things-to-do-with-your-dog`) | keep `/previews` as "Adventures" |
| Quiz | `/discover` (current intro) | keep `/discover` for the public quiz and match (public view); no new URL needed |
| Purchase | `/unlock` | keep |
| Access | `/welcome`, `/restore-access` | keep `/welcome`; `/restore-access` becomes the license-key recovery state |
| Paid Explore | `/discover`, `/collections/` | paid view of `/discover`; collection shelves from `/collections/` and `/collections/$slug` |
| Full adventure | no dedicated route found in `src/routes` | confirm whether it renders inside `/discover` or `/collections/$slug`; an adventure sub-route is needed or a query parameter |
| My Passport and profile | `/passport` | keep |
| Memories | none (memories and keepsakes live inside `/passport`) | new destination required by the 3-item nav: `/memories` or a Passport section (Phase 5 or implementation) |
| Keepsake creator | in `/passport` | keep the existing editor; expose via Memories |
| Journal, Our story, FAQ, policies | existing | keep |

## 9. Quiz field and answer mapping

All answers are tri-state: **selected**, **known-negative** (an explicit "None", "No") and **unknown** (unselected, skipped or "Not sure"). Unselected never equals verified comfort or clearance.

| Screen | Field | Values | Type | Persistence |
|---|---|---|---|---|
| 1 | name | free text, optional | string | stable profile (if saved) |
| 1 | stage | Puppy / Young adult / Adult / Senior / Not sure | single | stable |
| 1 | recent | Still getting to know / Know what they enjoy / No / Not sure | single | stable |
| 2 | interests | six interests; "We're still figuring that out" (exclusive = unknown) | multi | stable |
| 3 | motivators | five; "It depends", "We're not sure yet" (exclusive = unknown) | multi | stable (does not confirm safety of any item) |
| 4 | ability | everyday / gentler / very limited / Not sure | single | stable |
| 4 | comfort | six; "Not sure" exclusive | multi | stable (unselected = unknown) |
| 4 | safety | food, chewing, guarding, mobility/health, sensitivity; "None that I'm aware of" (known-negative), "Not sure" (unknown) | multi | stable |
| 5 | intention, time, spend, transport | one each | single | **today only**, never overwrites the stable profile |
| Clarification | edition-specific (e.g. mobility, car comfort, equipment) | asked only when needed | single | contextual |

Eligibility mapping (which answers exclude which editions) is Phase 5. The prototype's routing is a placeholder and is labeled as such.

## 10. Accessibility

- One `<h1>` per screen; logical heading order; skip link focuses `<main>`; landmarks (`header`, `nav` with distinct `aria-label`s, `main`, `footer`).
- Real elements throughout: links navigate, buttons act, native radios and checkboxes, `<fieldset>/<legend>`, `<details>`, `<dialog>`. Decorative cards are not interactive; interactive cards use one stretched link.
- Every field has a visible label; errors use text, icon, `aria-invalid`, `aria-describedby`, `role="alert"`, and focus moves to the field.
- Status messages use `role="status"` and `aria-live="polite"` (filter counts, saved, copied, skipped).
- Minimum target 44x44 (chips, links, bottom nav 64 tall); primary 48 to 52.
- Reduced motion: stamp reveal and transitions disabled.
- Images: meaningful alt text; decorative images `alt=""`; illustrative images say so.
- Color is never the only signal (check marks, text states, outlines).

## 11. Responsive validation (measured)

Every screen rendered at 1440, 390, 320 and 768. Document scroll width minus client width was **0** on all 34 screens at all four widths. Also: 720px (equivalent to 200% browser zoom of a 1440 window) on five key screens, 0 overflow; "long names" test at 390 and 320 (a 47-character dog name and a 58-character adventure title) on five screens, 0 overflow and wrapping correctly; mobile menu and dialog captured at 390 (the dialog covers the bottom nav). Captured keyboard focus ring at 1440. Zero JavaScript console errors across all runs. 07A note: the 720 px check was narrow-width layout testing only, not browser zoom or text-only resizing; see section 20.5. Limits: real mobile browsers' dynamic toolbars and the on-screen keyboard were not tested; 200% text-only zoom (font size, not layout zoom) was emulated by layout width.

## 12. Architecture-dependent conditions (for Phase 5)

1. Passwordless email sign-in is the intended primary journey. **Nothing here claims it is implemented.** FAQ 6, FAQ 7 and the /unlock access line are conditional on Phase 5. Fallback: purchase-code entry stays.
2. Affiliate pricing and checkout mechanism (no discount is calculated or invented).
3. Sync scope: written memories, supported profile data, progress, favorites and rewards sync after verified access; photos and keepsake images stay local (design shows the notice). Confirm what the current implementation actually retains locally, because the design must not imply a persistent gallery if the editor does not keep generated images.
4. Eligibility and recommendation logic, including clarification questions.
5. A route for Memories; the paid adventure route.
6. Reward conditions: the milestone thresholds and which stamps are obtainable.
7. Authentication expiry must clear cached private content (no one else's content visible).
8. Sitter sharing: copy-text only; a limited link only if Phase 5 finds it simple and secure.
9. Whether keepsake generation can export failures be detected (to support the error state).

## 13. Public footer wording

Existing items only: brand line, Adventures, Journal, Our story, FAQ, Contact, Safety guidance, Privacy policy, Terms, Refund policy. The current footer's affiliate-disclosure line stays as is.

## 14. Self-validation: traceability table

Status key: **passes** = rendered in the prototype and checked in a browser; **partial** = designed but depends on a decision or asset outside Phase 4; **blocked** = cannot be done in Phase 4.

| Requirement | Screen / component | Prototype | Screenshot | Status | Unresolved issue |
|---|---|---|---|---|---|
| Public nav (sec 8) | Public header, menu | all public routes | 01-home-1440, viewport390-menu-open | passes | "Journal" and "Our story" link to stubs (existing pages, unchanged) |
| Hero with exact copy and two CTAs | Home hero | `#/home` | 01-home-1440/390 | partial | Hero image is an AI illustrative image; owner-confirmed rights; keep the "Illustrative image" label |
| Examples, How it works, Personalization, 7 collections | Home 2 to 5 | `#/home` | 01-home | passes | Collection sentences need owner copy approval (D7) |
| Passport demo and memories sections | Home 6 and 7 | `#/home` | 01-home | passes | Demo uses prototype screenshots (mock data) |
| Founder story | Home 8 | `#/home` | 01-home | partial | No founder photo; none shown |
| Testimonials | Home 9 | `#/home` | 01-home | passes | Owner confirmed genuine; heading "Lovely words from dog lovers."; no label, no verified-purchase claim |
| Purchase offer; refund shown only when confirmed | Home 10, /unlock | `#/home`, `#/unlock` | 01-home, 11-unlock | passes | Refund terms verified against the live page |
| 10 FAQs | Home 11 | `#/home` | 01-home | partial | Three answers architecture-conditional |
| Quiz five screens, skip, no email, no required name | Quiz | `#/quiz/1..5` | 02 to 06 | passes | Field-to-eligibility mapping is Phase 5 |
| Skip never creates clearance | Quiz logic | `#/quiz/*` | n/a (behavior) | passes | Verified: skipped values stay empty |
| Preview 13-item hierarchy; locked bars | Match | `#/match?x=A`, `?x=B` | 07, 08 | passes | Logic is mock |
| No-match state; no fallback shown | No-match | `#/nomatch` | 09 | passes | |
| Public browsing with filters | Browse | `#/browse` | 10 | passes | 6-item sample (D6) |
| /unlock compact two-column page | Purchase | `#/unlock` | 11-unlock | passes | Discount mechanism pending Phase 5 |
| /welcome, check inbox, verified, ineligible | Welcome | `#/welcome...` | 12, 13, 14 | passes | Wording conditional on Phase 5 |
| Paid nav, desktop and mobile | Paid header, bottom nav | `#/explore` etc. | 15-explore-1440, viewport390-explore | passes | |
| Paid Explore, empty, none | Dashboard | `#/explore`, `?x=empty`, `?x=none` | 15, 16, 35 | passes | Empty-profile and no-eligible-recommendation variants are screens 16 and 35 |
| Full Explore, 3 views, filters, states | Library | `#/library` | 17, 18 | passes | |
| Adventure detail, 17-part order, edition switch | Detail | `#/adventure?a=A17&e=` | 19, 20 | partial | Step text is placeholder (D5) |
| Completion first and repeat; reduced motion | Completion | `#/complete`, `?r=1` | 21, 22 | passes | Stamp artwork redrawn from the logo; reuse existing art in production |
| My Passport 9-part | Passport | `#/passport` | 23 | partial | Reward conditions and unreachable milestones need Phase 5 |
| Profile in sections, "Save our profile" | Profile | `#/profile` | 24 | passes | Schema is Phase 5 |
| Memories, sync wording, empty state | Memories | `#/memories`, `?empty=1` | 25, 26 | passes | Local gallery behaviour unconfirmed |
| Keepsake creator and error states | Keepsake | `#/keepsake` | 27 | partial | The prototype swaps example images. The real editor is reused in production |
| Sitter | Sitter | `#/sitter` | 28 | passes | |
| Safety disclaimer | Safety | `#/safety` | 29 | passes | |
| 12 account and exceptional states | Account | `#/account?s=` | 30 to 34 and 36 to 47 (all 12) | passes | Content is mock; real provider error causes are Phase 5 |
| Responsive 1440 / 390 / 320 / 768 / 200% | All | all | full set | passes | Real-device testing not done |
| Accessibility | All | all | focus-visible-1440 | partial | No screen-reader session or axe audit run; semantics checked by construction and scripts |
| Commercial safeguards | All | all | all | passes | No timers, scarcity, popups, forced registration or guilt copy |
| Mock navigation paths | n/a | see section 14.1 | n/a | passes | |
| No premium text exposed | Detail, match | n/a | n/a | passes | Only public excerpts and synopses used |

### 14.1 Mock navigation paths checked (script, 1440, zero JS errors)

Home to quiz; fill and continue through steps 1 to 5; exclusive options clear others; skip; back preserves; finish to match; show another; unlock note appears only after a match; mock buy shows "nobody was charged"; sign in; invalid email error with focus return; send link to sent; simulate link to verified; open our adventure; edition switch changes the version; complete; add memory; keepsake style changes the preview; passport to profile; save profile returns to My Passport; mood chip toggles; sign-out dialog opens with focus on Cancel and closes on Esc; all 12 account states render; sitter; no-match; indoor filter reduces cards 6 to 3; code error message.

## 15. Obsolete blueprint wording (do not build)

The following still appear in the current Blueprint or live site and must not be built into the new designs:

| Obsolete wording | Where | Design treatment |
|---|---|---|
| Complete free adventures; "Your first adventure is free" | live home, `BRAND.freeOption`, `/discover` free starter | Replaced by a personalized preview only |
| Free personalized keepsakes | live free keepsake gate (`KeepsakeGate`, `KeepsakeUnlock`) | Keepsakes are paid only |
| Newly earned free stamps; reveal after a free completion | `RevealFoil`, "Another little memory made" demo | Stamps appear only after paid completion |
| Purchase after free completion | live "keep going" prompts | Purchase offered from the preview and direct |
| Unattended activities | old Busy Days notes | Every adventure supervised; "With our sitter" is supervised care |
| Mandatory external professional review | superseded by the Final Owner Correction | Safety uses internal checks and the general disclaimer |
| Old library counts "Over a hundred" / `LIBRARY_CLAIM_MIN = 100` | `src/config/brand.ts`, live pages | "50+" subject to verified availability |
| Old collection counts and the previous collection set | portfolios and the live collections pages | Seven named collections, no counts |
| Cached private data visible after expiry | current local storage behavior | Cleared on expiry (section 12, point 7) |
| "You can keep using the free Passport" after a refund | live `/refund-policy` | Needs rewriting (Phase 5/copy) |
| Brand lines "A lifetime of little adventures." / "Collect adventures, not just things." | `brand.ts` | Not used in the new designs; owner to confirm retention |

## 16. Risks and open items

1. **Imagery:** closed. Owner confirmed commercial-use rights for existing imagery, including AI-generated images (2026-12-02). Real photography is not required.
2. **Testimonials:** resolved by owner confirmation (07A). No outstanding requirement.
3. **Milestones:** fixed at 1, 5, 10, 20, 30, 40, 50 unique completed adventures (07A). Not a creative decision. Phase 5 decides derivation and migration of existing 75 holders. A name for 40 is needed.
4. **Collection sentences and quiz wording** are new copy requiring owner approval.
5. **Prototype quiz routing** must not be mistaken for the recommendation engine.
6. Not tested: real devices, screen readers, automated axe, Safari.

## 17. Proposed design-phase tracker update (for the coordinating review; not applied)

> **Phase 4: Creative direction and customer experience: delivered for consultant review (2026-12-02).**
> Deliverables: `docs/PAWS_AND_PASSAGE_DESIGN_SPECIFICATION.md`; isolated prototype `design-prototype/`; about 185 screenshots. Production commit inspected `565227ad`. No production change.
> Decisions: Fraunces + Figtree; sage and cream tokens with one added control-border token; 17 prototype screens; free preview only.
> Open dependencies: Phase 5 (access flow, affiliate checkout mechanism, eligibility mapping, sync scope, Memories route, reward conditions); owner (imagery licences or replacements, early-tester label, new copy approval, milestone thresholds).
> Obsolete wording to retire in the Blueprint: see design specification section 15.
> Proposed row: Phase 4 gate = consultant approval; then production implementation.

## 18. Implementation acceptance checklist

- [ ] Tokens match section 3; no `#DDDCD2` or terracotta used for text or control outlines.
- [ ] Fraunces and Figtree self-hosted with OFL texts; Bricolage and Caveat removed from the UI bundle.
- [ ] Public header, paid header and mobile bottom nav as in section 6; no purchase button in the paid shell.
- [ ] Homepage 11 sections, exact copy, in order; no "free adventure" language.
- [ ] Quiz five screens; no email or name required; skip keeps unknown; no safety defaults.
- [ ] Preview hierarchy of 13; locked area has no real premium text in the DOM.
- [ ] Every interactive component has all listed states and visible focus.
- [ ] Detail page shows pause conditions without an accordion.
- [ ] Reduced motion honoured; no layout overflow at 320, 390, 768, 1440 and at 200% zoom.
- [ ] Contrast checked in the real build (AA).
- [ ] Authentication expiry clears private content.
- [ ] Photos and keepsake images never sent or backed up; sync notice present on Memories.
- [ ] Refund wording equals the live terms.
- [ ] No countdowns, scarcity, counters, popups, forced registration or guilt copy.

## 19. Screenshot index

Files are in `design-prototype/screenshots/`. 1440 and 390 are lossless PNG; 320 and 768 are JPEG.

| # | Screen | Prototype hash | 1440 | 390 | 320 | 768 |
|---|---|---|---|---|---|---|
| 01 | home | `#/home` | `01-home-1440.png` | `01-home-390.png` | `01-home-320.jpg` | `01-home-768.jpg` |
| 02 | quiz-1 | `#/quiz/1` | `02-quiz-1-1440.png` | `02-quiz-1-390.png` | `02-quiz-1-320.jpg` | `02-quiz-1-768.jpg` |
| 03 | quiz-2 | `#/quiz/2` | `03-quiz-2-1440.png` | `03-quiz-2-390.png` | `03-quiz-2-320.jpg` | `03-quiz-2-768.jpg` |
| 04 | quiz-3 | `#/quiz/3` | `04-quiz-3-1440.png` | `04-quiz-3-390.png` | `04-quiz-3-320.jpg` | `04-quiz-3-768.jpg` |
| 05 | quiz-4 | `#/quiz/4` | `05-quiz-4-1440.png` | `05-quiz-4-390.png` | `05-quiz-4-320.jpg` | `05-quiz-4-768.jpg` |
| 06 | quiz-5 | `#/quiz/5` | `06-quiz-5-1440.png` | `06-quiz-5-390.png` | `06-quiz-5-320.jpg` | `06-quiz-5-768.jpg` |
| 07 | match | `#/match?x=A` | `07-match-1440.png` | `07-match-390.png` | `07-match-320.jpg` | `07-match-768.jpg` |
| 08 | match-gentle | `#/match?x=B` | `08-match-gentle-1440.png` | `08-match-gentle-390.png` | `08-match-gentle-320.jpg` | `08-match-gentle-768.jpg` |
| 09 | nomatch | `#/nomatch` | `09-nomatch-1440.png` | `09-nomatch-390.png` | `09-nomatch-320.jpg` | `09-nomatch-768.jpg` |
| 10 | browse | `#/browse` | `10-browse-1440.png` | `10-browse-390.png` | `10-browse-320.jpg` | `10-browse-768.jpg` |
| 11 | unlock | `#/unlock` | `11-unlock-1440.png` | `11-unlock-390.png` | `11-unlock-320.jpg` | `11-unlock-768.jpg` |
| 12 | welcome | `#/welcome` | `12-welcome-1440.png` | `12-welcome-390.png` | `12-welcome-320.jpg` | `12-welcome-768.jpg` |
| 13 | welcome-sent | `#/welcome/sent` | `13-welcome-sent-1440.png` | `13-welcome-sent-390.png` | `13-welcome-sent-320.jpg` | `13-welcome-sent-768.jpg` |
| 14 | welcome-verified | `#/welcome/verified` | `14-welcome-verified-1440.png` | `14-welcome-verified-390.png` | `14-welcome-verified-320.jpg` | `14-welcome-verified-768.jpg` |
| 15 | explore | `#/explore` | `15-explore-1440.png` | `15-explore-390.png` | `15-explore-320.jpg` | `15-explore-768.jpg` |
| 16 | explore-empty | `#/explore?x=empty` | `16-explore-empty-1440.png` | `16-explore-empty-390.png` | `16-explore-empty-320.jpg` | `16-explore-empty-768.jpg` |
| 17 | library | `#/library?v=picked` | `17-library-1440.png` | `17-library-390.png` | `17-library-320.jpg` | `17-library-768.jpg` |
| 18 | library-all | `#/library?v=all` | `18-library-all-1440.png` | `18-library-all-390.png` | `18-library-all-320.jpg` | `18-library-all-768.jpg` |
| 19 | adventure | `#/adventure?a=A17` | `19-adventure-1440.png` | `19-adventure-390.png` | `19-adventure-320.jpg` | `19-adventure-768.jpg` |
| 20 | adventure-ed2 | `#/adventure?a=A17&e=2` | `20-adventure-ed2-1440.png` | `20-adventure-ed2-390.png` | `20-adventure-ed2-320.jpg` | `20-adventure-ed2-768.jpg` |
| 21 | complete | `#/complete` | `21-complete-1440.png` | `21-complete-390.png` | `21-complete-320.jpg` | `21-complete-768.jpg` |
| 22 | complete-repeat | `#/complete?r=1` | `22-complete-repeat-1440.png` | `22-complete-repeat-390.png` | `22-complete-repeat-320.jpg` | `22-complete-repeat-768.jpg` |
| 23 | passport | `#/passport` | `23-passport-1440.png` | `23-passport-390.png` | `23-passport-320.jpg` | `23-passport-768.jpg` |
| 24 | profile | `#/profile?sec=comfort` | `24-profile-1440.png` | `24-profile-390.png` | `24-profile-320.jpg` | `24-profile-768.jpg` |
| 25 | memories | `#/memories` | `25-memories-1440.png` | `25-memories-390.png` | `25-memories-320.jpg` | `25-memories-768.jpg` |
| 26 | memories-empty | `#/memories?empty=1` | `26-memories-empty-1440.png` | `26-memories-empty-390.png` | `26-memories-empty-320.jpg` | `26-memories-empty-768.jpg` |
| 27 | keepsake | `#/keepsake` | `27-keepsake-1440.png` | `27-keepsake-390.png` | `27-keepsake-320.jpg` | `27-keepsake-768.jpg` |
| 28 | sitter | `#/sitter` | `28-sitter-1440.png` | `28-sitter-390.png` | `28-sitter-320.jpg` | `28-sitter-768.jpg` |
| 29 | safety | `#/safety` | `29-safety-1440.png` | `29-safety-390.png` | `29-safety-320.jpg` | `29-safety-768.jpg` |
| 30 | acct-expired | `#/account?s=expired` | `30-acct-expired-1440.png` | `30-acct-expired-390.png` | `30-acct-expired-320.jpg` | `30-acct-expired-768.jpg` |
| 31 | acct-invalid | `#/account?s=invalid` | `31-acct-invalid-1440.png` | `31-acct-invalid-390.png` | `31-acct-invalid-320.jpg` | `31-acct-invalid-768.jpg` |
| 32 | acct-down | `#/account?s=down` | `32-acct-down-1440.png` | `32-acct-down-390.png` | `32-acct-down-320.jpg` | `32-acct-down-768.jpg` |
| 33 | acct-offline | `#/account?s=offline` | `33-acct-offline-1440.png` | `33-acct-offline-390.png` | `33-acct-offline-320.jpg` | `33-acct-offline-768.jpg` |
| 34 | acct-data | `#/account?s=data` | `34-acct-data-1440.png` | `34-acct-data-390.png` | `34-acct-data-320.jpg` | `34-acct-data-768.jpg` |
| 35 | explore-none | `#/explore?x=none` | `35-explore-none-1440.png` | `35-explore-none-390.png` | n/a | n/a |
| 36 | acct-signin | `#/account?s=signin` | `36-acct-signin-1440.png` | `36-acct-signin-390.png` | n/a | n/a |
| 37 | acct-sent | `#/account?s=sent` | `37-acct-sent-1440.png` | `37-acct-sent-390.png` | n/a | n/a |
| 38 | acct-expired | `#/account?s=expired` | `38-acct-expired-1440.png` | `38-acct-expired-390.png` | n/a | n/a |
| 39 | acct-resend | `#/account?s=resend` | `39-acct-resend-1440.png` | `39-acct-resend-390.png` | n/a | n/a |
| 40 | acct-key | `#/account?s=key` | `40-acct-key-1440.png` | `40-acct-key-390.png` | n/a | n/a |
| 41 | acct-invalid | `#/account?s=invalid` | `41-acct-invalid-1440.png` | `41-acct-invalid-390.png` | n/a | n/a |
| 42 | acct-down | `#/account?s=down` | `42-acct-down-1440.png` | `42-acct-down-390.png` | n/a | n/a |
| 43 | acct-refund | `#/account?s=refund` | `43-acct-refund-1440.png` | `43-acct-refund-390.png` | n/a | n/a |
| 44 | acct-offline | `#/account?s=offline` | `44-acct-offline-1440.png` | `44-acct-offline-390.png` | n/a | n/a |
| 45 | acct-switch | `#/account?s=switch` | `45-acct-switch-1440.png` | `45-acct-switch-390.png` | n/a | n/a |
| 46 | acct-signout | `#/account?s=signout` | `46-acct-signout-1440.png` | `46-acct-signout-390.png` | n/a | n/a |
| 47 | acct-data | `#/account?s=data` | `47-acct-data-1440.png` | `47-acct-data-390.png` | n/a | n/a |

Additional captures (JPEG, in the same folder): `viewport390-{explore,passport,memories,library,adventure,keepsake}` (first viewport, shows the bottom nav), `viewport390-menu-open`, `viewport390-dialog`, `zoom200-{home,match,explore,adventure,quiz4}` (720 px wide, equivalent to 200% zoom), `longnames-{390,320}-{passport,explore,adventure,match,browse}`, `focus-visible-1440`.
Note: full-page screenshots of paid screens at 390 show the fixed bottom nav at the capture position partway down the page. This is a screenshot artifact; use the `viewport390-*` shots for the true bottom-nav view.


## 20. Prompt 07A corrections (independent design review)

Scope: prototype and this spec only. Accepted decisions were not reopened.

### 20.1 Correction table

| Consultant correction | Actual change | Screenshot evidence | Result | Remaining dependency |
|---|---|---|---|---|
| Dashboard desktop: horizontal 44/56 card, CTA in 1440x900 | Two-column card, image 300-360 px high, content in the specified order; mood chips start at about y=560 | 05, 07 | Pass. "Let's do this" at y 466-518 | None |
| Dashboard mobile: 16:9 image, title and CTA without scrolling | Image capped at 220 px; title, one-line hook, metadata, full-width primary, secondary below | 06 | Pass at 390x844 (CTA bottom 606, nav top 779). At 320x568 the CTA ends at 590, below the nav at 503, so it scrolls | None; natural scrolling accepted at 320 |
| Greeting compact, no duplicate large photo | 40 px optional avatar; "Hello, Sam." and "What shall you and Juno do together today?" | 05, 06 | Pass | Natural fallbacks exist for empty state |
| Preview desktop two columns, equipment and suitability before CTA | 46/54 grid, 4:3 image max 380 px, content order as specified, CTA, supporting line, reassurance, four benefits | 03 | Pass. CTA y 659-711 in 1440x900 | The "50+" count depends on verified release availability |
| Preview mobile sequence | Label, headline, 16:9 image, title, synopsis, details, equipment and suitability, reasons, CTA, then taste, locked block, second CTA, secondary actions | 04 | Pass (order). CTA is below the first viewport by design | None |
| Purchase offer: four benefits, price visible | Four benefits on the preview and locked panel; "One payment. No subscription."; no counters, popups or upsells | 03, 04 | Pass | "Personalized versions and recommendations" uses "versions"; the prompt says "editions" (deliberate, see 20.3) |
| Customer copy | Park Play Day text is exact; edition-aware synopsis for toy, scent and gentle; terminology changed | 03, 05 | Pass | Phase 6 rules in 20.3 |
| Image proportions | Mobile feature 16:9, desktop horizontal card, preview 4:3, adventure cards 4:3, collections 3:2, detail hero 16:9 (max 300 px) | 01-10 | Pass for those built; memory thumbnails and keepsakes unchanged | None |
| Activity-specific imagery | Picnic photo removed from Park Play Day; each adventure reassigned; Nosework Night shows a labelled placeholder | 01, 05 | Partial | Gaps: Nosework Night, Play Style Menu, Indoor Activity Arcade, Firsts Jar (register) |
| Image rights | Register created; AI assets excluded from approved finals | register | Partial | Provenance of six AI images; Unsplash releases |
| Collections | Seven kept, compact grid; images by theme | 05, 07 | Pass | Image rights as above |
| Milestones | 1, 5, 10, 20, 30, 40, 50; 75 dropped; repeats excluded | 09 | Pass | Phase 5 derivation and migration; name for 40 |
| Testimonials | Heading "Lovely words from dog lovers."; no label | 01 | Pass | None |
| Refund and brand | Live refund unchanged; "A lifetime of little adventures." added to footer as supporting copy | 01 | Pass | Phase 6 refund-copy correction (20.3) |
| Viewport usability | Captured with the toolbar hidden (`?nobar=1`) at 1440x900, 390x844, 320x568 | 01-10, narrow-320-* | Pass (see 20.4) | None |
| Accessibility reporting | Separated by test type (20.5) | none | Partial | Phase 7 |

### 20.2 Image-subject and rights register
See `docs/PAWS_AND_PASSAGE_IMAGE_SUBJECT_AND_RIGHTS_REGISTER.md`. Unresolved: six AI concept images have no licence record, so they are excluded from approved final-production assets; Unsplash model releases are unverified; four adventures have no suitable image.

### 20.3 Phase 6 copy rules (recorded)
- Park Play Day hook: exactly "Pack a favorite toy, head to a quiet park and turn your usual outing into a little playdate. Try a game picked for your dog's favorite way to play, enjoy a fun teamwork moment and finish with some well-earned time to relax." For a non-toy version use an accurate alternative that does not imply a toy is required (prototype: scent and gentle variants).
- Do not use "four editions" or "recreational session" as promotional copy.
- Terminology: Adventure (not core); Your version (not authored edition); What you'll need; Something to check first (not conditional eligibility); A little reward.
- Safety meaning is unchanged.
- Refund: keep the verified 14-day terms. The obsolete "keep using the free Passport" line is a Phase 6 copy correction. The live policy was not edited.
- "A lifetime of little adventures." is optional supporting brand copy and does not replace the approved hero messaging.
- Deviation recorded: the fourth-benefit wording uses "versions" where the prompt's text says "editions", to follow the terminology rule.

### 20.4 First-viewport results (toolbar hidden; customer-facing viewport excluding development controls)

| Screen | 1440x900 | 390x844 | 320x568 |
|---|---|---|---|
| Home: primary CTA | visible (y 540-592) | visible (y 354-406) | visible (y 429-481) |
| Personalized preview: first CTA | visible (y 659-711) | not visible by design (y 1068); equipment, suitability and reasons precede it | not visible (y 1281) |
| Paid Explore: "Let's do this" | visible (y 466-518) | visible (y 554-606, above nav at 779) | not visible (y 538-590, nav at 503); scrolls |
| Adventure detail: primary action | not in first viewport (page is long form; title visible) | not in first viewport | not in first viewport |
| My Passport / Memories: main action | visible | visible | visible |

Not every screen is forced to fit one viewport. Zero horizontal overflow on 21 routes at 1440, 390 and 320; zero JS errors.

### 20.5 Accessibility testing, by type
- Responsive narrow-width testing: run (320, 390, 768, 1440). The earlier 720 px "200% zoom" check was this type only.
- Actual browser zoom: not run. Real zoom is not available in this environment; a device-scale-factor emulation would be labelled emulation. Phase 7.
- Text-only resizing: not run. The prototype CSS uses mostly px font sizes, which text-only resizing would not scale; production should use rem. Phase 7.
- Automated: axe-core (WCAG 2.0 to 2.2 A and AA rule tags) on 13 routes at 1440 and 390 after one fix (tablist role without tab children): 0 violations. Automated testing does not establish conformance.
- Screen-reader testing: not run. Phase 7.
- Real-device testing: not run. Phase 7.

### 20.6 Screenshot index (07A)
`design-prototype/screenshots/07a/`: 01-home-desktop-first-viewport, 02-home-mobile-first-viewport, 03-preview-desktop-first-viewport, 04-preview-mobile-first-viewport, 05-explore-desktop-first-viewport, 06-explore-mobile-first-viewport, 07-explore-desktop-full-page, 08-adventure-mobile-first-viewport, 09-passport-mobile-first-viewport, 10-memories-mobile-first-viewport, plus narrow-320-{first,match,home}. All captured with `?nobar=1`. Earlier Phase 4 screenshots with the toolbar visible remain in the parent folder and are superseded where they overlap.


### 20.7 Owner confirmation: existing image rights (2026-12-02), supersedes the above
Commercial-use rights for all existing imagery, including AI-generated images, are owner-confirmed. Everything in sections 4, 16 and 20 that calls rights unverified, unresolved or excluded is superseded. Image-rights verification is not an active blocker, dependency, acceptance criterion or owner question. Remaining image work is optional (supplement or replace only for quality, activity fit or appeal; the four adventures lacking a fitting image still need an image). The "Illustration to come" tile and the illustrative-versus-customer-photo distinction stay. No image spend is authorized. Blueprint and tracker updates happen during coordinated implementation, not here.
