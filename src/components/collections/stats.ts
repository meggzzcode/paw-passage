// One source for every collection count. Entitled visitors: counted from the library they can open. Everyone else: the
// free adventures bundled with the site plus the public premium summary (counts only). A number is `null` while unknown,
// and callers print nothing rather than a guess. Worlds have no counts of their own (they only group collections).
import { useMemo } from "react";
import { adventures, collections } from "@/passport/content";
import { usePremiumSummary } from "@/lib/premium-summary";
import { members } from "@/passport/progress";
import { usePassport } from "@/passport/usePassport";
import { useLibrary } from "@/components/passport/collections-shared";
import { hasProfile } from "@/components/passport/ProfileEditor";
import { LIBRARY_CLAIM_MIN } from "@/config/brand";

export const totalCollections = () => collections.length;

/** Adventure counts are only printed for the full library. A preview, trial or partial store would print numbers that
 *  contradict each other and the "over a hundred" claim, so below the claim every adventure count is hidden. */
export const isFullLibrary = (total: number) => total >= LIBRARY_CLAIM_MIN;

/** Distinct adventures across several collections (one in two collections counts once), or null when not trustworthy. */
export function distinctCount(
  all: readonly { collections: readonly string[] }[],
  slugs: readonly string[],
): number | null {
  if (!isFullLibrary(all.length)) return null;
  return all.filter((a) => a.collections.some((s) => slugs.includes(s))).length;
}

export function useCollectionStats() {
  const { save } = usePassport();
  const lib = useLibrary(save);
  const summary = usePremiumSummary();
  const doneIds = useMemo(() => new Set(members(save.done)), [save.done]);
  const countOf = (slug: string): number | null => {
    if (lib.unlocked) return lib.all.filter((a) => a.collections.includes(slug)).length;
    if (!summary) return null;
    const premium = summary.collections.find((c) => c.slug === slug)?.count ?? 0;
    return premium + adventures.filter((a) => a.collections.includes(slug)).length;
  };
  /** True once something is known about the dog. Without it nothing can be judged, so no "suit your dog" count exists. */
  const hasDog = hasProfile(save.profile.data);
  /** Entitled with a dog profile only: how many suit this dog (hard suitability), and how many of those are done.
   *  With no profile every adventure is "still to confirm", which is not the same as "none suit", so it is null. */
  const suitedOf = (slug: string) => {
    if (!lib.unlocked || !hasDog) return null;
    const items = lib.eligible.filter((a) => a.collections.includes(slug));
    return { total: items.length, done: items.filter((a) => doneIds.has(a.id)).length };
  };
  /** Entitled only: distinct adventures across several collections (an adventure in two is counted once). */
  const distinctIn = (slugs: readonly string[]): number | null =>
    lib.unlocked ? distinctCount(lib.all, slugs) : null;
  /** What may be printed: the true count, or null when the loaded library is only a part of the real one. */
  const shownCountOf = (slug: string): number | null => {
    const full = lib.unlocked
      ? isFullLibrary(lib.all.length)
      : !!summary && isFullLibrary(summary.count);
    return full ? countOf(slug) : null;
  };
  const eligibleIdsIn = (slug: string): string[] =>
    lib.eligible.filter((a) => a.collections.includes(slug)).map((a) => a.id);
  return {
    unlocked: lib.unlocked,
    hasDog,
    eligibleIdsIn,
    countOf,
    shownCountOf,
    suitedOf,
    distinctIn,
    save,
  };
}
export type CollectionStats = ReturnType<typeof useCollectionStats>;

export const adventureWord = (n: number) => `${n} ${n === 1 ? "adventure" : "adventures"}`;
