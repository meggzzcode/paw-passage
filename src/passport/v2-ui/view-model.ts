// Builds what a screen draws from the PUBLIC card, the resolved version facts and the dog's name. No instructions here.
import type { PublicCard } from "@/passport/library/types";
import type { AdventureImage } from "@/components/ui/v2/adventure-projection";
import { adventureImage } from "@/design/v2/adventure-images";
import { COLLECTIONS } from "@/components/site/v2/home-content";
import type { MatchVersion, CatalogueItem } from "./api";
import { costLabel, minutesLabel, prepLabel, settingLabel, withDogName } from "./wording";

export const collectionTitle = (slug: string): string =>
  COLLECTIONS.find((c) => c.slug === slug)?.title ?? "";

export type PracticalRow = {
  duration: string;
  setting: string;
  cost: string;
  preparation?: string;
};

/** Practical details from the ONE resolved version (same edition everywhere), with the core's preparation text. */
export function practicalFromVersion(v: MatchVersion, card: PublicCard): PracticalRow {
  const prep = card.preparation?.trim();
  return {
    duration: minutesLabel(v.durationMin),
    setting: settingLabel(v.setting),
    cost: costLabel(v.costUsd),
    ...(prep ? { preparation: prep } : {}),
  };
}

export type CardView = {
  id: string;
  title: string;
  hook: string;
  collection: string;
  collectionTitle: string;
  practical: PracticalRow;
  image: AdventureImage | null;
};

/** A browse card from the public catalogue list (public fields only). */
export function cardFromItem(item: CatalogueItem, dogName?: string): CardView {
  return {
    id: item.id,
    title: item.title,
    hook: withDogName(item.hook, dogName),
    collection: item.collection,
    collectionTitle: collectionTitle(item.collection),
    practical: { duration: item.duration, setting: item.setting, cost: item.cost },
    image: adventureImage(item.id),
  };
}

export function prepText(min: number): string {
  return prepLabel(min);
}

/** 25-40 words: true when a synopsis meets the preview's accuracy-of-length target. Used by tests as a warning, never to truncate. */
export const SYNOPSIS_MIN_WORDS = 25;
export const SYNOPSIS_MAX_WORDS = 40;

/**
 * The preview shows about 25-40 words. Longer library synopses are cut at a SENTENCE boundary (never mid-sentence, never reworded),
 * keeping whole sentences while they stay within 40 words; if the first sentence alone is longer, it is kept whole.
 */
export function previewSynopsis(text: string): string {
  const t = text.trim();
  const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
  if (words(t) <= SYNOPSIS_MAX_WORDS) return t;
  const sentences = t.match(/[^.!?]+[.!?]+(\s+|$)/g) ?? [t];
  let out = "";
  for (const s of sentences) {
    if (out && words(out + s) > SYNOPSIS_MAX_WORDS) break;
    out += s;
  }
  return out.trim() || t;
}
