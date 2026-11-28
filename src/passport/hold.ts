// The one-question hold for paid Discover. When the profile does not say how the dog copes with something an adventure
// involves (other dogs, new people, busy places, noise), that adventure is not shown as confirmed suitable: one plain
// question comes first. This reuses the engine's own activityConfirm (the same rule the free starter uses); nothing here
// relaxes eligibility, and an unanswered or "not sure" profile is never treated as safe.
import { activityConfirm, type ActivityConfirm } from "./engine";
import type { Adventure } from "./schema";
import type { DogProfile } from "./profile";

/** The question to ask before this adventure is offered, or null when the profile already answers it. */
export function holdQuestion(a: Adventure, dog: DogProfile): ActivityConfirm | null {
  return activityConfirm(a, dog);
}

/** The profile answer each button saves. "Not sure" saves nothing, so the adventure stays on hold. */
export function holdAnswers(ask: ActivityConfirm): { fine: string; notFine: string } {
  return ask.field === "noiseSensitive"
    ? { fine: "no", notFine: "yes" }
    : { fine: "comfortable", notFine: "nervous" };
}
