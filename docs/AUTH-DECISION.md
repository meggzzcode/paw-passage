# Customer sign-in decision (V11)

Retrieved 2026-11-28. Research only, no code changed. Items marked UNVERIFIED could not be confirmed from an official page.

## Constraints applied

Authentication is separate from purchase entitlement. A verified email never grants premium. A purchase email alone is not proof of purchase. Authorization stays server-side. No new paid service without owner approval. Existing customer ids, Blobs stores, Gumroad verification, shared-device isolation, conflict-safe linking and revocation handling are preserved.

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
