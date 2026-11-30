// Customer testimonials, as restrained editorial cards. Renders NOTHING (not even spacing) unless at least one entry is
// approved AND has words and a display name (src/config/testimonials.ts, content/testimonials.yml). A per-card label or
// relationship line shows only when the entry supplies one. The rating summary shows only from RATING_SUMMARY_MIN ratings.
import { useState } from "react";
import { ChevronDown, ChevronUp, Star } from "lucide-react";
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

/** Cards visible before the "See more" control (the layout's original set). */
const INITIAL_VISIBLE = 6;

function Stars({ rating }: { rating: number }) {
  return (
    <span className="tm-stars" role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={15} aria-hidden="true" fill={n <= rating ? "currentColor" : "none"} />
      ))}
    </span>
  );
}

/** "5.0 out of 5 from 10 early testers". Neutral wording: no "verified", no "purchasers". Null below the threshold. */
export function RatingSummary({
  entries = TESTIMONIALS,
  min = RATING_SUMMARY_MIN,
  shown: _shown,
}: {
  entries?: readonly Testimonial[];
  min?: number;
  /** Kept for callers; the summary states the total and never a "shown" count. */
  shown?: number;
}) {
  const s = ratingSummary(entries, min);
  if (!s) return null;
  return (
    <p className="tm-summary" data-testid="rating-summary">
      <Stars rating={Math.round(s.average)} />
      <span>
        <strong>{s.average.toFixed(1)}</strong> out of 5 from {s.count} early testers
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
  const [open, setOpen] = useState(false);
  const pool = publishable(entries);
  if (pool.length === 0) return null;
  const shown = pickByTopic(
    pool,
    topics ?? (compact ? PURCHASE_TOPICS : HOME_TOPICS),
    max ?? (compact ? 3 : pool.length),
  );
  const extra = compact ? 0 : Math.max(0, shown.length - INITIAL_VISIBLE);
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
      <ul className="tm-list" id="testers-list">
        {shown.map((e, i) => (
          <li
            key={e.id || e.displayName}
            className={extra > 0 && !open && i >= INITIAL_VISIBLE ? "tm-extra" : undefined}
          >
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
      {extra > 0 && (
        <button
          type="button"
          className="tm-more"
          aria-expanded={open}
          aria-controls="testers-list"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Show fewer" : `See ${extra} more`}
          {open ? (
            <ChevronUp size={18} aria-hidden="true" />
          ) : (
            <ChevronDown size={18} aria-hidden="true" />
          )}
        </button>
      )}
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
