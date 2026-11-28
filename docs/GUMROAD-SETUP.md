# Gumroad setup runbook (owner)

Plain-language steps to put the $19.99 Adventure Passport on Gumroad and connect it to the site. Written 2026-11-28 from Gumroad's own help center and open-source code (section 1). Nothing here needs a code change except one line in `content/settings.yml`. Never paste a license key, the product id or any secret into chat, a commit, an issue or an email.

## 0. The one-page version

1. Create the product on Gumroad (section 3), publish it, copy its public link and its **product id**.
2. In Netlify (section 5) set `GUMROAD_PRODUCT_ID`, `SESSION_SECRET`, `PP_DATA_KEY` for **Production only**.
3. In Pages CMS "Business settings" (or `content/settings.yml`) paste the public link into **checkoutUrl**. Saving it builds the site once. That single build also picks up the Netlify variables.
4. Run the test plan (section 7) and the launch gate (`node scripts/launch-gate.mjs --env`).
5. Switch the Gumroad product live.

How a customer experiences it: Pay on Gumroad once. Gumroad shows the content page ("View content") and emails a receipt; both show a **license key**. The customer opens `/welcome` (a link on the Gumroad content page and in the receipt), pastes the key, and the full Passport opens. On a new device they sign in with the same key. No second payment, no subscription, no account on our side beyond the key.

## 1. What is confirmed and what is not

Sources were read on 2026-11-28. "Gumroad source" means the open-source repository `github.com/antiwork/gumroad` (main branch as served that day, files named below); "help" means `gumroad.com/help`.

| Item                                      | Status                                        | Detail and source                                                                                                                                                                                                                                                                                                                                                                |
| ----------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Endpoint                                  | CONFIRMED                                     | `POST https://api.gumroad.com/v2/licenses/verify` (help article 76-license-keys, cURL example; Gumroad source `app/javascript/components/ApiDocumentation/Endpoints/Licenses.tsx`)                                                                                                                                                                                               |
| Parameters                                | CONFIRMED                                     | `product_id`, `license_key`, `increment_uses_count` ("true"/"false", default true). `product_id` is REQUIRED for products created on or after 2023-01-09; `product_permalink` is the legacy form (help 76). Without `product_id` a new product gets HTTP 500 (`app/controllers/api/v2/licenses_controller.rb`). The string `"false"` is honoured (`clean_params`, and its spec). |
| Parameters travel in the body             | CONFIRMED                                     | Our adapter sends a form-encoded POST body, never a URL. Gumroad's own spec asserts license keys are not written to its application log.                                                                                                                                                                                                                                         |
| Success response                          | CONFIRMED                                     | `200 {success:true, uses, purchase:{id, sale_id, email, price, refunded, chargebacked, disputed, dispute_won, license_key, ...}}` (help 76; controller; `spec/controllers/api/v2/licenses_controller_spec.rb`)                                                                                                                                                                   |
| Unknown key, or wrong product id          | CONFIRMED                                     | `404 {success:false, message:"That license does not exist for the provided product."}`. Gumroad cannot tell a wrong product id from a wrong key, so a mistyped `GUMROAD_PRODUCT_ID` makes EVERY customer look "invalid" (see risk R1).                                                                                                                                           |
| Disabled key                              | CONFIRMED                                     | `404 {success:false, message:"This license key has been disabled."}`. There is no `license_disabled` field in the verify reply (that field exists only on sales pings).                                                                                                                                                                                                          |
| Access revoked by the seller              | CONFIRMED                                     | `404`, message "Access to the purchase associated with this license has expired."                                                                                                                                                                                                                                                                                                |
| Full refund                               | CONFIRMED (current source)                    | Gumroad now disables the license itself after a full refund (`app/modules/purchase/refundable.rb`, `disable_attached_license_if_fully_refunded!`), so a refund normally arrives as the "disabled" 404, not as `refunded:true`. `refunded:true` is still returned if the key was re-enabled. The adapter handles both.                                                            |
| Partial refund                            | CONFIRMED                                     | Customer keeps access (help 47-how-to-refund-a-customer); `refunded` stays false. The site keeps access too.                                                                                                                                                                                                                                                                     |
| Chargeback / dispute fields               | CONFIRMED                                     | `chargebacked` = chargeback not reversed; `disputed` = a dispute exists; `dispute_won` = reversed (`as_json_for_license`, `ping_notification.rb`). The adapter denies on `chargebacked`, or `disputed` without `dispute_won`.                                                                                                                                                    |
| Other failures                            | CONFIRMED                                     | `400` only when a parameter is not a string; `429` JSON `{success:false,message:"Rate limited..."}` when throttled; 5xx on a Gumroad fault.                                                                                                                                                                                                                                      |
| Rate limit for this endpoint              | UNVERIFIED                                    | No specific limit for `/v2/licenses/verify` found in `config/initializers/rack_attack.rb`; generic limits may exist. The site calls it only on sign-in and at most once per day per customer, and treats 429 as "try again".                                                                                                                                                     |
| License key format                        | CONFIRMED                                     | 32 hex digits in four dash-separated groups of eight, upper case, like `A1B2C3D4-E5F60718-9ABCDEF0-1234ABCD` (`app/models/license.rb`, `generate_serial`; help 76). The site accepts pasted keys in lower case, with spaces, line breaks or quotes and restores that form before asking Gumroad.                                                                                 |
| How a seller turns keys on                | CONFIRMED (differs from older guides)         | Content tab: **Insert, License key** block. There is no longer a "Generate a unique license key per sale" checkbox. Adding the block also issues keys to earlier purchases (help 76).                                                                                                                                                                                            |
| Where the customer finds the key          | CONFIRMED                                     | In the receipt email, on the product's download/content page, and on the product page when Gumroad recognises them (signed in at checkout). Lookup: gumroad.com/license-key-lookup, where they enter the purchase email or PayPal invoice id and Gumroad emails the receipt with the key (help 76).                                                                              |
| Activation limits                         | CONFIRMED                                     | Entirely up to the seller; Gumroad performs no extra checking. `increment_uses_count=false` leaves the counter alone (help 76). The site never limits devices (see 3.5).                                                                                                                                                                                                         |
| Merchant of record, tax                   | CONFIRMED                                     | "Gumroad now acts as the Merchant of Record for all sales ... automatically handle all sales tax collection and remittance worldwide" (help 121-sales-tax-on-gumroad). Fees: 10% + $0.50 per direct sale plus card processing (help 66).                                                                                                                                         |
| Refund rules                              | CONFIRMED                                     | Seller sets the policy; Gumroad may still refund within 90 days to prevent chargebacks; EU 14-day and Brazil 7-day withdrawal rights are honoured even under "no refunds" (help 51, 335).                                                                                                                                                                                        |
| Test purchase                             | CONFIRMED (what it is) / UNVERIFIED (licence) | Buying your own product while logged in charges nothing; a 100% discount code also works; test sales do not appear in the Audience dashboard (help 62-testing-a-purchase). Whether a test or $0 purchase receives a license key is not stated: the key response example shows `price: 0`, and the code makes no exception, but TEST IT (step 1).                                 |
| Redirect to a URL after purchase          | UNVERIFIED, probably not available            | Not found in the help center or the product editor source. Do not rely on it. The plan below uses a button on the content page and the receipt message instead.                                                                                                                                                                                                                  |
| Product with only a license and no files  | UNVERIFIED                                    | Help 60 says cover images can be added "after adding a product file or license", which suggests a license block alone is enough. If Gumroad refuses to publish without a file, attach a one-page PDF that says "Open your Passport at https://pawsandpassage.com/welcome".                                                                                                       |
| License key in a link (`__license_key__`) | CONFIRMED to exist, deliberately NOT USED     | Help 149 lets a content button carry the key. We never put keys in URLs (they land in browser history, server logs and analytics), so `/welcome` takes no key in its address.                                                                                                                                                                                                    |
| Gift purchases                            | UNVERIFIED (flag `gifting` stays off)         | Not part of this launch.                                                                                                                                                                                                                                                                                                                                                         |

Re-check this table after any Gumroad change notice and at the 90-day check-in.

## 2. How the code is wired

| Piece                   | Where it lives                                                                                                                                                                                         | Secret?          | Needs a rebuild to change?                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------- | ---------------------------------------------------------------------------------------------- |
| Public checkout link    | `content/settings.yml` `checkoutUrl` (Pages CMS "Business settings"), read in `src/lib/passport-api.ts` `checkoutUrl()`                                                                                | No (public link) | Yes: it is baked in at build time, and saving it in the CMS triggers the one build you want.   |
| Gumroad product id      | Netlify variable `GUMROAD_PRODUCT_ID`, read only in `src/server/passport/provider.ts` (`selectProvider`) on the server                                                                                 | Treat as private | Netlify applies variable changes to Functions on the next deploy. Set it BEFORE the one build. |
| Session and data keys   | `SESSION_SECRET`, `PP_DATA_KEY` (`src/server/passport/config.ts`)                                                                                                                                      | Yes              | Next deploy                                                                                    |
| Price shown on the site | `offer.price` in `src/config/site.ts` ($19.99)                                                                                                                                                         | No               | Yes; must equal the Gumroad price                                                              |
| Buy button              | `src/routes/unlock.tsx`: a plain `<a href>` to `checkoutUrl`. No overlay script, no embedded checkout, no CSP change. While `checkoutUrl` is empty it shows the disabled "Checkout opens soon" button. | No               | n/a                                                                                            |

The old `VITE_CHECKOUT_URL` build variable is retired. Delete it from Netlify if it exists (the launch gate warns).

A mistyped link cannot ship: `content/settings.yml` is validated at build time (`src/content/schema.ts` using `src/config/checkout.ts`). It must be `https`, on `gumroad.com`, a `*.gumroad.com` store (product page `/l/<slug>`) or `gum.co`, with no placeholder words. A bad value fails the build with a message naming the field. An empty value is allowed (checkout closed) but `node scripts/launch-gate.mjs` FAILS on it, so you cannot go live by accident with a dead button.

The product id and keys never reach the browser: `GUMROAD_PRODUCT_ID` appears only under `src/server/`, no `VITE_` variable carries a secret, and `src/test/gumroad-wiring.test.ts` fails if that changes. The customer's code goes only in the body of a POST to our own `/api/access/*` and from there in the body of a POST to Gumroad. It is never in a URL, a log line or an analytics event. The analytics event `pp_checkout_handoff` fires on the click of the buy link and means only "left for Gumroad"; `purchase_confirmed` fires only after our server has verified a code with Gumroad.

Content Security Policy: the existing report-only policy already allows the Gumroad hosts; a plain link needs nothing, so it is unchanged.

## 3. Gumroad product settings

Create a **Digital product** named **Paws & Passage Adventure Passport**.

1. **Price: $19.99**, a fixed price (no "+" pay-what-you-want). Currency USD. One-time, not a membership. Must equal `offer.price` on the site.
2. **License key:** open the **Content** tab, click **Insert, License key**. Leave "multi-seat licenses" OFF. This is what makes Gumroad create a unique key for every sale.
3. **Content page** (what the buyer sees after "View content"): the license key block, then a short text and a button. Paste:

   > Thank you! Your purchase code (license key) is above. To open your Adventure Passport: go to **pawsandpassage.com/welcome**, paste the code and press Sign in. On a new phone or computer, sign in again with the same code. There is nothing more to pay. Need help? hello@pawsandpassage.com

   Add a button **Open your Passport** linking to `https://pawsandpassage.com/welcome` (plain address, no key in it).

4. **Receipt tab** (Gumroad limits: button text 26 characters, receipt message 500 characters):
   - View-content button text: `Get your code`
   - Receipt message (under 500 characters):

   > Your purchase code (license key) is on the page behind the button above. Then open pawsandpassage.com/welcome, paste the code and press Sign in. Keep this email: on a new device, sign in again with the same code, no second payment. Lost it? Search your inbox for this receipt, or use gumroad.com/license-key-lookup. Questions: hello@pawsandpassage.com

5. **Activations:** do not limit how many times a key can be used. Gumroad performs no limiting of its own and our site never counts uses (`increment_uses_count=false`), so a customer can sign in on their phone, tablet and laptop. Tradeoff: someone could share a code; the cost of a shared code is small, and a refund or chargeback switches that one code off. If sharing ever becomes a real problem, tell the developer before changing anything.
6. **Thumbnail and cover:** upload the 1280x720 cover and a square thumbnail from `marketing/` (use approved photos only; no mock-ups of screens that do not exist). Cover first, no video first (help 60).
7. **Description** (paste, edit freely):

   > A personalized digital adventure journal for you and your dog: something fun to do together on any kind of day, and lovely ways to remember it. Pay once, $19.99, no subscription. You get the full library of adventures and collections, mystery reveals, your own lists, and keepsakes made from your own photos (your photos stay on your device).
   >
   > How it works: after you pay, Gumroad shows you a purchase code (license key) and emails it in your receipt. Open pawsandpassage.com/welcome, paste the code, and your full Passport opens in your browser. Nothing is shipped, nothing to download. Use it on all your own devices with the same code.
   >
   > Your first adventure is free on our site without a code. Questions: hello@pawsandpassage.com

8. **Refund policy:** turn on "Specify a refund policy" and choose a period you are happy with (owner decision, for example 30 days). Our site deliberately names no number (`/refund-policy`, `/terms`, `REFUND_SUMMARY` in `src/config/commercial.ts`: "the checkout provider's terms govern ... shown on the checkout page"), so any period is consistent. Gumroad shows it on the product page and includes it in card disputes (help 335). Whatever you pick, Gumroad still honours EU 14-day and Brazil 7-day withdrawal (help 51); do not promise otherwise anywhere.
9. **Taxes / VAT:** nothing to configure. Gumroad is merchant of record and collects and remits tax (help 121). Gumroad may add tax at checkout for some buyers, so their total can be above $19.99 (the site always says $19.99 and "the price is shown at checkout").
10. **Support email:** set the same address as `contactEmail` in `content/settings.yml` (hello@pawsandpassage.com) in your Gumroad profile/settings so receipts show it.
11. **Payouts and identity (owner only, nobody else can do these):** complete Gumroad's identity and tax details and connect your bank or PayPal under Settings, Payments. Until then you cannot be paid out and Gumroad may hold funds. The owner (not us) is the Gumroad account holder.
12. **Product URL:** under the product's URL box set a short custom ending such as `passport` (help 136), giving `https://<yourname>.gumroad.com/l/passport`. Changing it later breaks the old link, so decide once.
13. **Publish** only after the test plan passes.
14. **Do not** enable gifts, upsells, memberships, affiliates or Discover for this launch (Discover charges a 30% fee, help 66).

Copy the **product id**: it is shown in the License key block on the Content tab while editing (looks like `32-nPAicqbLj8B_WswVlMw==`; it is NOT the short permalink and not the URL ending).

## 4. Customer journey (what a buyer sees)

1. **Before buying** (`/unlock`): price, "one-time, no subscription", refund terms, and, next to the button: "You pay once, securely, on Gumroad. Your purchase code is in your Gumroad receipt email and on the page behind its 'View content' button. Come back here and paste it to open the full Passport."
2. **On Gumroad:** pays; sees the content page with the code and the Open your Passport button; gets the receipt email with the code and the same instructions.
3. **`/welcome`** for someone without a code yet: three short steps, the sign-in box right there, help for a lost code (receipt email, spam folder, Gumroad's license lookup, which emails the receipt to the purchase email; we cannot see or resend codes), a support link, and "On a new device sign in with the same code, nothing more to pay".
4. **After signing in:** the same page turns into the welcome with one next step.
5. **If something is wrong:** invalid code (typo or wrong), refunded, payment dispute, withdrawn, or "Gumroad is not answering right now, try again in a minute; your purchase is safe" (nothing is ever revoked because Gumroad was unreachable).

## 5. Netlify environment variables

Site configuration, Environment variables. Names only; never put values in files.

| Variable                 | Production scope                              | Preview / branch deploy        | Read by                               |
| ------------------------ | --------------------------------------------- | ------------------------------ | ------------------------------------- |
| `GUMROAD_PRODUCT_ID`     | the product id (section 3)                    | **leave empty**                | `provider.ts` (Functions)             |
| `SESSION_SECRET`         | 32+ random characters                         | different throwaway (or unset) | `config.ts`                           |
| `PP_DATA_KEY`            | 32+ random characters, set once, never change | different throwaway (or unset) | `config.ts`, `crypto.ts`              |
| `PP_ALLOW_TEST_PROVIDER` | **never set**                                 | `1`                            | `provider.ts` (ignored in production) |
| `VITE_CHECKOUT_URL`      | **delete** (retired)                          | delete                         | nothing                               |

Scope: use "different value per context" so Production values exist only under Production. Previews use the fake test provider and separate preview stores (`docs/NETLIFY-PREVIEW.md`), so a preview can never call Gumroad or touch production customers. Do not set `GUMROAD_PRODUCT_ID` in previews: a preview that held the real id would let a real code unlock a preview.

Netlify builds are limited: set all variables first, then do the one build by saving `checkoutUrl`. Do not trigger preview builds for this.

## 6. Verify one real key from your own computer

```
GUMROAD_PRODUCT_ID=<product id> node scripts/verify-gumroad.mjs
```

Paste the key when asked (hidden). It prints only `status`, the HTTP code and yes/no for refunded / disputed / chargebacked / disabled. It never prints or stores the key and sends `increment_uses_count=false`. Needs Node 22+. Exit code 0 means "valid".

`status: invalid` for a key you just received almost always means the product id is wrong (Gumroad answers the same way for both).

## 7. Test plan (10 steps, before going live)

You cannot test chargebacks. Everything else can be tried without paying yourself (Gumroad warns that paying your own product can get an account suspended, help 62).

1. **Create a license-bearing test sale.** In Gumroad create a discount code of 100% for the product (Checkout, Discounts). Keep the product unpublished/draft if Gumroad allows previewing it, otherwise publish it for this test only. While logged in as the seller, make a test purchase, or buy with a second email using the 100% code. Check the receipt email AND the content page show a license key. If NO key appears for free/test purchases, note it: then step 2 to 4 need a real paid sale (ask a trusted person to buy with a code that leaves about $1, never your own card).
2. **Check the key shape:** it should look like four groups of eight letters/numbers.
3. **Run the check script** (section 6) with that key: expect `status: valid`, refunded no, disabled no.
4. **Run it with a wrong key** (change one character): expect `invalid`. This proves the product id is right when step 3 was valid.
5. **Check the buy button:** after `checkoutUrl` is set, open `/unlock` on a phone; the button opens the Gumroad product page; the page shows $19.99 and your refund policy.
6. **Sign in on the live site** (or a production-context deploy you control) at `/welcome` with the key: it opens the full Passport. Check on a second device with the same key.
7. **Lowercase and spaces:** paste the key in lower case with spaces around it; it should still work.
8. **Refund:** on a real paid test sale (step 1 note), refund it fully in the Gumroad Sales dashboard. Run the script again: expect `revoked` (Gumroad disables the key itself). On the site, the signed-in device loses access the next time it is used after 24 hours (the server re-checks at most once a day). Test sales are not shown in the dashboard, so they cannot be refunded; use a real sale.
9. **Gumroad outage behaviour** is covered by automated tests (`src/test/gumroad-provider.test.ts`); nothing for you to do.
10. **Chargeback:** cannot be tested. It is covered by field-mapping tests (`chargebacked`, `disputed`, `dispute_won`). Watch the first disputes in the Gumroad dashboard.

Clean up: delete the 100% discount code and any test-purchase leftovers. Never share a real customer's code with anyone, including us.

## 8. Go-live gate

All must be true:

- [ ] Product published at $19.99, one-time, license key block present, refund policy set.
- [ ] Content page and receipt message pasted (section 3); the text names pawsandpassage.com/welcome and the support email.
- [ ] `GUMROAD_PRODUCT_ID`, `SESSION_SECRET`, `PP_DATA_KEY` set in Production only; `PP_ALLOW_TEST_PROVIDER` and `VITE_CHECKOUT_URL` absent.
- [ ] `checkoutUrl` pasted into settings and deployed; `node scripts/launch-gate.mjs --env` (with the production values loaded in your shell) passes.
- [ ] Steps 3, 4, 6 and 8 of the test plan done and noted in `docs/LAUNCH-CHECKLIST.md` rows 8 to 11.
- [ ] Gumroad payout and identity details complete; a support inbox you read daily.
- [ ] `node scripts/check-leaks.mjs dist` clean on the launch build.

## 9. Risks to know

- **R1 wrong product id.** Every customer would be told their code does not match, and the daily re-check treats "invalid" as revoked, so a changed or mistyped `GUMROAD_PRODUCT_ID` can lock existing customers out within a day. Never change it after launch; fix by restoring the old value. (Recommended hardening for a developer: do not revoke on "invalid" during the daily re-check.)
- **R2 Gumroad changes.** The adapter depends on the response shape in section 1. Re-check at 90 days. An unexpected shape produces "unavailable" (nobody is granted or revoked).
- **R3 refund vs disable.** Gumroad disables the key on a full refund, so the site shows "access has been withdrawn" rather than "refunded". A seller can also disable a key by hand, which looks the same.
- **R4 partial refunds** keep access. A key that is shared works for everyone who has it until you disable it in Gumroad.
- **R5 Gumroad receipts are the only recovery path.** We cannot see or resend codes. Gumroad's lookup page behaviour is described in its help (email in, receipt out) but has not been tried by us.
- **R6 rate limits** for the verify endpoint are unknown; the site verifies only on sign-in and once a day per customer.
