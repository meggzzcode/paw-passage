import { useSyncExternalStore } from "react";
import { AppLink } from "@/components/shell/AppLink";
import { P2LinkButton } from "@/components/ui/v2/Button";
import { P2AdventureCard } from "@/components/ui/v2/AdventureCard";
import { P2Accordion } from "@/components/ui/v2/Accordion";
import { P2Notice } from "@/components/ui/v2/Notice";
import { V2Icon } from "@/components/ui/v2/icons";
import { checkoutUrl } from "@/lib/passport-api";
import { price, REFUND_SUMMARY } from "@/config/commercial";
import { LIBRARY_CLAIM_TEXT } from "@/design/library-claim";
import { track } from "@/passport/events";
import { hasAccountFlag } from "@/passport/premium-client";
import { useEntitlement } from "@/passport/useEntitlement";
import { useAuthConfig } from "@/lib/auth-client";
import "@/design/v2/tokens.css";
import "@/design/v2/components.css";
import "@/design/v2/site.css";
import { EXAMPLE_ADVENTURES } from "./home-content";
import { useEffect } from "react";

const noopSubscribe = () => () => {};

export const UNLOCK_FEATURES = [
  `${LIBRARY_CLAIM_TEXT} adventures to do together`,
  "Personalized activity recommendations",
  "Versions for different dogs and lifestyles",
  "Stamps, written memories and downloadable photo keepsakes",
] as const;

/** Purchase page (design specification 6.5). Facts only: one price, no timers, no counters, no pressure. */
export function UnlockV2() {
  const ent = useEntitlement();
  const cfg = useAuthConfig();
  const flagged = useSyncExternalStore(noopSubscribe, hasAccountFlag, () => false);
  const entitled = ent.status === "entitled";
  const pending = !entitled && (ent.status === "checking" || (flagged && ent.status === "free"));
  useEffect(() => {
    if (!entitled && !pending) track("unlock_viewed");
  }, [entitled, pending]);
  const link = checkoutUrl();

  if (pending || entitled)
    return (
      <div className="pp2 p2-page">
        <div className="p2-wrap p2-auth">
          <h1>{entitled ? "You have the Passport" : "Your Adventure Passport"}</h1>
          {entitled ? (
            <>
              <p className="p2-lead">
                The full library is open on this device, and it is yours to keep.
              </p>
              <div className="p2-actions">
                <P2LinkButton to="/discover" large>
                  Explore adventures
                </P2LinkButton>
                <P2LinkButton to="/passport" variant="secondary" large>
                  My Passport
                </P2LinkButton>
              </div>
            </>
          ) : (
            <p role="status" aria-busy="true">
              Checking your Passport...
            </p>
          )}
        </div>
      </div>
    );

  return (
    <div className="pp2 p2-page">
      <div className="p2-wrap">
        <div className="p2-unlock">
          <div className="p2-bps">
            <p className="p2-eyebrow">The Adventure Passport</p>
            <h1>Little adventures to share with your dog.</h1>
            <p className="p2-lead">
              {LIBRARY_CLAIM_TEXT} things to do together, personalized to your dog, with stamps,
              memories and keepsakes to remember them by.
            </p>
            <div className="p2-demo-shots">
              <img
                src="/v2/ui/explore.png"
                alt="Example screen of the Explore page"
                loading="lazy"
                width={560}
                height={700}
              />
              <img
                src="/v2/ui/passport.png"
                alt="Example screen of My Passport with stamps"
                loading="lazy"
                width={560}
                height={700}
              />
            </div>
            <p className="p2-meta">Example screens with sample data.</p>
            <h2>A taste of what is inside</h2>
            <div className="p2-grid p2-g2">
              {[EXAMPLE_ADVENTURES[0]!, EXAMPLE_ADVENTURES[2]!].map((a) => (
                <P2AdventureCard key={a.id} adventure={a} />
              ))}
            </div>
            <h2>Keepsakes from your own photos</h2>
            <div className="p2-ba" style={{ maxWidth: "26rem" }}>
              <figure>
                <img
                  src="/examples/birthday-photo.webp"
                  alt="The original photo of a smiling dog"
                  loading="lazy"
                  width={360}
                  height={640}
                />
                <figcaption>Your photo</figcaption>
              </figure>
              <figure>
                <img
                  src="/examples/birthday.webp"
                  alt="The same photo turned into a birthday keepsake card"
                  loading="lazy"
                  width={540}
                  height={960}
                />
                <figcaption>Your keepsake</figcaption>
              </figure>
            </div>
            <p className="p2-cap">
              An example, not a customer story. Your photos stay on your device.
            </p>
          </div>

          <aside className="p2-unlock-offer" aria-labelledby="offer-h" data-testid="buy-panel">
            <div className="p2-offer">
              <h2 id="offer-h">Your Adventure Passport</h2>
              <div className="p2-price">{price}</div>
              <p style={{ fontWeight: 600, margin: "0.5rem 0 1rem" }}>
                One-time purchase. No subscription.
              </p>
              <ul className="p2-ticks" aria-label="What is included">
                {UNLOCK_FEATURES.map((t) => (
                  <li key={t}>
                    <V2Icon name="check" />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
              {link ? (
                <a
                  className="p2-btn p2-btn-primary p2-btn-lg p2-btn-block"
                  href={link}
                  rel="noopener noreferrer"
                  onClick={() => {
                    track("purchase_cta_clicked", { where: "unlock" });
                    track("checkout_handoff");
                  }}
                >
                  Get my Adventure Passport
                </a>
              ) : (
                <>
                  <button
                    type="button"
                    className="p2-btn p2-btn-secondary p2-btn-block"
                    disabled
                    aria-disabled="true"
                    aria-describedby="checkout-note"
                    data-testid="checkout-soon"
                  >
                    Checkout opens soon
                  </button>
                  <p id="checkout-note" className="p2-help">
                    Nothing can be bought yet, and nothing is charged.
                  </p>
                </>
              )}
              <p className="p2-meta" style={{ margin: "0.75rem 0" }}>
                Complete your purchase securely through Gumroad.
              </p>
              <P2Accordion question="14-day money-back guarantee" id="refund-terms">
                <ul style={{ paddingLeft: "1.25rem", margin: "0 0 0.5rem" }}>
                  {REFUND_SUMMARY.slice(1).map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
                <AppLink to="/refund-policy" className="p2-link">
                  Read the full refund policy
                </AppLink>
              </P2Accordion>
              <p className="p2-meta" style={{ margin: "1rem 0 0.25rem" }} data-testid="access-note">
                {cfg.copy.mode === "email_first"
                  ? "After you buy, sign in with the email address you purchased with. We'll send you a secure link."
                  : "After you buy, Gumroad sends a purchase code. Enter it once on the welcome page to open your Passport, then set up email sign-in for next time."}
              </p>
              <p style={{ margin: 0 }}>
                <AppLink to="/welcome" className="p2-link" data-testid="have-code-link">
                  Already purchased? Sign in
                </AppLink>
              </p>
            </div>
            <div style={{ marginTop: "1rem" }}>
              <P2Notice>
                One payment, through Gumroad. There is no subscription and nothing renews.
              </P2Notice>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
