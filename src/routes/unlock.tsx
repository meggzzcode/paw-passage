import { useEffect, useState, useSyncExternalStore } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Container } from "@/components/shell/Container";
import { AppLink } from "@/components/shell/AppLink";
import { AccessForm } from "@/components/passport/AccessForms";
import { track } from "@/passport/events";
import { hasAccountFlag } from "@/passport/premium-client";
import { useEntitlement } from "@/passport/useEntitlement";
import {
  OFFER_POINTS,
  OFFER_SUBLINE,
  PURCHASE_CTA,
  PURCHASE_HEADLINE,
  PURCHASE_LEDE,
} from "@/components/passport/purchase-copy";
import { checkoutUrl } from "@/lib/passport-api";
import { collections } from "@/passport/content";
import { unlockLine, usePremiumSummary } from "@/lib/premium-summary";
import { EarlyTesters, RatingSummary } from "@/components/site/EarlyTesters";
import { BRAND, LIBRARY_CLAIM_MIN } from "@/config/brand";
import {
  flags,
  FULL_OPTION_LABEL,
  GIFT_CTA,
  libraryLine,
  price,
  REFUND_GUARANTEE,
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
import { PURCHASE_FAQ } from "@/components/site/faq-content";
import { uiV2 } from "@/design/ui-flag";
import { UnlockV2 } from "@/components/site/v2/UnlockV2";
import { LIBRARY_CLAIM_TEXT } from "@/design/library-claim";

export const Route = createFileRoute("/unlock")({
  head: () =>
    pageHead({
      title: `Get the Adventure Passport: ${price} Once`,
      description: uiV2("unlock")
        ? `Discover ${LIBRARY_CLAIM_TEXT} adventures to do with your dog, personalized to you, with stamps, memories and photo keepsakes. ${price}, one-time purchase.`
        : `Discover over ${LIBRARY_CLAIM_MIN} adventures, themed collections and creative photo keepsakes with the Adventure Passport. ${price}, one-time purchase.`,
      path: "/unlock",
    }),
  component: UnlockEntry,
});

/** Cutover guard (docs/PHASE6-UI.md). */
function UnlockEntry() {
  return uiV2("unlock") ? <UnlockV2 /> : <Unlock />;
}

const ACTIVATE_ID = "activate-code";
const ACTIVATE_HASH = `#${ACTIVATE_ID}`;

/** True on this browser when a purchase was activated here before. Server render and first client render say false. */
const noopSubscribe = () => () => {};

const BENEFITS: readonly (readonly [string, string])[] = [
  [
    "Adventures that fit your life",
    "Find activities suited to your dog, your time and your plans.",
  ],
  ["A little surprise", "Discover something unexpected to enjoy together."],
  [
    "Inspiration for every day",
    "From cozy afternoons to outdoor outings, find ideas for different occasions.",
  ],
  ["Memories worth keeping", "Turn your favorite photos into beautiful personalized keepsakes."],
  ["Make it yours", "Save favorite adventures and plan experiences to look forward to."],
  [
    "Printable digital resources",
    "Four printable pages come with the full Passport, including bingo, a weekend planner and a certificate. Print them or save as PDF at home.",
  ],
];

const DELIVERY_STEPS = [
  ["Make your one-time payment", "Complete your purchase securely through Gumroad."],
  ["Receive your purchase code", "Your code arrives with your purchase details."],
  ["Open your Passport", "Enter your code and start exploring."],
] as const;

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
      className={`ux-code pa-card ed-disclosure bp-code${entitled && submitted ? " is-done" : ""}`}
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
            Sign in there
          </AppLink>{" "}
          with the same code. Questions?{" "}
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
        <h1 className="bp-h1">{PURCHASE_HEADLINE}</h1>
        <p className="bp-lede">{PURCHASE_LEDE}</p>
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
                {BRAND.fullOptionName}
              </h2>
              <p className="bp-price">
                <strong>{price}</strong> {OFFER_SUBLINE}
              </p>
              <RatingSummary />
              <ul className="bp-points" aria-label="What is included">
                {OFFER_POINTS.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
              {link ? (
                <a
                  className="ed-btn ed-btn-primary ed-btn-block"
                  href={link}
                  rel="noopener noreferrer"
                  onClick={() => {
                    track("purchase_cta_clicked", { where: "unlock" });
                    track("checkout_handoff");
                  }}
                >
                  {PURCHASE_CTA}
                </a>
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
              <p className="bp-guarantee" data-testid="guarantee-line">
                {REFUND_GUARANTEE}
                <span>Secure checkout with Gumroad</span>
              </p>
              <details className="pa-fold ed-disclosure" data-testid="refund-terms">
                <summary>Refund terms</summary>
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
              <p className="bp-signin">
                <AppLink to="/restore-access" className="pa-linkbtn" data-testid="have-code-link">
                  Already purchased? Sign in
                </AppLink>
              </p>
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
                      <strong>{h}</strong>
                      <span>{t}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section aria-labelledby="examples-h" style={{ minWidth: 0 }}>
                <h2 id="examples-h" className="bp-h2">
                  Keepsakes and stamps
                </h2>
                <p className="ed-meta">
                  Making keepsakes is part of the full Passport. These are examples, not customer
                  stories, made on your device with the same tool you would use.
                </p>
                <PhotoFilterExamples
                  images={PURCHASE_EXAMPLES}
                  compact
                  caption="Your photo on the left, your keepsake on the right."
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
                    {BRAND.hero.primaryCtaFree}
                  </AppLink>
                </p>
              </section>

              <EarlyTesters compact headingLevel={2} />

              <section aria-labelledby="delivery-h" data-testid="delivery">
                <h2 className="bp-h2" id="delivery-h">
                  How you'll get your Passport
                </h2>
                <ol className="bp-steps">
                  {DELIVERY_STEPS.map(([h, t]) => (
                    <li key={h}>
                      <strong>{h}</strong>
                      <span>{t}</span>
                    </li>
                  ))}
                </ol>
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
              <FaqList items={PURCHASE_FAQ} />
              <p>
                <AppLink to="/faq" className="ed-btn ed-btn-quiet">
                  All questions and answers
                </AppLink>
              </p>
            </section>
          </>
        )}
      </div>
    </Container>
  );
}
