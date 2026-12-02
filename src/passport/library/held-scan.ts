// Supplementary held-component scan (Prompt 09 section 8). Keyword absence is NOT proof of safety and a keyword hit is NOT proof of a
// hazard: every hit is classified in context. A sentence that prohibits an activity ("No running or water contact") is not an
// instruction to do it, so it is recorded as `prohibition`, not `flagged`. `flagged` hits need a recorded review decision
// (HELD_SCAN_REVIEWS, keyed by hashes only) before the edition may be released; unreviewed means pending_verification.
import { sentences } from "./text.ts";
import { textKey } from "./maps.ts";

export const HELD_PATTERNS: Readonly<Record<string, RegExp>> = {
  H1_unfamiliar_dog_walk:
    /parallel walk|walk(?:ing)? (?:with|alongside) (?:a |an |another |your )?(?:friend|unfamiliar|other) dog|friend'?s dog/i,
  H2_overnight: /overnight|sleep(?:ing)? (?:outside|in a tent)|night camp/i,
  H3_touch_handling:
    /massag|body handling|handling exercise|run your hands|stroke (?:your dog'?s )?(?:body|legs|paws)|touch (?:your dog'?s )?(?:paws?|ears?|mouth|teeth)/i,
  H4_running_fitness: /\brun(?:ning)?\b|\bjog|sprint|fitness|workout|\bjump(?:ing|s)?\b(?! up)/i,
  H5_chew_stuffing:
    /stuffed|\bkong\b|lick ?mat|bully stick|rawhide|antler|\bbones?\b|chew stick|stuff (?:it|a|the)|frozen (?:chew|treat|toy)|edible chew/i,
  H6_recipe:
    /\bbak(?:e|ed|ing)\b|\brecipe|homemade (?:treat|food|biscuit)|peanut butter|\bcook(?:ed|ing)? (?:the|a|some)|frozen yog/i,
  H7_dig_fill:
    /\bdig box|digging (?:box|pit|area|fill)|sandbox|\bsand\b|mulch|fill (?:the|a) (?:box|tub|pit) with/i,
  H8_sound_station:
    /sound (?:station|effect|board|stage)|recorded sounds?|play (?:a )?recording|speaker|crinkle/i,
  H9_puppy_exposure:
    /socializ|habituat|desensiti|expose (?:your )?puppy|puppy exposure|exposure (?:plan|schedule)/i,
  H10_water_contact:
    /puddle|\briver\b|\bshore\b|\bswim|paddl|sprinkler|splash|\bpond\b|wading|\bbeach\b|\bwater (?:play|contact|game)|stream\b/i,
  X_flame: /\bcandle|\bflame|\blantern|\bfire ?pit|campfire/i,
  X_heights: /\bclimb|\bsummit|\bledge\b|\bwall\b.*\bjump|\bperch\b|step stool/i,
  X_draped_shelter:
    /\bdrap(?:e|ed|ing)\b|tent over|blanket over|enclosed (?:space|fort|den)|\bfort\b/i,
  X_unattended:
    /unattended|leave (?:your dog|them|him|her|the dog) (?:alone|unsupervised|with (?:a|the|an|any) )|while you(?:'re| are)? (?:out|away|at work)|walk away from (?:your|the) dog/i,
  X_string_props: /\bstring\b|\bribbon\b|\btape\b|\bcord\b|\brope\b/i,
};
export const GATED_PATTERNS: ReadonlySet<string> = new Set(Object.keys(HELD_PATTERNS));

const NEGATION =
  /\b(?:no|never|not|don'?t|do not|without|avoid|skip|excluded?|nothing|neither|nor|instead of|rather than|isn'?t|aren'?t|can'?t|cannot|must not|rule out|leave out|keep (?:out|away)|out of reach)\b/i;

export interface ScanHit {
  pattern: string;
  /** `prohibition`: the sentence rules the activity out; `flagged`: a plain mention needing review. */
  kind: "prohibition" | "flagged";
  /** Stable key of the sentence (hash only; the sentence itself stays in the local report). */
  sentenceKey: string;
  sentence: string;
}

export function scanText(text: string): ScanHit[] {
  const hits: ScanHit[] = [];
  for (const sent of sentences(text)) {
    for (const [name, re] of Object.entries(HELD_PATTERNS)) {
      const m = re.exec(sent);
      if (!m) continue;
      const before = sent.slice(Math.max(0, m.index - 90), m.index);
      const kind =
        NEGATION.test(before) || /^(?:no|never|do not|don'?t)\b/i.test(sent)
          ? "prohibition"
          : "flagged";
      hits.push({ pattern: name, kind, sentenceKey: textKey(sent), sentence: sent });
    }
  }
  return hits;
}

/** A recorded in-context review of one flagged sentence: `not_an_instruction` clears it; `blocks` keeps the edition unreleased. */
export interface HeldReview {
  decision: "not_an_instruction" | "blocks";
  note: string; // short, generic, no premium text
}
/** key = `${editionId}#${pattern}#${sentenceKey}` */
export type HeldReviews = Readonly<Record<string, HeldReview>>;
export function reviewKey(editionId: string, pattern: string, sentenceKey: string): string {
  return `${editionId}#${pattern}#${sentenceKey}`;
}
