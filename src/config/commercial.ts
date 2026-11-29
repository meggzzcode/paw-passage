// The ONE place for commercial configuration: price, feature flags, homepage promo copy, seasonal collection mapping,
// how featured adventures are chosen, and how verified counts are worded. Pages import from here (or from site.ts for
// the offer itself); a test fails if a price or a hard-coded library count appears anywhere else in the source.
//
// Rules: nothing here is premium text, and nothing here names a premium adventure. Counts are never written down:
// they come from the previews API (published total and collections) or from the server's match aggregates, and
// when those are unavailable the wording below says so plainly instead of inventing a number.
import { offer, site } from "./site";
import { BRAND, LIBRARY_CLAIM_MIN } from "./brand";

/** The price. Defined once, in `offer` in src/config/site.ts (it must equal the checkout listing). */
export const price = offer.price;
export const pricing = offer.pricing;
/** The pay-once promise, in one sentence. Pages use this instead of retyping it. */
export const ONE_TIME_LINE = `One payment of ${price}. Yours to keep.`;
/**
 * What "pay once" means in practice. It does not promise unlimited future content or that the service never changes:
 * refunds and revocation still follow the refund policy, and any adventures we add later are a bonus, not a promise.
 */
export const KEEP_LINE = "No subscription. No renewals.";

/**
 * Feature flags for what the pages may MENTION. A flag is false until the feature is shipped and verified, so the
 * site never advertises something that is not there. Flipping a flag changes copy only; it does not build a feature.
 */
export const flags = {
  /** Push reminders in My Passport. PAUSED by the owner (2026-11-26) in favor of email nudges; calendar export stays. */
  notifications: false,
  /** Trip itineraries. Shipped. */
  itineraries: true,
  /** Printable keepsakes and sheets. Shipped. */
  printables: true,
  /** The public "selected previews" showcase (the /previews page and the preview cards). */
  previewsShowcase: true,
  /**
   * Gifting through Gumroad's native "Give as a gift" on the SAME product and price (no custom gift platform).
   * FALSE until the owner has verified it end to end (docs/COWORK-HANDOFF.md, handoff task E8): the recipient receives a
   * usable license key, activation attaches to the RECIPIENT, and a refund revokes it. While false, nothing on the
   * site mentions gifting.
   */
  gifting: false,
} as const;

/** The Gumroad help article that describes the native gift option (read it before flipping `flags.gifting`). */
export const GIFT_HELP_URL =
  "https://gumroad.com/help/article/213-how-do-i-give-a-product-as-a-gift";
/** Secondary action label on /unlock, shown only when `flags.gifting` is true. */
export const GIFT_CTA = "Gift the Adventure Passport";

/** The approved, configured Gumroad guarantee (owner-confirmed 2026-11-28). The Gumroad product setting must say the same. */
export const REFUND_GUARANTEE = "14-day money-back guarantee";
export const SUPPORT_EMAIL = site.contactEmail || "hello@pawsandpassage.com";
/** The approved refund wording (V14), identical on home, /unlock, /faq, /refund-policy, /terms, /contact and docs/GUMROAD-SETUP.md. */
export const REFUND_POLICY_LINES: readonly string[] = [
  "We want you and your dog to love your Adventure Passport. If it's not quite right for you, contact us within 14 days of your purchase for a refund.",
  `We're here to help at ${SUPPORT_EMAIL}.`,
  "Once refunded, access to the full Adventure Passport will end.",
  "Your statutory consumer rights are not affected.",
];
/** The consumer-rights statement shown wherever the guarantee is. */
export const CONSUMER_RIGHTS_LINE = REFUND_POLICY_LINES[3]!;

/**
 * The refund terms in one place, shown next to the buy button BEFORE payment. They summarize src/routes/refund-policy.tsx
 * and state exactly the guarantee configured on the Gumroad product. A test keeps this in step with the policy page.
 */
export const REFUND_SUMMARY: readonly string[] = [`${REFUND_GUARANTEE}.`, ...REFUND_POLICY_LINES];

/** Where the purchase code is, and what to do with it. Used on /welcome, /unlock and mirrored in docs/GUMROAD-SETUP.md. */
export const PURCHASE_CODE_NOTE = "Keep your code safe for signing in on other devices.";

/** The one delivery sentence next to the buy button (Gumroad is named here once). */
export const PURCHASE_DELIVERY_LINE =
  "Your Gumroad receipt has the purchase code that opens it on any device.";

/**
 * How many selected previews the homepage shows, and how they are chosen: the API serves only adventures flagged
 * `showcase: true` in the PRIVATE library data, so the choice is made there. This config never lists adventure ids
 * and never names a premium card.
 */
export const featured = {
  method: "showcase-flag-in-private-data",
  homeCards: 3,
} as const;

/** The paid option's label, shown beside the free one: "The full Adventure Passport — <price> once." */
export const FULL_OPTION_LABEL = `${BRAND.fullOptionName} — ${price} once.`;

/** Homepage promo copy. Keys, not layout: the page reads these so wording lives in one place. */
export const homePromo = {
  eyebrow: BRAND.hero.eyebrow,
  titleLead: BRAND.hero.titleLead,
  titleEm: BRAND.hero.titleEm,
  titleTail: BRAND.hero.titleTail,
  lede: BRAND.hero.support,
  ctaNote: BRAND.hero.ctaNote,
  productLine: BRAND.hero.productLine,
  commercial: ONE_TIME_LINE,
  primaryCta: BRAND.hero.primaryCtaFree,
  /** The one clear secondary action under "A few places to start": opens the collections. */
  collectionsCta: "Explore adventures",
  /** The quiet link beside it: selected public previews (cards without the steps). */
  secondaryCta: `Get the full Passport — ${price}`,
  demo: {
    eyebrow: "See it in action",
    title: "How it works, in five steps",
    intro: "Real screens from the free adventure, shown with a sample dog.",
  },
} as const;

/** Home page copy (V14, exact wording). */
export const HOME_EXPLAIN =
  "The Adventure Passport is your personal digital adventure journal, filled with activities to enjoy with your dog, experiences to discover and memories to make along the way.";
export const HOME_WORLDS_SUB =
  "Rainy afternoons, spontaneous outings, playful moments or quiet days at home. Find adventures that suit your dog and your day.";
export const HOME_KEEPSAKE_SUB =
  "Give your favorite moments a little something extra. Turn your own dog's photos into personalized postcards, magazine covers, collectible cards and more.";
/** World tile descriptions on the home page, keyed by world id (the collections page keeps its own blurbs). */
export const HOME_WORLD_BLURBS: Readonly<Record<string, string>> = {
  cozy: "Make staying in a little more special.",
  dates: "Enjoy a special outing together.",
  outdoors: "Find new ways to explore the world around you.",
  play: "Games, challenges and moments of playful fun.",
  chapters: "From puppyhood to the golden years.",
  getaway: "Make the most of days away together.",
};

/** Honest wording for the library size. `total`/`collections` must come from the previews API, never from here. */
export const LIBRARY_FALLBACK = "A much larger library of adventures, for every kind of dog.";
export function libraryLine(
  total: number | null | undefined,
  collections: number | null | undefined,
) {
  if (typeof total !== "number" || !Number.isFinite(total) || total < 1) return LIBRARY_FALLBACK;
  const c = typeof collections === "number" && collections > 0 ? collections : 0;
  // Never print a number below the approved claim ("100+"): a small count (a preview, an empty store) is not the library.
  const shown = total >= LIBRARY_CLAIM_MIN ? `${total}` : `${LIBRARY_CLAIM_MIN}+`;
  return `${shown} adventures${c ? ` across ${c} ${c === 1 ? "collection" : "collections"}` : ""}, for every kind of dog.`;
}

/**
 * Ideas for the current month, by calendar month (1 = January). Hemisphere-agnostic on purpose: only collections that
 * do not depend on the weather or the season are mapped, and the copy names the month, never "summer" or "winter".
 * Every slug must exist in content/collections.yml (a test checks).
 */
export const SEASONAL_COLLECTIONS: Readonly<Record<number, readonly string[]>> = {
  1: ["five-minute-wonders", "home-sweet-home", "creative-companions"],
  2: ["doggy-date-club", "creative-companions", "taste-and-treat"],
  3: ["the-curious-explorer", "city-explorers", "seasons-together"],
  4: ["seasons-together", "the-curious-explorer", "city-explorers"],
  5: ["doggy-date-club", "city-explorers", "the-curious-explorer"],
  6: ["seasons-together", "five-minute-wonders", "taste-and-treat"],
  7: ["seasons-together", "taste-and-treat", "five-minute-wonders"],
  8: ["seasons-together", "city-explorers", "the-playful-pup"],
  9: ["seasons-together", "the-curious-explorer", "creative-companions"],
  10: ["holidays-and-celebrations", "seasons-together", "doggy-date-club"],
  11: ["holidays-and-celebrations", "home-sweet-home", "taste-and-treat"],
  12: ["holidays-and-celebrations", "home-sweet-home", "five-minute-wonders"],
};
export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** The mapped collection slugs for a month (1-12). Anything else gives an empty list. */
export function seasonalFor(month: number): readonly string[] {
  return SEASONAL_COLLECTIONS[month] ?? [];
}

/** The five-step product demonstration shown on the homepage. Images are real screens of the free adventure. */
export type DemoStep = {
  id: "discover" | "reveal" | "experience" | "collect" | "keepsake";
  label: string;
  title: string;
  body: string;
  src: string;
  alt: string;
  width: number;
  height: number;
};
export const DEMO_STEPS: readonly DemoStep[] = [
  {
    id: "discover",
    label: "Discover",
    title: "Discover an adventure picked for your dog",
    body: "Answer a few questions and see one pick: its time, cost, setting and effort, but not the steps yet. Not quite right? Ask for another before you reveal. The first one you reveal is your free adventure.",
    src: "/demo/1-discover.webp",
    alt: "A free adventure picked for a sample dog: a mystery title with its time, cost, setting and effort, what it needs, and a short reason it was chosen.",
    width: 390,
    height: 700,
  },
  {
    id: "reveal",
    label: "Reveal",
    title: "Scratch or tap to reveal",
    body: "Say yes, then scratch or tap to reveal it. Whichever you prefer.",
    src: "/demo/2-reveal.webp",
    alt: "The same card with a golden panel that says Scratch or tap to reveal, and a button to see another adventure instead.",
    width: 390,
    height: 700,
  },
  {
    id: "experience",
    label: "Experience",
    title: "Go and do it together",
    body: "Clear steps, with signs to watch for. Put the phone away, and stop any time.",
    src: "/demo/3-experience.webp",
    alt: "The revealed free adventure with its twist, what you will need, practical details and numbered instructions.",
    width: 390,
    height: 700,
  },
  {
    id: "collect",
    label: "Collect",
    title: "Collect a stamp",
    body: "Finish whenever you like and a stamp lands in your passport. No streaks, no scores.",
    src: "/demo/4-collect.webp",
    alt: "A passport page showing three illustrated stamps earned from finishing the first adventure.",
    width: 390,
    height: 700,
  },
  {
    id: "keepsake",
    label: "Keepsake",
    title: "See your keepsake style",
    body: "Finishing shows the matching keepsake style as an example. Making your own with your dog's photo is part of the full Passport, and the photo is never uploaded.",
    src: "/demo/5-keepsake.webp",
    alt: "An example keepsake with a sample illustrated dog and a cover headline.",
    width: 390,
    height: 700,
  },
] as const;

/** The trust points repeated on the homepage, /unlock and /faq. Plain statements of what the product does today. */
export const TRUST_POINTS: readonly { id: string; text: string }[] = [
  { id: "digital", text: "Digital: nothing to ship, nothing to install" },
  { id: "one-time", text: `One payment of ${price}, no subscription. Yours to keep.` },
  { id: "guarantee", text: "14-day money-back guarantee" },
  { id: "no-extra", text: "Many adventures cost nothing extra" },
  { id: "dogs", text: "Picks that fit your dog, your day and your budget" },
  { id: "photos", text: "Your photos never leave your device" },
  { id: "recovery", text: "Lost access? Sign in with your purchase code" },
] as const;

export { ANALYTICS_CONSENT_MODE, type AnalyticsConsentMode } from "./analytics";
