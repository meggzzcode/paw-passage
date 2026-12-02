// Customer-facing wording for the approved screens (Prompt 09 sections 28 and 29). Pure. Internal terms never reach a customer:
// "core", "authored edition", "conditional eligibility", "reinforcement opportunity". `INTERNAL_TERMS` is what the tests scan for.
export const NO_EXTRA_COST = "No extra cost";
export const INTERNAL_TERMS = [
  /\bcore\b/i,
  /authored edition/i,
  /conditional eligibility/i,
  /reinforcement opportunit/i,
] as const;

export function minutesLabel(range: readonly [number, number]): string {
  const [a, b] = range;
  return a === b ? `${a} min` : `${a}-${b} min`;
}

/** Zero additional activity spending is "No extra cost"; anything else states the extra amount. */
export function costLabel(costUsd: readonly [number, number]): string {
  const [lo, hi] = costUsd;
  if (hi <= 0) return NO_EXTRA_COST;
  if (lo === hi) return `About $${hi} extra`;
  return `$${lo}-$${hi} extra`;
}

export const SETTING_LABEL: Readonly<Record<string, string>> = {
  indoor: "Indoors",
  outdoor: "Outdoors",
  either: "Indoors or outdoors",
  venue: "At a venue",
};
export const settingLabel = (s: string): string => SETTING_LABEL[s] ?? "Indoors or outdoors";

export function prepLabel(min: number): string {
  return min <= 0 ? "No preparation" : `${min} min prep`;
}

/** Library text may carry the {dog} token; fall back to a natural phrase when no name is known. */
export function withDogName(text: string, name?: string): string {
  const n = name?.trim();
  // library text may offer both forms: `{dog}'s own meal (or "your dog's meal")`. Keep the one that applies.
  const t = n
    ? text.replace(/\s*\(or "[^"]*"\)/g, "")
    : text.replace(/\{dog\}'s[^()]*\(or "([^"]*)"\)/g, "$1");
  return t
    .replace(/\{owner\}/g, "you")
    .replace(/\{dog\}'s/g, n ? `${n}'s` : "your dog's")
    .replace(/\{dog\}/g, n ? n : "your dog");
}

export function wordCount(s: string): number {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

/** The purchase offer wording (binding, section 28); the price comes from the offer constant. */
export const OFFER = {
  cta: (price: string) => `Unlock my Passport · ${price}`,
  once: "One payment. No subscription.",
  support: (claim: string) =>
    `Get this complete adventure and the full collection of ${claim} adventures.`,
} as const;

export const COMFORT_DIM_LABEL: Readonly<Record<string, string>> = {
  familiarIndoor: "Familiar indoor places",
  quietOutdoor: "Quiet outdoor places",
  unfamiliarPeople: "Unfamiliar people",
  unfamiliarDogs: "Unfamiliar dogs at a distance",
  busierPlaces: "Busier places",
};
export const MEMORIES_SYNC_LINE =
  "Written memories sync. Download your photo keepsakes to keep them.";

export const REWARD_LABEL: Readonly<Record<string, string>> = {
  food_usual: "your dog's usual food",
  food_treat: "a familiar treat",
  sniffing: "sniffing",
  companionship: "time together",
  toy: "a favorite toy",
  praise_if_enjoyed: "praise, if they enjoy it",
  exploring: "exploring",
  play: "play",
  familiar_enrichment_item: "a familiar enrichment item",
};
export const rewardLabel = (r: string): string => REWARD_LABEL[r] ?? r.replace(/_/g, " ");
