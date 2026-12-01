# Customer sign-in decision (V11)

Retrieved 2026-11-28. Research only, no code changed. Items marked UNVERIFIED could not be confirmed from an official page.

## Constraints applied

Authentication is separate from purchase entitlement. A verified email never grants premium. A purchase email alone is not proof of purchase. Authorization stays server-side. (Premium text is bundled into the server function by owner decision 2026-11-30, `docs/PREMIUM-IN-REPO.md`; delivery still requires an active, Gumroad-verified entitlement, and a verified email still never grants premium.) No new paid service without owner approval. Existing customer ids, Blobs stores, Gumroad verification, shared-device isolation, conflict-safe linking and revocation handling are preserved.

## Facts

### Netlify Identity status

- Netlify announced Identity and GoTrue as deprecated in 2025, then on 2026-02-19 edited the post in place: Identity "remains a supported authentication option", with no required migration, continued support and security updates. The original changelog URL now returns 404. Source: https://answers.netlify.com/t/netlify-identity-is-staying-feb-2026-reversal-what-changed-whos-affected-and-how-to-proceed/162733 (a community summary; the Netlify blog post itself was not fetched, so treat as secondary), and https://www.netlify.com/blog/auth0-extension-identity-changes (not read in full).
- Current docs list Identity as a live feature; only Git Gateway is labelled deprecated. Source: https://docs.netlify.com/security/secure-access-to-sites/identity/
- Recommended client is the `@netlify/identity` package; `netlify-identity-widget` and `gotrue-js` are legacy. Source: https://raw.githubusercontent.com/netlify/context-and-tools/main/skills/netlify-identity/SKILL.md

### Cost and limits

- "Included at no additional cost on all credit-based plans and Enterprise plans"; unlimited active users on Free/Personal and Pro. Source: https://docs.netlify.com/manage/security/secure-access-to-sites/identity/plans-and-pricing/
- Pro or higher only: custom SMTP sender, custom email templates, audit log. Enterprise only: external JWT provider. Same source and SKILL.md above.
- On Free/Personal, confirmation, recovery and invite emails therefore come from Netlify's default sender with Netlify's template wording (custom templates are Pro). Deliverability and branding are limited. Inference from the plan table.
- UNVERIFIED: whether Identity emails or the Functions calls it triggers consume Netlify credits, and any signup or email rate limits. Not stated on the pages read. Legacy (non-credit) plans differ; check which plan the site is on.

### Capabilities

- Email and password signup with confirmation email (confirmation can be switched off, which we would never do); recovery and email change; invites; Google, GitHub, GitLab, Bitbucket login; roles in `app_metadata.roles`; event functions (signup, login). Sources: overview page above, https://docs.netlify.com/manage/security/secure-access-to-sites/identity/registration-login/
- Server-side `getUser()` in v2 Netlify Functions and Edge Functions; login, signup and logout endpoints need `verifyRequestOrigin()` CSRF protection. Source: SKILL.md.
- Not documented in anything read: magic link or one-time passcode (treat as not available), session or JWT lifetime, rate limits, GDPR or data-processing terms (UNVERIFIED), Apple or Facebook sign-in.
- Constraints: does not work under `netlify dev`; configuration is dashboard-only (no public API); cannot be combined with an external JWT provider. Source: SKILL.md.

### Gumroad

- https://gumroad.com/license-key-lookup exists (HTTP 200, page title "Find your download or license key"). The page is script-rendered, so the form fields were not read. Its purpose is retrieving a download or license key. UNVERIFIED: exactly what it asks for and sends (most likely an email-based lookup).
- Gumroad's help centre says creators can click "Resend receipt" in the customer panel. Source: https://gumroad.com/help/article/78-my-customer-did-not-receive-a-receipt
- An API endpoint `POST https://api.gumroad.com/v2/sales/:id/resend_receipt` is reported by mirrors of Gumroad's docs (https://www.mintlify.com/antiwork/gumroad/api/sales/resend-receipt). The official https://gumroad.com/api page is script-rendered and I could not read it, so this is UNVERIFIED against the official page. It needs the seller's access token and a sale id, and sends to the buyer's email on the sale, not to an address we supply. This is a server-side recovery option for the owner, not something customers trigger.
- The existing code verifies with `https://api.gumroad.com/v2/licenses/verify` (src/server/passport/provider.ts); its header comment already marks Gumroad specifics as UNVERIFIED.

### Repo integration effort

- Session today: HMAC-signed cookie `pp_session` carrying only an opaque customer id and expiry, `SESSION_DAYS = 30`, HttpOnly, Secure, SameSite=Lax, CSRF token derived from the session, same-origin check (src/server/passport/session.ts, config.ts).
- Adding Identity means a second identity namespace, a new mapping store (identity user id to internal customer id), conflict and linking rules, a second cookie or JWT path, new shared-device cases in the 26-scenario matrix, a function-bundle dependency, and Identity email templates. It does not remove purchase-code verification, because entitlement still has to come from Gumroad. Estimate: large relative to the benefit (new auth surface, new tests, new customer states).

## Options

**A. Keep purchase-code authentication, improve the experience (recommended).**
Same security model, no new service. Improvements are copy and flow only: clear "where is my code" help linking to the Gumroad lookup page and receipt email, a prominent "Restore access" path, explicit session-length wording (about 30 days on this device), better error states for wrong, revoked or already-linked codes, and a reminder to keep the code. Optionally, owner-run support procedure: if a customer lost their receipt, the owner resends it from Gumroad's customer panel (or via the resend_receipt endpoint once verified).

- Recurring cost: $0.
- Customer change: no accounts; one code, entered once per device; sign-out and restore stay as is.
- Risks: lost receipts remain a support burden; no password-style recovery; a customer on a new device needs the code again.

**B. Netlify Identity for sign-in, purchase code still needed once to link.**
Identity proves control of an email only. Premium would still require a Gumroad code verified server-side and linked to the identity, so the customer gets two credentials. The main benefit, "sign in on a new device without the code", exists only after the first link, and a verified email must not grant premium, so it cannot replace the code for anyone who has not linked.

- Recurring cost: $0 additional on a credit-based plan per Netlify docs; credit consumption for emails and functions UNVERIFIED. Custom email sender and templates need Pro (a paid plan upgrade, owner approval required).
- Risks: product has been deprecated and then reversed once (policy risk), no documented magic link, session lifetime or GDPR terms, default-sender email deliverability, dashboard-only config, lock-in to Netlify users, higher account-takeover and account-linking attack surface, larger test matrix.
- Migration cost: build mapping and linking, merge rules for shared devices, email flows, tests, legal and privacy copy updates, and an exit path if Netlify changes course.
- Customer change: create an account (email, password, confirmation email), link the purchase once, then sign in anywhere.

**C. Other.**

- Auth0 (Netlify extension) or Supabase Auth: more capability (magic link, MFA) but a new external service, new data processor, and likely cost beyond a free tier; requires owner approval and violates the "no new service" default.
- Gumroad-only restore: let the customer enter an email, and rely on Gumroad's own lookup email to deliver the code. This keeps Gumroad as the proof of purchase and sends the code only to the buyer's inbox, so it fits the constraints. Our own site must not email a code or grant access from an email match alone.

## Recommendation

Choose A. Netlify Identity is available at no listed extra cost and is currently supported, so it is feasible, but it adds a second credential, cannot replace the purchase code, lacks documented magic link, session and GDPR details, and has real integration and attack-surface cost for little customer gain at $19.99 one-time. Revisit only if support volume from lost codes becomes material.

Concrete A changes: restore page copy that points to Gumroad's "Find your download or license key" page and the receipt email, plain-language session length, specific error messages, and a "lost code" help path. No change to entitlement, cookies or Blobs.

## Exact recurring cost

- A: $0 added.
- B: $0 added per docs on a credit-based plan, with UNVERIFIED credit use; custom email requires a Pro plan (price not researched here).
- C: depends on provider; not approved.

## For customers

- A: nothing breaks; restore and recovery become clearer.
- B: every customer would need an account and email confirmation plus the code.

## Open verification items

Read Gumroad's official API page in a browser for `resend_receipt` and the lookup form behaviour; confirm credit use, rate limits, session lifetime, magic link and GDPR terms with Netlify support or the registration-login and use-in-functions pages before any reconsideration.

---

## Addendum (2026-11-28): "verify purchase once, then sign in with email" assessment

Assessment only, no code changed. Sources: the passport server files (session.ts, store.ts, api.ts, provider.ts, config.ts, kv.ts, netlify.ts), the client files (premium-client.ts, device-owner.ts, AccessForms.tsx), docs/SECURITY-REVIEW.md row 4b, and the Netlify pages cited below. UNVERIFIED means no official page I could read states it.

### Owner position and where the earlier text was too strong

The sentence "little customer benefit" is withdrawn for one case: a customer on a new device, or after the 30-day cookie lapses, who has lost the receipt. Today they need the code again. A one-time link from a purchase to an email they control removes that. The earlier cost and risk findings stand, but the design below is narrower than "Netlify Identity for sign-in" and avoids most of them.

### (a) Is purchase-to-email linking feasible without migrating data? Yes.

Today: `customers-<env>` holds `customer/<cus>` (record with entitlement, sealed code, save) and `purchase/<hash>` -> `{cus}`; sessions are stateless cookies naming only `cus`; `activate()` is the single place that turns a verified purchase into a customer. Nothing in a record needs to change.

**New keys (additive, same store, no existing record rewritten):**

- `identity/<H(email)>` -> `{v:1, cus, linkedAt, label}` where `H` is an HMAC of the lower-cased, trimmed email with its own derived key (as `purchaseRefHash` does). Created with `onlyIfNew`, so one email maps to at most one customer even under a race. `label` is a masked display string such as `j***@gmail.com`; the plain email is never stored.
- `links/<cus>` -> `{v:1, ids:[H...]}` (cap 3), so the account page can list and remove them and `remove()` can delete them. Kept out of `CustomerRecord` on purpose.
- `challenge/<H(email)>` -> `{codeHash, purpose, cus?, exp, attempts}`, short-lived, compare-and-set (existing `KV.update`), deleted on success.
- Key on the email hash, not on a provider's user id. Then any proof-of-email mechanism (own code, Identity, anything later) maps to the same `identity/` records, which is the main lock-in defence.

**Linking flow (one time, needs an existing code session):**

1. Customer activates or restores with the purchase code as today (Gumroad verified, entitlement `active`).
2. In Account: "Add an email for easier sign-in". `POST /api/identity/link/start {email}` (session + CSRF + same-origin; refused unless entitlement is active) emails a one-time code to that address.
3. `POST /api/identity/link/confirm {code}` checks the code against the stored hash, then writes `identity/<H>` and `links/<cus>`. The email is chosen by the customer and proven by mailbox control; the purchase email is never consulted and never trusted.

**Later sign-in:**

1. `POST /api/identity/signin/start {email}` always answers the same generic 200 (no account enumeration); it sends a code only if `identity/<H>` exists.
2. `POST /api/identity/signin/confirm {email, code}` mints the same `pp_session` cookie and the same response body as `access()` (csrf, owner tag, save). The entitlement is read from the customer record and re-verified with Gumroad on the existing 24h schedule, so an email session is never stronger than the code that created the link. Premium is still returned only by `/api/premium/adventures` after `freshEntitlement`.

**Management:** `GET /api/identity` (masked list), `POST /api/identity/unlink {id}`, plus delete-account and export extended to cover `links/` and `identity/`. In total 6 new routes, all inside the existing routes table in api.ts; the `/api/identity/*` paths need the stricter access limiter (today only paths starting `/api/access/` get it).

**Conflict cases:**

| Case                                                       | Behaviour                                                                                                                                                                                                                        |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Email already linked to another customer                   | Refuse with a generic "already linked to another passport"; the customer restores with their code instead. Never merge two customers.                                                                                            |
| Code already linked to an email                            | Allowed: add up to 3 emails; each email belongs to exactly one customer.                                                                                                                                                         |
| Customer has two emails (work and home)                    | Both map to the same `cus`; either signs in.                                                                                                                                                                                     |
| Same purchase, activated on a second device before linking | Same `cus` already (purchase hash), so linking is idempotent.                                                                                                                                                                    |
| Refund, dispute or revocation                              | Sign-in still authenticates and the account page shows the existing revoked wording; no premium. Link is kept (progress and re-purchase continuity). Linking a new email is refused unless active. Delete-account removes links. |
| Email typed with a typo that someone else owns             | The code goes to the wrong mailbox; the owner cannot confirm, nothing is written.                                                                                                                                                |
| Someone holds a leaked code                                | Equivalent to today: the code already grants access, and the receipt with the code sits in the same mailbox. Mitigation: visible masked list, unlink, and a sign-out-everywhere epoch (below).                                   |
| Shared device                                              | Sign-in mints the same customer id, so the existing owner tag and "Start fresh / Keep local only" choice apply unchanged.                                                                                                        |

**26-scenario matrix impact:** the matrix covers entry by activation and by Restore. Email sign-in is a third entry path, so rerun the whole matrix unchanged and add roughly 10 checks: B signs in by email on A's device (conflict must appear, no upload of A's data), A returns by email (normal resync), unlinked email (generic answer, no session), refunded customer by email (authenticated, not entitled, no library), unlink then sign-in fails, wrong and expired code, attempt lockout, race linking one email to two customers, delete-account clears links. No existing scenario should change.

### (b) Genuine blockers versus convenience

**Genuine (need an owner decision or cannot be engineered away):**

1. **There is no email sender anywhere in the stack.** package.json has no email dependency; docs/EMAIL-NUDGES.md chose Gumroad workflows and explicitly rejected an own backend; Gumroad sends only its receipt. So any email sign-in needs either a new sending service (even a free one adds a processor, DNS records for SPF/DKIM, and a rate cap; the Resend figures recorded in EMAIL-NUDGES.md, 100 per day on the free transactional tier, are from 2026-11-26 and not re-checked) or Netlify Identity's built-in sender. Both conflict with "no new service" until approved.
2. **Netlify Identity cannot do the passwordless version.** The pages read document email and password signup, external OAuth providers, recovery and invite. Magic link or one-time code is not documented (UNVERIFIED, treat as unavailable). With Identity the customer would create a password held by Netlify (not by us, so the rule is technically met), and the confirm and recovery emails come from `no-reply@netlify.com` in Netlify's wording; custom sender and templates need Pro (paid, not approved).
3. **Unverifiable platform behaviour for Identity:** credit use by Identity or its emails (not on the plans page or the credit FAQ), JWT and refresh lifetime (`nf_jwt` and `nf_refresh` are named, no lifetimes), rate limits beyond the email ones below, data location and GDPR terms, TanStack Start guidance (not stated; our API is a plain Netlify Function, so the documented `getUser()` in Functions would apply, but that is an inference), and export of the user list (not documented).
4. **Lock-in:** an Identity user store lives only in Netlify's dashboard-configured service. Mitigated only if our mapping is keyed on the email hash, as above.
5. **Persistent abuse limits are required for any own-code design.** The current limiter is in-memory per function instance (limits.ts says so). That is acceptable for license-code guessing but not for a six-digit email code or for mail-bombing a third party. Attempt counters and per-email send counters must live in Blobs with compare-and-set. This is feasible with the existing `KV` interface, but it is real security work, not wording.
6. **New personal data:** hashed emails plus transient plain emails at send time. privacy.tsx, CUSTOMER-DATA.md, export and delete need updating, and the owner must accept the processor.

**Convenience (effort, not risk):** new routes and limiter rule; a Link card in Account and an "Email sign-in" option on the restore page; challenge store and code format; masked list UI; test harness additions; Identity cannot run under `netlify dev` (documented), so Identity code could be tested only on deploy previews, whereas the own-code design runs under the existing MemoryKV tests; copy and policy edits.

### (c) Netlify Identity facts read from official pages (2026-11-28)

| Topic                       | Result                                                                                                                                                                                                                                                    |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cost                        | "Included at no additional cost on all credit-based plans and Enterprise plans"; unlimited active users.                                                                                                                                                  |
| Credit use                  | Not stated on the plans page or in the credit-based billing FAQ (UNVERIFIED). The FAQ lists only deploys, AI inference, compute, bandwidth, requests; forms submissions are free.                                                                         |
| Magic link or one-time code | Not documented. Email and password plus OAuth only.                                                                                                                                                                                                       |
| Email sender                | `no-reply@netlify.com` by default; custom sender (SMTP) and custom templates need Pro or higher.                                                                                                                                                          |
| Email limits                | Confirmation: at most 3 per address per 24h (aliases such as `+test` share the limit) and at least 15 minutes between sends. Recovery: at most 1 per 15 minutes per user, returns 429. No overall volume figure or deliverability statement (UNVERIFIED). |
| Session or JWT lifetime     | Cookies `nf_jwt` and `nf_refresh` and `refreshSession()` are named; lifetimes not stated (UNVERIFIED).                                                                                                                                                    |
| Local dev                   | "Identity does not run under `netlify dev`." Test on a deploy.                                                                                                                                                                                            |
| Server use                  | `getUser()` works in Netlify Functions and Edge Functions; login, signup and logout endpoints need CSRF protection.                                                                                                                                       |
| Data location, GDPR, export | Not stated (UNVERIFIED).                                                                                                                                                                                                                                  |

**Cheapest alternative without a new vendor:** none exists that gives email sign-in. The only no-new-vendor email path is Identity's built-in sender, which brings passwords and the unverified items above. The own one-time-code design needs a sender, so it needs one approval decision. The free, vendor-free improvement is the existing Gumroad lookup, which emails the receipt (with the code) to the buyer and sends nothing from our side.

### (d) Session semantics, confirmed from code

- **Fixed, not sliding.** `signSession` sets `exp = now + 30 days` and it is called only in `access()` (activate and restore). `GET /api/session` returns `expiresAt` but never re-issues the cookie. Nothing renews it.
- **Cookie:** `pp_session=<payload>.<hmac>; Path=/; Max-Age=<remaining>; HttpOnly; Secure; SameSite=Lax`. Payload `{v:1, cus, exp}` only. CSRF token = HMAC of `cus|exp`, derived from the session; state changes also need a same-origin check.
- **24h re-check:** `freshEntitlement` re-verifies with Gumroad when the stored `lastVerifiedAt` is over 24h old and the request is `/api/session`, premium, or push. `unavailable` changes nothing. A refund, dispute or revoke flips the status and deletes push data. An `invalid` answer (a wrong `GUMROAD_PRODUCT_ID` looks identical to an unknown key) never revokes by itself: the entitlement record keeps an optional counter (`invalidChecks`, `firstInvalidAt`, no migration) of consecutive `invalid` re-checks, `valid` resets it, `unavailable` neither counts nor resets, and access is revoked after 3 consecutive `invalid` re-checks spanning at least 3 days (re-checks are at most once per 24h), logged as `entitlement_recheck_invalid` with a count and no code. A wrong product id would therefore revoke after about 3 days: verify the id before launch with `scripts/verify-gumroad.mjs` and the launch gate. Nothing is deleted on revoke except push data; the session cookie itself stays valid and the customer sees the revoked message.
- **On expiry:** the next `/api/session` returns 401 and clears the cookie; the client treats 401 as free, clears the account flag and empties the premium library from memory. Local progress is untouched. I found no dedicated "your session ended" message in premium-client.ts; the customer simply sees the free passport. Only the activation confirmation tells them it lasts "about 30 days" and to Restore with the same code.
- **Stateless limits:** no sign-out-everywhere, no remote revocation. Sign-out clears this device's cookie only.

**Is 90-day sliding proportionate?** The shared-device protections (owner tag, Start fresh, Sign out and clear) protect local data, not the cookie, so a longer cookie does lengthen how long the next person on an unattended device keeps premium access. Refunds are not extended, because entitlement is re-checked every 24h independent of the cookie.

Recommendation: 30 days sliding with an absolute cap of 90 days (renew when under half remains), plus a clear "your session ended, restore" message, and an optional "this is a shared device" tick at sign-in that issues a session cookie with no Max-Age. Go to 90-day sliding only together with a per-customer `sessionEpoch` (optional field, absent means 0, carried in the cookie) so Account can offer "sign out everywhere". Convenience note: CSRF is derived from `exp`, so renewal changes the token; open tabs need `refreshCsrf()` (already present). Old `v:1` cookies must keep verifying. Sliding also smooths the "everyone who bought on launch day expires the same day" email spike that would hit any capped sender.

### (e) Gumroad official customer-facing recovery

The official help pages (gumroad.com/help/article/76-license-keys, /199-how-do-i-access-my-purchase, /78-my-customer-did-not-receive-a-receipt) and gumroad.com/license-key-lookup render with script and returned only titles to my fetches, and help.gumroad.com redirects to gumroad.com/help. I could not read their text. A search summary of those pages (secondary, UNVERIFIED against the page text) says: the lookup page takes the purchase email or a PayPal invoice ID and emails the receipt with the license key to that address; check spam first; the key may show on the product page when signed in to the linked Gumroad account; otherwise contact Gumroad support; sellers can click "Resend receipt" in the customer record. Our existing `LostCodeHelp` copy already matches this. Do not add undocumented endpoints; the owner should read those pages once in a browser before any copy claims more.

### Recommendation

1. **Do now, no vendor, small:** the session changes in (d) (30-day sliding, 90-day cap, expiry message, shared-device tick) and keep Option A copy. About 1 to 1.5 days including tests and the matrix rerun.
2. **Build the email link only if the owner approves one email sender.** Prefer the own one-time-code design keyed on `identity/<H(email)>` over Netlify Identity: passwordless (what the owner described), no Netlify password store, no lock-in, no dashboard-only setup, runs under existing local tests. Identity remains a fallback only if the owner refuses any sender and accepts passwords plus the unverified items. Effort for the own-code design: about 5 to 6 working days (server 2, UI 1.5, tests and matrix 1.5, policy and docs 0.5, sender and DNS setup by the owner 0.5). Identity: about 7 to 9 days plus unknowns. No storage migration in either case; rollback is deleting the `identity/`, `links/`, `challenge/` key prefixes and the routes.
3. **Rules check:** verified email alone never creates premium (a mapping exists only after a Gumroad-verified code session, and entitlement is re-verified every 24h); purchase email is never used as proof; no password storage of ours; no recurring fee on free-tier sender volumes (UNVERIFIED until the chosen sender's current limits are read).

### Risks

Mailbox takeover equals code theft (same exposure as today because the receipt is in that mailbox); sender deliverability and rate cap; persistent throttling must be right; one more thing for support to explain; privacy copy and processor disclosure; refund and chargeback paths need the new tests.

### Decisions the owner must make

1. Approve one transactional email sender (named, free tier, DNS records on the domain), or choose Identity with passwords, or decline email sign-in.
2. Session policy: 30 or 90 days sliding, absolute cap, and whether to add sign-out-everywhere.
3. Maximum linked emails per customer (suggest 3) and whether a refunded customer may keep signing in (suggest yes, no premium).
4. Whether the link prompt is shown at activation or only in Account.
5. Privacy text and processor disclosure sign-off; read the Gumroad help pages in a browser.

## Final decision (server-side sign-out)

Owner decision, final: keep purchase-code authentication, 30-day fixed sessions, no Netlify Identity, Supabase or email provider, and no "sign out everywhere". The sliding/90-day, sessionEpoch and shared-device-tick ideas above are NOT adopted.

One narrow change on existing infrastructure: signed-out cookies no longer replay.

- Cookie payload is now `{v:2, cus, exp, sid}`; `sid` is 128 random bits per sign-in. CSRF derivation (`cus|exp`), cookie attributes, 24h provider re-check, refund/revocation handling and stable customer ids are unchanged.
- `POST /api/session/signout` (still same-origin plus CSRF header) writes one marker `revoked/<hmac(sid)>` -> `{v:1, exp}` with an unconditional put in the existing `customers-<env>` store, then clears the cookie. It is append-only and idempotent, so concurrent sign-outs or a sign-out racing a request cannot conflict; no customer record is touched. If the marker cannot be written it answers 503 `busy_retry` and does NOT clear the cookie, so the customer's Retry still carries a valid session and can actually write the marker (clearing it would make a retry look like "nothing to sign out" while a captured copy stayed valid). The page only reports "signed out" after the 200; on 503 it says "We couldn't fully sign you out on the server. Try again." and shows Retry. "Sign out and clear this device" still wipes local data at once but keeps the server cookie until a retry succeeds.
- Every authenticated request does one strong Blobs `get` of that marker; a hit gives 401 and clears the cookie. If the read fails the request fails closed (500). No in-memory state is the source of truth; no negative cache was added.
- Other devices (different `sid`, same customer) are unaffected. Signing in again mints a new `sid` and returns the same data.
- Legacy `v:1` cookies (no `sid`) are rejected. The product had no real customers before this shipped, so no one is signed out; a stray old cookie just asks for the purchase code.
- Cost: +1 Blobs read per authenticated API request (typically 1 extra read on top of the existing customer-record read; a strong single-key read is roughly tens of milliseconds, same order as the existing read, so about 2x the session-check latency, not a new service); +1 write per sign-out. At this scale it stays inside the existing Netlify plan; no new billable service. Markers are never listed or deleted by the app (Blobs has no TTL); they are ~60 bytes each and only useful until `exp`, so the owner may purge `revoked/` keys older than 30 days at any time with no effect.
- Refund/revocation timing: premium stops at the first premium/push/session request more than 24h after the last provider check (up to 24h delay unless the owner forces `lastVerifiedAt`/status). Replaying an old cookie cannot undo that: the entitlement lives on the customer record, not in the cookie.
- Tests: `premium-e2e.test.ts` ("sign-out is enforced on the server") and `security-api.test.ts`.
- **Failed sign-out survives a reload.** When the server cannot record a sign-out (plain or "Sign out and clear this device"), the browser sets the local flag `pp.acct.signout-pending.v1` (value `signout` or `clear`; no content; listed in `CUSTOMER_LOCAL_KEYS`). While it exists the app asks the server nothing on load, applies no entitlement, loads no premium library and syncs or restores nothing; a notice (every page via `SessionNotices`, and the account panel on My Passport) shows "We couldn't fully sign you out on the server. Try again." with Retry. Retry fetches a token from `/api/session`, calls sign-out, and on success (or when no session is left) removes the flag. A fresh sign-in with the purchase code also removes it. Ordinary page loads without the flag make no extra request. Tests: `signout-pending.test.tsx`. Limit: with storage blocked the flag lasts for that tab only.

## Amendment: sliding renewal with an absolute ceiling (experience-final)

Supersedes "30-day fixed sessions" above for session length only. Everything else in the final decision stands (purchase-code sign-in, no new vendor, no "sign out everywhere", server-side sign-out).

- **Lifetime:** 30 days, renewed on use. When `GET /api/session` succeeds, the customer is still entitled after the fresh provider check, the session id is not revoked, and under half (15 days) of the cookie's life remains, the response re-issues `pp_session` with the SAME `cus` and `sid`, a new `exp` (now + 30 days) and the same `iat`. Same cookie flags as before (HttpOnly, Secure, SameSite=Lax). Nothing else sets a session cookie except sign-in.
- **Absolute ceiling:** `iat` (when the purchase code was last entered) is carried in the signed payload, `{v:2, cus, exp, sid, iat}`. A renewal never moves `exp` past `iat + 180 days` (`SESSION_MAX_DAYS`). After that, re-entering the purchase code is required. A cookie issued before this change has no `iat`: it renews once and gains `iat = that moment`. A future or malformed `iat` is ignored. Access is not perpetual and must not be described as such.
- **CSRF:** now HMAC of `cus|sid` (was `cus|exp`), so renewal does not change it and open tabs keep working. Still checked server-side on every state-changing request. Tabs open at deploy time hold a token from the old derivation and get one `bad_csrf` until the page's existing refresh runs.
- **Kept intact:** revocation marker `revoked/<hmac(sid)>` and its one strong read per authenticated request (renewal adds one more read only on the rare request that renews, to avoid a late Set-Cookie undoing a concurrent sign-out); failed sign-out handling; refund, dispute and revoked handling and the 24h re-check with the invalid counter (a refunded customer is not renewed); legacy `v:1` cookies rejected; signed-out cookies cannot replay or renew; the owner tag and shared-device matrix are untouched; no raw purchase codes stored.
- **At expiry** (35 days without use, or reaching the ceiling): `/api/session` returns 401 and clears the cookie, the page shows the existing "Please sign in again" notice, and the customer restores with their purchase code (receipt email). Local progress is untouched.
- Tests: `src/test/session-renewal.test.ts`.
