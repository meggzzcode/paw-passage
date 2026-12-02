// The personalized preview (Prompt 09 section 28, design specification 6.3). DOM order IS the mandatory mobile sequence:
//  1 label  2 title (the page heading)  3 compact landscape image  4 synopsis  5 time / preparation / setting / cost
//  6 genuine reasons  7 required equipment  8 essential suitability  9 purchase offer  10 one-payment line  11 partial preview
//  12 locked-content explanation  13 benefits  14 second purchase opportunity  15 secondary actions.
// On desktop the same order is kept for screen readers; CSS (screens.css) places the first offer in a sticky right column.
// A compact persistent purchase bar appears on mobile only after the first offer has scrolled past AND the suitability block was
// encountered, and hides while the second offer is on screen. Bottom space is reserved so it never covers a control.
// PUBLIC projection only: nothing below the excerpt exists in the DOM (locked bars are empty elements).
import { useEffect, useRef, useState } from "react";
import { P2Button, P2LinkButton } from "@/components/ui/v2/Button";
import { P2MetaRow } from "@/components/ui/v2/AdventureCard";
import { V2Icon } from "@/components/ui/v2/icons";
import { P2Notice } from "@/components/ui/v2/Notice";
import { OFFER_FEATURES } from "@/components/site/v2/home-content";
import { LIBRARY_CLAIM_TEXT } from "@/design/library-claim";
import { price } from "@/config/commercial";
import { adventureImage } from "@/design/v2/adventure-images";
import type { MatchOutcome } from "@/passport/v2-ui/api";
import {
  collectionTitle,
  practicalFromVersion,
  previewSynopsis,
} from "@/passport/v2-ui/view-model";
import { OFFER, withDogName } from "@/passport/v2-ui/wording";
import { track } from "@/passport/events";
import { Pic } from "./shared";

type Match = Extract<MatchOutcome, { kind: "match" }>;

function Offer({ where, once = true }: { where: string; once?: boolean }) {
  return (
    <div className="p2-offer-block" data-offer={where}>
      <P2LinkButton
        to="/unlock"
        large
        block
        onClick={() => track("purchase_cta_clicked", { where: `preview-${where}` })}
      >
        {OFFER.cta(price)}
      </P2LinkButton>
      {once && <p className="p2-once">{OFFER.once}</p>}
    </div>
  );
}

export function PreviewV2({
  match,
  dogName,
  personalized,
  onFindAnother,
  onEdit,
  busy,
}: {
  match: Match;
  dogName?: string | undefined;
  /** false when the visitor skipped every question: say so instead of implying a personal pick */
  personalized: boolean;
  onFindAnother: () => void;
  onEdit: () => void;
  busy?: boolean;
}) {
  const { card, version, reasons, conditions } = match;
  const image = adventureImage(match.coreId);
  const practical = practicalFromVersion(version, card);
  const offer1 = useRef<HTMLDivElement>(null);
  const suit = useRef<HTMLDivElement>(null);
  const offer2 = useRef<HTMLDivElement>(null);
  const [suitSeen, setSuitSeen] = useState(false);
  const [offer1Past, setOffer1Past] = useState(false);
  const [offer2On, setOffer2On] = useState(false);
  const bar = suitSeen && offer1Past && !offer2On;

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.target === suit.current && e.isIntersecting) setSuitSeen(true);
        if (e.target === offer1.current)
          setOffer1Past(!e.isIntersecting && e.boundingClientRect.top < 0);
        if (e.target === offer2.current) setOffer2On(e.isIntersecting);
      }
    });
    for (const r of [offer1, suit, offer2]) if (r.current) io.observe(r.current);
    return () => io.disconnect();
  }, [match.coreId]);

  useEffect(() => {
    track("preview_viewed", { where: "personalized" });
  }, [match.coreId]);

  const suitability = card.essentialSuitability?.trim();
  return (
    <article className="p2-pv" aria-labelledby="pv-h">
      <p className="p2-eyebrow p2-pv-label">Your adventure match</p>
      <h1 id="pv-h" className="p2-pv-title">
        {card.title}
      </h1>
      <Pic
        image={image}
        collectionTitle={collectionTitle(card.collection)}
        className="p2-pv-img"
        eager
      />
      {image?.label && <p className="p2-cap p2-pv-cap">{image.label}.</p>}
      <p className="p2-pv-syn">{withDogName(previewSynopsis(card.synopsis), dogName)}</p>
      <div className="p2-pv-meta">
        <P2MetaRow practical={practical} />
        <p className="p2-meta p2-pv-version">Version: {version.label}</p>
      </div>
      <div className="p2-pv-why">
        {reasons.length > 0 ? (
          <>
            <h2>Why we picked this for you</h2>
            <ul className="p2-ticks">
              {reasons.map((r) => (
                <li key={r}>
                  <V2Icon name="check" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          !personalized && (
            <p className="p2-meta">
              You skipped the questions, so this is a general suggestion, not a personal one.
            </p>
          )
        )}
      </div>
      {card.requiredEquipment?.trim() && (
        <p className="p2-pv-need">
          <b>What you'll need:</b> {card.requiredEquipment}
        </p>
      )}
      <div className="p2-pv-suit" ref={suit}>
        <P2Notice kind="caution">
          <p>
            <b>Check whether this suits your dog.</b>
          </p>
          {suitability && <p>{suitability}</p>}
          {conditions.length > 0 && (
            <ul className="p2-plain">
              {conditions.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          )}
        </P2Notice>
      </div>
      <div className="p2-pv-offer" ref={offer1}>
        <Offer where="first" />
        <p className="p2-meta p2-pv-support">{OFFER.support(LIBRARY_CLAIM_TEXT)}</p>
      </div>
      <section className="p2-pv-taste" aria-labelledby="pv-taste-h">
        <h2 id="pv-taste-h">A taste of the full adventure</h2>
        <p>{withDogName(card.excerpt, dogName)}</p>
      </section>
      <section className="p2-locked p2-pv-locked" aria-labelledby="pv-lock-h">
        <div className="p2-bars" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </div>
        <h2 id="pv-lock-h">There's more to discover.</h2>
        <p>
          The complete step-by-step plan, the version suited to your dog and the full Passport open
          after you unlock it.
        </p>
      </section>
      <section className="p2-pv-benefits" aria-labelledby="pv-ben-h">
        <h2 id="pv-ben-h">What the Passport includes</h2>
        <ul className="p2-ticks">
          {OFFER_FEATURES.map((f) => (
            <li key={f}>
              <V2Icon name="check" />
              <span>{f}</span>
            </li>
          ))}
        </ul>
      </section>
      <div className="p2-pv-offer2" ref={offer2}>
        <Offer where="second" />
      </div>
      <nav className="p2-pv-more" aria-label="Other ways to explore">
        <P2Button
          variant="secondary"
          onClick={onFindAnother}
          loading={!!busy}
          disabled={match.alternativesRemaining <= 0}
          aria-describedby={match.alternativesRemaining <= 0 ? "pv-no-alt" : undefined}
        >
          Find another
        </P2Button>
        <P2Button variant="secondary" onClick={onEdit}>
          Edit our answers
        </P2Button>
        <P2LinkButton to="/previews" variant="secondary">
          Browse adventures
        </P2LinkButton>
        {match.alternativesRemaining <= 0 && (
          <p id="pv-no-alt" className="p2-meta">
            No other match fits your answers right now. Edit your answers or browse the adventures.
          </p>
        )}
      </nav>
      {bar && (
        <div className="p2-pbar" role="region" aria-label="Unlock the Passport">
          <p>{OFFER.once}</p>
          <P2LinkButton
            to="/unlock"
            onClick={() => track("purchase_cta_clicked", { where: "preview-bar" })}
          >
            {OFFER.cta(price)}
          </P2LinkButton>
        </div>
      )}
    </article>
  );
}

/** Honest no-match (design specification 6.3, Prompt 09 section 16): no fallback adventure is ever shown. */
export function NoMatchV2({ reason, onEdit }: { reason: string; onEdit: () => void }) {
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    h.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section className="p2-nomatch" aria-labelledby="nm-h">
      <h1 id="nm-h" ref={h} tabIndex={-1}>
        Let's find something that fits.
      </h1>
      <p className="p2-lead">
        {reason === "no_alternative"
          ? "We have shown you the closest fit for your answers. There isn't another suitable match right now."
          : "Nothing in our previews suits every detail you told us about, and we won't suggest something that doesn't."}
      </p>
      <p>
        You can change an answer, or browse the adventure previews to see what the Passport holds.
      </p>
      <div className="p2-actions">
        <P2Button onClick={onEdit}>Edit our answers</P2Button>
        <P2LinkButton to="/previews" variant="secondary">
          Browse adventure previews
        </P2LinkButton>
      </div>
    </section>
  );
}
