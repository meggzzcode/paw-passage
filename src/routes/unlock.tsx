import { useEffect, useState, useSyncExternalStore } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Container } from "@/components/shell/Container";
import { AppLink } from "@/components/shell/AppLink";
import { AccessForm } from "@/components/passport/AccessForms";
import { track } from "@/passport/events";
import { hasAccountFlag } from "@/passport/premium-client";
import { useEntitlement } from "@/passport/useEntitlement";
import { PASSPORT_PAYMENT } from "@/components/passport/purchase-copy";
import { checkoutUrl } from "@/lib/passport-api";
import { collections } from "@/passport/content";
import { unlockLine, usePremiumSummary } from "@/lib/premium-summary";
import { EarlyTesters, RatingSummary } from "@/components/site/EarlyTesters";
import { BRAND, LIBRARY_CLAIM_MIN } from "@/config/brand";
import {
  flags,
  FULL_OPTION_LABEL,
  GIFT_CTA,
  KEEP_LINE,
  libraryLine,
  price,
  REFUND_SUMMARY,
} from "@/config/commercial";
import { CompareTable } from "@/components/site/CompareTable";
import { PurchaseStrip } from "@/components/site/PurchaseStrip";
import { PhotoFilterExamples } from "@/components/site/PhotoFilterExamples";
import { PURCHASE_EXAMPLES } from "@/components/site/keepsake-examples";
import { pageHead } from "@/lib/seo";
import "@/design/ux-detail.css";
import "@/design/home-v9.css";
import { FaqList } from "@/components/site/FaqList";
import { FAQS, UNLOCK_FAQ_IDS } from "@/components/site/faq-content";

export const Route = createFileRoute("/unlock")({
  head: () =>
    pageHead({
      title: `Get the Adventure Passport: ${price} Once`,
      description:
        "Find something enjoyable for ordinary days with your dog. Your first adventure is free; the full Adventure Passport is one payment, yours to keep. No subscription.",
      path: "/unlock",
    }),
  component: Unlock,
});

const ACTIVATE_ID = "activate-code";
const ACTIVATE_HASH = `#${ACTIVATE_ID}`;

/** True on this browser when a purchase was activated here before. Server render and first client render say false. */
const noopSubscribe = () => () => {};

const BENEFITS: readonly (readonly [string, string])[] = [
  [
    "Something to do on any kind of day",
    "Picks that fit your dog, your time and your budget: rainy afternoons, quick activities, no-spending days and quiet days with an older dog.",
  ],
  ["Mystery adventures", "A surprise, revealed when you are ready."],
  ["Collections, not endless searching", "Adventures grouped by the kind of day you are having."],
  [
    "Memories to keep",
    "A stamp for every adventure, and keepsakes from your own photos: a postcard, magazine cover or trading card.",
  ],
  ["Ideas to save", "Save adventures, build your own lists and add an outing to your calendar."],
];

function Unlock() {
  const ent = useEntitlement();
  const summary = usePremiumSummary();
  const flagged = useSyncExternalStore(noopSubscribe, hasAccountFlag, () => false);
  const entitled = ent.status === "entitled";
  // A returning customer is never shown the sales page while we are still checking: neutral state until we know.
  const pending = !entitled && (ent.status === "checking" || (flagged && ent.status === "free"));
  const [submitted, setSubmitted] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  useEffect(() => {
    if (submitted && entitled) setCodeOpen(true); // keep the "confirmed" message visible after activating here
  }, [submitted, entitled]);
  useEffect(() => {
    if (!entitled && !pending) track("unlock_viewed");
  }, [entitled, pending]);
  const showCode = (!entitled && !pending) || submitted;
  // "Already have a code?" near the top is a real link to the single activation form lower on the page. It opens the form
  // and moves focus to the code input (keyboard and screen reader users land in the field, not just near it).
  const [focusTick, setFocusTick] = useState(0);
  useEffect(() => {
    if (!showCode) return;
    if (window.location.hash === ACTIVATE_HASH) {
      setCodeOpen(true);
      setFocusTick((n) => n + 1);
    }
  }, [showCode]);
  const openCode = (e: React.MouseEvent) => {
    e.preventDefault();
    setCodeOpen(true);
    setFocusTick((n) => n + 1);
  };
  useEffect(() => {
    if (focusTick === 0) return;
    const form = document.getElementById(ACTIVATE_ID);
    form?.scrollIntoView?.({ block: "start" });
    form
      ?.querySelector<HTMLInputElement>("input[name=purchase-code]")
      ?.focus({ preventScroll: true });
  }, [focusTick]);
  // ONE activation form. It sits at the same place in the tree in every state, so activating here (which flips the page
  // to its entitled state) keeps the confirmation message and the Continue links on screen.
  const code = showCode ? (
    <details
      key="code"
      className="ux-code pa-card ed-disclosure bp-code"
      open={codeOpen}
      onSubmitCapture={() => setSubmitted(true)}
      id={ACTIVATE_ID}
      data-testid="code-section"
    >
      <summary
        onClick={(e) => {
          e.preventDefault();
          setCodeOpen((v) => !v);
        }}
      >
        Enter your purchase code
      </summary>
      <AccessForm kind="activate" embedded />
    </details>
  ) : null;

  const link = checkoutUrl();
  const verified = summary
    ? unlockLine(summary)
    : libraryLine(LIBRARY_CLAIM_MIN, collections.length);

  let top: React.ReactNode;
  if (pending && !submitted)
    top = (
      <>
        <h1 className="ed-h1">The Adventure Passport</h1>
        <p role="status" aria-busy="true">
          Checking your Passport...
        </p>
      </>
    );
  else if (entitled)
    top = (
      <>
        <p className="ed-overline">Thank you</p>
        <h1 className="ed-h1">You have the Passport</h1>
        <p className="ed-lede">
          The full library is open on this device, and it is yours to keep. Pick up wherever you
          like.
        </p>
        <p>
          <AppLink to="/discover" className="ed-btn ed-btn-primary">
            Find today's adventure
          </AppLink>{" "}
          <AppLink to="/passport" className="ed-btn ed-btn-secondary">
            My Passport
          </AppLink>
        </p>
        <p className="pa-fine">
          Using another device?{" "}
          <AppLink to="/restore-access" className="pa-linkbtn">
            Restore access
          </AppLink>
          . Questions?{" "}
          <AppLink to="/contact" className="pa-linkbtn">
            Contact support
          </AppLink>
          .
        </p>
      </>
    );
  else
    top = (
      <header className="bp-hero">
        <h1 className="bp-h1">{BRAND.unlockHeadline}</h1>
        <p className="bp-lede">
          The Adventure Passport is a personalized digital adventure journal for you and your dog:
          something fun to do on any kind of day, and lasting ways to remember it. It works in your
          browser, so nothing is shipped.
        </p>
      </header>
    );

  const sales = !entitled && !pending;
  return (
    <Container>
      <div
        className={entitled ? "pa-page ux-owned" : "pa-page bp"}
        data-testid={entitled ? "unlock-entitled" : undefined}
      >
        {!sales && <div key="top">{top}</div>}
        {sales && (
          <div className="bp-grid">
            <div key="top" className="bp-top">
              {top}
            </div>
            <aside className="bp-offer" aria-labelledby="buy-h" data-testid="buy-panel">
              <h2 id="buy-h" className="ed-h2">
                Get the Adventure Passport
              </h2>
              <RatingSummary />
              <p className="bp-price">
                <strong>{PASSPORT_PAYMENT}</strong> {KEEP_LINE}
              </p>
              <details className="pa-fold ed-disclosure" data-testid="refund-terms">
                <summary>Refund terms, before you pay</summary>
                <div className="pa-fold-body">
                  <ul className="co-plain">
                    {REFUND_SUMMARY.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                  <AppLink to="/refund-policy" className="pa-linkbtn inline-flex items-center">
                    Read the full refund policy
                  </AppLink>
                </div>
              </details>
              {link ? (
                <>
                  <a
                    className="ed-btn ed-btn-primary ed-btn-block"
                    href={link}
                    rel="noopener noreferrer"
                    onClick={() => {
                      track("purchase_cta_clicked", { where: "unlock" });
                      track("checkout_handoff");
                    }}
                  >
                    Continue to checkout
                  </a>
                  <p className="ed-meta">
                    You will leave this site for our checkout provider to pay securely, then come
                    back with your code.
                  </p>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="ed-btn ed-btn-secondary ed-btn-block"
                    disabled
                    aria-disabled="true"
                    data-testid="checkout-soon"
                    aria-describedby="checkout-note"
                  >
                    Checkout opens soon
                  </button>
                  <p id="checkout-note" className="ed-meta">
                    Nothing can be bought yet, and nothing is charged.
                  </p>
                </>
              )}
              <ul className="bp-reassure">
                <li>Your photos stay private, on your device.</li>
                <li>Lost access? You can restore it with your purchase code.</li>
                <li>
                  Questions?{" "}
                  <AppLink to="/contact" className="bp-link">
                    Contact support
                  </AppLink>
                  .
                </li>
              </ul>
              <ul className="ux-access-links bp-access" aria-label="Already purchased?">
                <li>
                  <a
                    href={ACTIVATE_HASH}
                    className="pa-linkbtn"
                    data-testid="have-code-link"
                    onClick={openCode}
                  >
                    Already purchased? Activate your code
                  </a>
                </li>
                <li>
                  <AppLink to="/restore-access" className="pa-linkbtn">
                    Or restore access on a new device
                  </AppLink>
                </li>
              </ul>
              {flags.gifting && link && (
                <p className="ed-meta">
                  <a
                    className="ed-btn ed-btn-secondary"
                    href={link}
                    rel="noopener noreferrer"
                    data-testid="gift-cta"
                    onClick={() => {
                      track("purchase_cta_clicked", { where: "unlock-gift" });
                      track("checkout_handoff");
                    }}
                  >
                    {GIFT_CTA}
                  </a>{" "}
                  {BRAND.giftLine} Same Passport, same price. On the checkout page, choose the gift
                  option.
                </p>
              )}
            </aside>

            <div className="bp-main">
              <section aria-labelledby="benefit-h" data-testid="benefits">
                <h2 id="benefit-h" className="bp-h2">
                  What the Passport gives you
                </h2>
                <ul className="bp-benefits">
                  {BENEFITS.map(([h, t]) => (
                    <li key={h}>
                      <strong>{h}.</strong> {t}
                    </li>
                  ))}
                </ul>
                <p className="ed-meta">{verified}</p>
              </section>

              <section aria-labelledby="examples-h" style={{ minWidth: 0 }}>
                <h2 id="examples-h" className="bp-h2">
                  Keepsakes and stamps
                </h2>
                <p className="ed-meta">
                  Making keepsakes is part of the full Passport. These are examples, not customer
                  stories: licensed dog photographs, made on your device with the same tool you
                  would use, with sample names.
                </p>
                <PhotoFilterExamples
                  images={PURCHASE_EXAMPLES}
                  compact
                  caption="Your photo on the left, your keepsake on the right. Photos are CC0 (public domain) from Wikimedia Commons."
                />
                <PurchaseStrip />
              </section>

              <section aria-labelledby="compare-h" data-testid="compare">
                <h2 id="compare-h" className="bp-h2">
                  Free and full, side by side
                </h2>
                <CompareTable />
                <p>
                  <AppLink to="/discover" className="ed-btn ed-btn-quiet">
                    Find our first adventure, free
                  </AppLink>
                </p>
              </section>

              <EarlyTesters compact headingLevel={2} />

              <section aria-labelledby="delivery-h" data-testid="delivery">
                <h2 className="bp-h2" id="delivery-h">
                  How you get it, and get it back
                </h2>
                <p className="ed-meta bp-fine">
                  Digital and browser-based, so nothing is shipped. One purchase covers your
                  household on your own devices, with one shared profile for one dog or several (for
                  example, Luna and Milo). After you pay, our checkout provider emails you a receipt
                  with your purchase code (the license key). Enter it in the box below and the full
                  Passport opens on this device. On a new device, use Restore access with the same
                  code. If you have a promo code, that is a discount you enter at the checkout, not
                  here. Lost your code? Check your receipt email, or use the{" "}
                  <a
                    href="https://gumroad.com/license-key-lookup"
                    className="pa-linkbtn"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    checkout provider's license key lookup
                  </a>
                  . Questions?{" "}
                  <AppLink to="/contact" className="pa-linkbtn">
                    Contact support
                  </AppLink>
                  .
                </p>
              </section>
            </div>
          </div>
        )}
        {code}
        {sales && (
          <>
            <section aria-labelledby="faq-h" className="bp-faq">
              <h2 id="faq-h" className="bp-h2">
                Quick answers
              </h2>
              <FaqList
                items={FAQS.filter((f) => (UNLOCK_FAQ_IDS as readonly string[]).includes(f.id))}
              />
              <p>
                <AppLink to="/faq" className="ed-btn ed-btn-quiet">
                  All questions and answers
                </AppLink>
              </p>
            </section>

            <p className="ed-meta">
              Every adventure is a gentle suggestion. Your dog can stop at any time.
            </p>
          </>
        )}
      </div>
    </Container>
  );
}
