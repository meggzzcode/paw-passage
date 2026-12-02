// Thin, named actions the screens call on the local Save (src/passport/local-store.ts). Library ids (`lib-...`) are legal wherever an
// adventure id is (docs/PHASE6-SAVE.md). Repeats: `repeatAdventure` still validates the legacy id shape in progress.ts, so a repeat of a
// `lib-` id records nothing until W6's journal plumbing lands; the completion screen never claims credit either way.
import {
  completeAdventure,
  favorite,
  getSave,
  repeatAdventure,
  saveForLater,
  setFeedback,
  setMemory,
  unfavorite,
  unsaveForLater,
} from "@/passport/local-store";
import { has } from "@/passport/progress";

export type CompletionKind = "first" | "repeat";

/** Marks complete. A second completion of the same adventure is a repeat: it adds no unique credit. */
export function markComplete(id: string, now: number = Date.now()): CompletionKind {
  const already = has(getSave().done, id);
  if (already) {
    repeatAdventure(id);
    return "repeat";
  }
  completeAdventure(id, now);
  return "first";
}
export function toggleSaved(id: string): boolean {
  const s = getSave();
  const on = has(s.saved, id) || has(s.favorites, id);
  if (on) {
    unsaveForLater(id);
    unfavorite(id);
    return false;
  }
  saveForLater(id);
  return true;
}
export const isSaved = (id: string): boolean =>
  has(getSave().saved, id) || has(getSave().favorites, id);
export { setFeedback, setMemory };
