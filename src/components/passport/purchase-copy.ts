// Approved purchase wording used by the completion panel and /unlock. No count is written down here: "Over a hundred"
// is the approved phrase for the verified library (117 unique: 17 free + 100 premium).

import { LIBRARY_CLAIM_MIN } from "@/config/brand";
import { ONE_TIME_LINE } from "@/config/commercial";
import { collections } from "@/passport/content";

/** Free-adventure completion (V14). The CompletionPanel reads these; no popup, no urgency. */
export const PASSPORT_INVITE = `That was just the beginning. Discover over ${LIBRARY_CLAIM_MIN} adventures, create your own lists and turn your favorite moments into personalized keepsakes.`;
export const COMPLETION_PRIMARY_CTA = "See it in My Passport";
export const COMPLETION_FULL_CTA = "Explore the full Passport";
/** Kept for older callers; the free completion no longer repeats the price. */
export const PASSPORT_PAYMENT = ONE_TIME_LINE;
/** The offer card's one line under the price on /unlock. */
export const OFFER_SUBLINE = "One-time purchase. No subscription.";
/** Free adventure card (copy only; the card component is shared). */
export const FREE_ADVENTURE_PRIMARY_CTA = "Complete adventure";
export const BEFORE_YOU_START_LABEL = "Before you start";
export const BREAK_SIGNS_LABEL = "Signs your dog needs a break";
export const PURCHASE_HEADLINE =
  "One passport. Over a hundred adventures. Endless little memories.";
export const PURCHASE_LEDE =
  "More ways to play, explore, connect and make memories with your dog. Your own digital Adventure Passport, filled with personalized adventures for every kind of day.";
export const PURCHASE_CTA = "Get your Adventure Passport";
export const COMPLETION_HEADING = "Another little memory made.";

/** The five offer bullets (home value strip and the /unlock offer card). */
export const OFFER_POINTS = [
  `Over ${LIBRARY_CLAIM_MIN} adventures tailored to your dog.`,
  `${collections.length} themed collections to explore.`,
  "Your own adventure lists and journal.",
  "Personalized photo keepsakes.",
  "Stamps and milestones to collect.",
] as const;

/** Free quiz, mystery and no-match copy (V14). */
export const QUIZ_HEAD = "Let's find your first adventure.";
export const QUIZ_LEDE =
  "Tell us a little about your dog and the kind of day you're having. We'll find something fun for you to enjoy together.";
export const QUIZ_NOTE = "Your first adventure is completely free.";
export const NO_MATCH_ACCEPT = "That works for us";
export const FIND_ANOTHER_LABEL = "Find another adventure";
export const MYSTERY_NOTE =
  "Take your time choosing. Once you reveal an adventure, it's yours to enjoy as your free adventure.";
