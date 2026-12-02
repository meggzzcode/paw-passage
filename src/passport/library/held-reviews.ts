// Recorded in-context reviews of flagged held-component keyword hits (supplementary scan; see held-scan.ts). Keys are
// `${editionId}#${pattern}#${sentenceKey}` (hashes only, no premium text). A `not_an_instruction` decision clears a hit; `blocks` keeps the
// edition unreleased. Every decision here was made reading the sentence in its edition context (docs/PHASE6-CONTENT.md, section 6).
import type { HeldReviews } from "./held-scan.ts";
export const HELD_REVIEWS: HeldReviews = {
  "lib-this-or-that-V-resting-place#X_unattended#99bf14cb38": {
    decision: "not_an_instruction",
    note: "owner stays beside the dog (activity is supervised together); leave-them-alone means no interaction, not leaving the dog unattended",
  },
  "lib-adventure-comes-to-you-V-bedside#H4_running_fitness#b821ffda0e": {
    decision: "not_an_instruction",
    note: "idiom (let it run its course), not running",
  },
  "lib-best-day-reimagined-V-game-stationary#H4_running_fitness#15ec231739": {
    decision: "not_an_instruction",
    note: "sentence replaces running with a slow version: prohibits running",
  },
  "lib-indoor-activity-arcade-V-small-apartment#H4_running_fitness#a7c63dcbd8": {
    decision: "not_an_instruction",
    note: "stop condition (pause if the dog runs), not an instruction to run",
  },
  "lib-little-shopping-date-V-single-destination#H7_dig_fill#3618002eab": {
    decision: "not_an_instruction",
    note: "keeps the dog away from mulch and soil: prohibition, no dig fill",
  },
  "lib-our-first-little-getaway-V-ground-floor#H2_overnight#2e14a71def": {
    decision: "not_an_instruction",
    note: "stay-with-your-dog supervision sentence for an accommodation stay; not a camping edition (H2 concerns an overnight camping edition); library section 11 records the A53 judgment; lead to confirm",
  },
  "lib-our-indoor-discovery-trail-V-recently-adopted#X_heights#5198a63db3": {
    decision: "not_an_instruction",
    note: "noun (window ledge) as a place the dog already visits, no climbing instructed",
  },
  "lib-quiet-escape-V-garden-bench#H7_dig_fill#d03c41ab95": {
    decision: "not_an_instruction",
    note: "keeps the dog away from mulch and water features: prohibition",
  },
  "lib-scenic-lunch-date-V-walkable#H10_water_contact#c915aabb83": {
    decision: "not_an_instruction",
    note: "route option (a river path), no water contact instructed",
  },
  "lib-seasonal-day-out-V-spring#H7_dig_fill#6dd22ff1b0": {
    decision: "not_an_instruction",
    note: "keeps the dog off mulch and beds: prohibition",
  },
};
