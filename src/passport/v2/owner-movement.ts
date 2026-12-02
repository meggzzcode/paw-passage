// Owner-movement requirements of the RESOLVED edition (Prompt 09 section 14, consultant correction).
// The library carries only a coarse tier (any / limited_ok / full_only). The tier is NOT converted into "prolonged walking":
// each requirement below was read from the edition's resolved instructions (script-checked, see src/test/engine-v2-local.test.ts)
// and recorded by edition id. Requirement keys are materially different movements: standing, floor (sit, kneel or crouch at floor
// level with no seat alternative), brief walking (short stretches, perimeter, a few stops), sustained walking (continuous walking at
// the dog's pace for the outing), stairs.
//  - material: the activity cannot go ahead without it. Unknown owner ability asks one question; "no" excludes.
//  - ordinary: disclosed to the customer; unknown does not ask; "no" still excludes.
// Tier rules for editions with NO entry: any and limited_ok carry no material owner-movement requirement (the tier says the edition
// accommodates limited mobility). A full_only edition with no entry is UNRESOLVED: it is never cleared silently, it asks.
import type { MovementKey } from "./profile.ts";

export interface OwnerReq {
  key: MovementKey;
  material: boolean;
}
const O = (key: MovementKey): OwnerReq => ({ key, material: false });
const M = (key: MovementKey): OwnerReq => ({ key, material: true });

/** value null = unresolved (full_only, the text gives no walking extent): asks the owner. */
export const OWNER_MOVEMENT: Readonly<Record<string, OwnerReq[] | null>> = {
  // full_only: resolved by text
  "lib-a-field-of-our-own-V-bookable-field": [O("standing"), O("brief_walking")], // walk the fence line, wander
  "lib-dog-friendly-event-V-quiet-community-event": [O("standing"), O("brief_walking")], // perimeter walk, browse at the edge
  "lib-dog-friendly-event-V-small-dog-oriented-event": [O("standing"), O("brief_walking")],
  "lib-real-treasure-hunt-V-local-park": [O("standing"), O("brief_walking")], // walk to the cache, stops for the dog
  "lib-scenic-drive-V-quiet-countryside": [O("brief_walking")], // a short stretch of path from the car
  "lib-sniffari-V-nature-setting": [O("standing"), O("brief_walking")], // stand still, dog-led sniffing in an open area
  "lib-tourists-in-our-own-town-V-walkable-no-car": [M("sustained_walking")], // stops about a 20-minute walk apart
  "lib-our-first-trail-V-short-flat": [M("sustained_walking")], // a trail walk at the dog's pace, out and back
  "lib-our-first-trail-V-shaded-route": [M("sustained_walking")],
  "lib-our-first-trail-V-longer-experienced-adult": [M("sustained_walking")],
  // full_only, UNRESOLVED (multi-stop day, or a neighbourhood walk whose extent the text does not state)
  "lib-little-day-trip-V-free-nature": null,
  "lib-little-day-trip-V-small-town": null,
  "lib-sniffari-V-quiet-neighborhood": null,
  // any / limited_ok editions whose text requires floor-level sitting with no seat alternative
  "lib-dinner-and-a-movie-V-quiet": [O("floor")],
  "lib-firsts-jar-V-established-adult": [O("floor")],
  "lib-game-night-in-V-small-space": [O("floor")],
  "lib-helpful-sidekick-V-bring": [O("floor")],
  "lib-name-game-V-one-toy": [O("floor")],
  "lib-sitters-favorite-V-play": [O("floor")],
  "lib-sitters-favorite-V-scent-target": [O("floor")],
  "lib-teach-me-something-new-V-puppy": [O("floor")],
  "lib-seven-minutes-together-V-toy": [O("floor")],
  "lib-little-problem-solver-V-open-target": [O("floor")],
};
/** Evidence cues (generic phrases) the local verification test looks for in the resolved text of each entry. */
export const OWNER_MOVEMENT_CUES: Readonly<Record<string, RegExp>> = {
  "lib-a-field-of-our-own-V-bookable-field": /fence line|wander/i,
  "lib-dog-friendly-event-V-quiet-community-event": /perimeter/i,
  "lib-dog-friendly-event-V-small-dog-oriented-event": /perimeter|browse|edge/i,
  "lib-real-treasure-hunt-V-local-park": /walk to the cache/i,
  "lib-scenic-drive-V-quiet-countryside": /short stretch/i,
  "lib-sniffari-V-nature-setting": /stand still/i,
  "lib-tourists-in-our-own-town-V-walkable-no-car": /20-minute walk/i,
  "lib-our-first-trail-V-short-flat": /stop whenever/i,
  "lib-our-first-trail-V-shaded-route": /trail|route|walk/i,
  "lib-our-first-trail-V-longer-experienced-adult": /trail|route|walk/i,
  "lib-dinner-and-a-movie-V-quiet": /sit on the floor/i,
  "lib-firsts-jar-V-established-adult": /sit on the floor/i,
  "lib-game-night-in-V-small-space": /sit on the floor/i,
  "lib-helpful-sidekick-V-bring": /sit on the floor/i,
  "lib-name-game-V-one-toy": /sit on the floor/i,
  "lib-sitters-favorite-V-play": /crouch on the floor/i,
  "lib-sitters-favorite-V-scent-target": /sit on the floor/i,
  "lib-teach-me-something-new-V-puppy": /sit on the floor/i,
  "lib-seven-minutes-together-V-toy": /sit on the floor or crouch/i,
  "lib-little-problem-solver-V-open-target": /sit or kneel on a non-slip floor/i,
};

/** Resolved requirements for an edition: a list (possibly empty) or null when unresolved. */
export function ownerRequirements(editionId: string, tier: string): OwnerReq[] | null {
  if (editionId in OWNER_MOVEMENT) return OWNER_MOVEMENT[editionId] ?? null;
  return tier === "full_only" ? null : [];
}

/** Editions listing every life stage whose resolved text carries an age-dependent condition (a puppy or older-dog adjustment,
 *  vet guidance that depends on age). The "all stages" label alone never clears an unknown life stage for these. */
export const AGE_DEPENDENT: Readonly<Record<string, string>> = {
  "lib-adventure-comes-to-you-V-bedside":
    "puppy activity is decided by individual veterinary guidance",
  "lib-living-room-campout-V-short-gentle": "enrichment item differs for puppies and older dogs",
  "lib-name-game-V-one-toy": "session length differs for puppies",
};
