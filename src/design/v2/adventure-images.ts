// Image for an adventure, from the content pipeline's image map (src/passport/library/image-map.json: existing assets only, no
// new sourcing) plus the accurate local fallbacks W5a recorded for the gap activities (docs/PHASE6-UI.md section 3).
// null means "no accurate picture": the screens then draw a neutral collection tile (never claimed art, never "Illustration to come").
import cozyImg from "@/assets/concept/cozy.jpg";
import dateImg from "@/assets/concept/date.jpg";
import trailImg from "@/assets/concept/trail.jpg";
import type { AdventureImage } from "@/components/ui/v2/adventure-projection";

const ILLUSTRATIVE = "Illustrative image";
const IMAGES: Readonly<Record<string, AdventureImage>> = {
  // mapped in image-map.json (accurate subject)
  "lib-coffee-for-two": {
    src: dateImg as string,
    alt: "Illustrative image: a couple and their dog at a cafe table",
    label: ILLUSTRATIVE,
  },
  "lib-little-day-trip": {
    src: trailImg as string,
    alt: "Illustrative image: a person and their dog on an outdoor trail",
    label: ILLUSTRATIVE,
  },
  "lib-adventure-comes-to-you": {
    src: cozyImg as string,
    alt: "Illustrative image: a dog settled on a blanket at home",
    label: ILLUSTRATIVE,
  },
  // accurate local fallbacks for image-map gaps (W5a, listed in docs/PHASE6-UI.md)
  "lib-park-play-day": {
    src: "/examples/detective-photo.webp",
    alt: "Illustrative image: a dog resting in grass outdoors",
    label: ILLUSTRATIVE,
  },
  "lib-living-room-campout": {
    src: cozyImg as string,
    alt: "Illustrative image: a dog settled on a blanket at home",
    label: ILLUSTRATIVE,
  },
};

/** The nine activities the image map still lists as gaps. Eight show a neutral collection tile; they are reported, not disguised. */
export const IMAGE_GAPS_WITHOUT_FALLBACK = [
  "lib-nosework-night",
  "lib-play-style-menu",
  "lib-indoor-activity-arcade",
  "lib-firsts-jar",
  "lib-mystery-afternoon",
  "lib-teach-me-something-new",
  "lib-seven-minutes-together",
] as const;

export const adventureImage = (coreId: string): AdventureImage | null => IMAGES[coreId] ?? null;
