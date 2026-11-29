// Customer testimonials, as restrained editorial cards. Renders NOTHING (not even spacing) unless at least one entry is
// approved AND has words and a display name (src/config/testimonials.ts, content/testimonials.yml). A per-card label or
// relationship line shows only when the entry supplies one. The rating summary shows only from RATING_SUMMARY_MIN ratings.
import { Star } from "lucide-react";
import { Container } from "@/components/shell/Container";
import { BRAND } from "@/config/brand";
import {
  TESTIMONIALS,
  RATING_SUMMARY_MIN,
  pickByTopic,
  PURCHASE_TOPICS,
  HOME_TOPICS,
  publishable,
  ratingSummary,
  type Testimonial,
} from "@/config/testimonials";

function Stars({ rating }: { rating: number }) {
  return (
    <span className="tm-stars" role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={15} aria-hidden="true" fill={n <= rating ? "currentColor" : "none"} />
      ))}
    </span>
  );
}

/** "5.0 from 10 reviews". Neutral wording: no "verified", no "purchasers". Null below the threshold. */
export function RatingSummary({
  entries = TESTIMONIALS,
  min = RATING_SUMMARY_MIN,
  shown,
}: {
  entries?: readonly Testimonial[];
  min?: number;
  /** How many of the reviews are on the page, so the summary never implies more are shown than are. */
  shown?: number;
}) {
  const s = ratingSummary(entries, min);
  if (!s) return null;
  return (
    <p className="tm-summary" data-testid="rating-summary">
      <Stars rating={Math.round(s.average)} />
      <span>
        <strong>{s.average.toFixed(1)}</strong> from {s.count} reviews
        {typeof shown === "number" && shown < s.count ? `, ${shown} shown` : ""}
      </span>
    </p>
  );
}

export function EarlyTesters({
  entries = TESTIMONIALS,
  compact = false,
  headingLevel = 2,
  framed = false,
  topics,
  max,
  summary = false,
}: {
  entries?: readonly Testimonial[];
  /** The short purchase-page selection (2-3 cards). */
  compact?: boolean;
  headingLevel?: 2 | 3;
  /** Wrap in a page section (home page). Nothing renders when there is nothing to show. */
  framed?: boolean;
  /** Preferred topics, in order, for the selection. */
  topics?: readonly string[];
  max?: number;
  /** Show the rating summary above the cards (only ever appears from the threshold). */
  summary?: boolean;
}) {
  const pool = publishable(entries);
  if (pool.length === 0) return null;
  const shown = pickByTopic(
    pool,
    topics ?? (compact ? PURCHASE_TOPICS : HOME_TOPICS),
    max ?? (compact ? 3 : 6),
  );
  const H = headingLevel === 3 ? "h3" : "h2";
  const block = (
    <section
      className={`tm${compact ? " tm-compact" : ""}`}
      aria-labelledby="testers-h"
      data-testid="early-testers"
    >
      <H id="testers-h" className="tm-h">
        {BRAND.testersHeading}
      </H>
      {summary && <RatingSummary entries={pool} shown={shown.length} />}
      <ul className="tm-list">
        {shown.map((e) => (
          <li key={e.id || e.displayName}>
            <figure className="tm-card">
              {typeof e.rating === "number" && <Stars rating={e.rating} />}
              <blockquote>{e.text}</blockquote>
              <figcaption>
                {e.displayName}
                {e.label ? `, ${e.label}` : ""}
                {e.disclosure ? ` (${e.disclosure})` : ""}
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </section>
  );
  return framed ? (
    <div className="pp-section">
      <Container>{block}</Container>
    </div>
  ) : (
    block
  );
}
