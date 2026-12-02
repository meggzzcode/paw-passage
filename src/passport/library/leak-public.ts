// (Edition labels and core titles are customer-facing too: the preview response names the matched version.)
// Text the PUBLIC projection already carries (card excerpt, equipment list, preparation line, suitability line) is allowed to be
// public by design, and some of it also appears in the premium text (for example the "Required materials" line repeats the public
// equipment list). A leak gate must not call that a leak, so premium fragments that are fully contained in the public projection
// are removed from the fragment set. Everything premium-ONLY (instructions, steps, twists, clarifications) stays strictly checked.
import { fragmentsFrom, premiumStrings, type LibraryFragments } from "./leak-fragments.ts";
import { normFragment, words } from "./text.ts";

export function withoutPublicText(
  frags: LibraryFragments,
  publicDoc: unknown,
): { frags: LibraryFragments; excluded: number } {
  const pub = premiumStrings(publicDoc).map((s) => normFragment(s));
  const blob = ` ${pub.join(" | ")} `;
  const pubWords = ` ${premiumStrings(publicDoc)
    .map((s) => words(s).join(" "))
    .join(" | ")} `;
  const exact = frags.exact.filter((x) => !blob.includes(x));
  const runs = new Set(
    [...frags.runs].filter((r) => !pubWords.includes(` ${r} `) && !pubWords.includes(r)),
  );
  return {
    frags: { exact, runs },
    excluded: frags.exact.length - exact.length + (frags.runs.size - runs.size),
  };
}
export { fragmentsFrom };
