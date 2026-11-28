// Customer testimonials. The words live in content/testimonials.yml (Pages CMS form "Testimonials"; how-to in
// docs/TESTIMONIALS-CMS.md). Nothing renders unless an entry is approved:true AND has display text AND a display name.
// A per-card label ("Verified purchase", "Early tester") and a relationship line are OPTIONAL: when present they are shown,
// when absent nothing is implied. This file never invents names, ratings, dates or labels.
import { parse } from "yaml";
import raw from "../../content/testimonials.yml?raw";

export type Testimonial = {
  id: string;
  /** Their words, exactly as given. */
  text: string;
  /** The display name the reviewer approved (it may be a pseudonym). */
  displayName: string;
  /** True only when permission to publish was given. */
  approved: boolean;
  /** 1-5. Counted in the rating summary only when approved and rendered. */
  rating?: 1 | 2 | 3 | 4 | 5;
  /** Which part of the product it speaks to (used to choose a short selection for the purchase page). */
  topic?: string;
  /** Optional per-card label. Use "Verified purchase" only when the purchase was actually verified. */
  label?: string;
  /** Optional relationship disclosure (for example "friend of the founder"). */
  disclosure?: string;
};

/** The rating summary appears only with at least this many approved ratings. */
export const RATING_SUMMARY_MIN = 10;

type RawReview = {
  id?: unknown;
  text?: unknown;
  displayName?: unknown;
  approved?: unknown;
  rating?: unknown;
  topic?: unknown;
  label?: unknown;
  disclosure?: unknown;
};
type RawDoc = { reviews?: unknown } | null;

const str = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v : undefined);

/** Pure parser (exported for tests): ignores anything malformed instead of failing the page. */
export function parseTestimonials(source: string): Testimonial[] {
  let doc: RawDoc = null;
  try {
    doc = parse(source) as RawDoc;
  } catch {
    return [];
  }
  const list: unknown[] = Array.isArray(doc?.reviews) ? (doc.reviews as unknown[]) : [];
  const out: Testimonial[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const r = item as RawReview;
    const n = typeof r.rating === "number" ? Math.round(r.rating) : 0;
    const rating = n >= 1 && n <= 5 ? (n as Testimonial["rating"]) : undefined;
    const topic = str(r.topic);
    const label = str(r.label);
    const disclosure = str(r.disclosure);
    out.push({
      id: typeof r.id === "string" || typeof r.id === "number" ? String(r.id) : "",
      text: typeof r.text === "string" ? r.text : "",
      displayName: typeof r.displayName === "string" ? r.displayName : "",
      approved: r.approved === true,
      ...(rating ? { rating } : {}),
      ...(topic ? { topic } : {}),
      ...(label ? { label } : {}),
      ...(disclosure ? { disclosure } : {}),
    });
  }
  return out;
}

export const TESTIMONIALS: readonly Testimonial[] = parseTestimonials(raw);

/** Only entries that may be shown: approved, with words and a display name. */
export function publishable(entries: readonly Testimonial[]): Testimonial[] {
  return entries.filter((e) => e.approved === true && e.text.trim() && e.displayName.trim());
}

/** Average and count over publishable entries that carry a rating; null below the threshold. */
export function ratingSummary(
  entries: readonly Testimonial[],
  min = RATING_SUMMARY_MIN,
): { average: number; count: number } | null {
  const rated = publishable(entries).filter((e) => typeof e.rating === "number");
  if (rated.length < min) return null;
  const sum = rated.reduce((s, e) => s + (e.rating ?? 0), 0);
  return { average: Math.round((sum / rated.length) * 10) / 10, count: rated.length };
}

/** A short selection for the purchase page: prefers these topics in order, then fills from the rest. */
/** The homepage shows six, chosen to cover everyday situations and the product. */
export const HOME_TOPICS = [
  "older dog",
  "at home",
  "mystery",
  "family",
  "keepsakes",
  "discover",
] as const;
export const PURCHASE_TOPICS = ["value", "ease", "keepsakes"] as const;
export function pickByTopic(
  entries: readonly Testimonial[],
  topics: readonly string[] = PURCHASE_TOPICS,
  max = 3,
): Testimonial[] {
  const pool = publishable(entries);
  const out: Testimonial[] = [];
  for (const t of topics) {
    const hit = pool.find((e) => e.topic === t && !out.includes(e));
    if (hit) out.push(hit);
  }
  for (const e of pool) if (out.length < max && !out.includes(e)) out.push(e);
  return out.slice(0, max);
}
