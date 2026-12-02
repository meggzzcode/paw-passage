// The shape the approved interface needs to draw an adventure card. It is a PUBLIC projection: title, hook, synopsis and
// practical information only. It has no field that could hold instructions, so a card cannot leak premium text by design.
// Real data arrives through fromPublicCard (the content pipeline's public card); the homepage examples use labelled fixtures.
import type { PublicCard } from "@/passport/library/types";

export type AdventureImage = {
  src: string;
  alt: string;
  /** Shown as a small caption when the picture is an illustration rather than a photograph ("Illustrative image"). */
  label?: string;
};

export type PublicAdventureView = {
  id: string;
  title: string;
  hook: string;
  /** About 25 to 40 words; used by the featured card on wide screens. */
  synopsis?: string;
  collection?: string;
  practical: { duration: string; setting: string; cost: string; preparation?: string | undefined };
  /** null renders the neutral "Illustration to come" tile (no placeholder art is ever substituted). */
  image: AdventureImage | null;
  requiredEquipment?: string | undefined;
  /** Where the whole card goes. Omit for a card that is not a link. */
  href?: string | undefined;
};

/** Adapter from the pipeline's public card (src/passport/library/types.ts) plus an image chosen by the image map. */
export function fromPublicCard(
  card: PublicCard,
  image: AdventureImage | null,
  href?: string,
): PublicAdventureView {
  return {
    id: card.id,
    title: card.title,
    hook: card.hook,
    synopsis: card.synopsis,
    collection: card.collection,
    practical: {
      duration: card.duration,
      setting: card.setting,
      cost: card.cost,
      preparation: card.preparation || undefined,
    },
    image,
    requiredEquipment: card.requiredEquipment || undefined,
    href,
  };
}
