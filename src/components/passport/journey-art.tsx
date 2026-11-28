// Small decorative pieces for the free journey (quiz, mystery gift, adventure header). They reuse the photography already in
// the repo (src/assets/concept) and draw a few tiny vectors. Everything here is aria-hidden decoration: no text, no data.
import { Gift } from "lucide-react";
import cozy from "@/assets/concept/cozy.jpg";
import picnic from "@/assets/concept/picnic.jpg";
import puppy from "@/assets/concept/puppy.jpg";
import trail from "@/assets/concept/trail.jpg";
import date from "@/assets/concept/date.jpg";
import type { Adventure } from "@/passport/schema";

/** One existing photo that suits where the adventure happens. Setting only: it never hints at the title or steps. */
export function journeyPhoto(a: Pick<Adventure, "setting" | "lifeStages">): string {
  return JOURNEY_PHOTOS[journeyPhotoKey(a)];
}

export type JourneyPhotoKey = "cozy" | "trail" | "puppy" | "picnic";
const JOURNEY_PHOTOS: Record<JourneyPhotoKey, string> = { cozy, trail, puppy, picnic };

/** Which photo, by name, so the header can crop each one around the faces (qr-journey.css `data-photo`). */
export function journeyPhotoKey(a: Pick<Adventure, "setting" | "lifeStages">): JourneyPhotoKey {
  if (a.setting === "indoor") return "cozy";
  if (a.setting === "outdoor") return "trail";
  return a.lifeStages.length === 1 && a.lifeStages[0] === "puppy" ? "puppy" : "picnic";
}

/** A different existing photo for each quiz question, as a small "polaroid" in the corner of the panel. */
export const QUIZ_PHOTOS = [puppy, trail, cozy, date];

export function Polaroid({ src, className = "" }: { src: string; className?: string }) {
  return (
    <span className={`qr-polaroid ${className}`} aria-hidden="true">
      <img src={src} alt="" width={96} height={96} loading="eager" decoding="async" />
    </span>
  );
}

/** A restrained "little gift" cue for the mystery card: a line icon in a round badge over the photo. */
export function GiftBadge() {
  return (
    <span className="qr-gift-badge" aria-hidden="true">
      <Gift size={22} strokeWidth={1.75} />
    </span>
  );
}
