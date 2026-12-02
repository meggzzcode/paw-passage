// The one place the homepage and purchase page take their library-size wording from. It states a verified FLOOR, never an exact
// total. The floor is the 50+ claim threshold of the content pipeline (src/passport/library/vocab.ts CLAIM_THRESHOLD), and
// src/test/ui-v2-library-claim.test.ts compares it with the generated content manifest (.private/library-v2/generated/manifest.json
// `counts.availableCores`) whenever that local file exists, so the wording cannot outrun the validated, customer-visible library.
import { CLAIM_THRESHOLD } from "@/passport/library/vocab";

export const LIBRARY_CLAIM_FLOOR: number = CLAIM_THRESHOLD;
/** "50+" */
export const LIBRARY_CLAIM_TEXT = `${LIBRARY_CLAIM_FLOOR}+`;
