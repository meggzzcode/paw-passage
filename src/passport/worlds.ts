// Six "worlds" that group the curated collections for browsing. Presentation only: no new data, no counts of their own.
// Every collection slug appears in exactly one world (a test checks this against content/collections.yml). A collection
// that is not listed here (a future addition) still shows up, under "More collections", so nothing is ever hidden.
import type { CtxKey } from "./journal-context";
import cozyImg from "@/assets/concept/cozy.jpg";
import dateImg from "@/assets/concept/date.jpg";
import trailImg from "@/assets/concept/trail.jpg";
import picnicImg from "@/assets/concept/picnic.jpg";
import puppyImg from "@/assets/concept/puppy.jpg";
import carImg from "@/assets/guide-two-large-dogs-car-card.jpg";

export type WorldId = "cozy" | "dates" | "outdoors" | "play" | "chapters" | "getaway";

export type World = {
  id: WorldId;
  /** Used in the address: /collections?world=<slug> */
  slug: string;
  title: string;
  /** One line for the directory. */
  blurb: string;
  /** A longer editorial intro for the world page. */
  intro: string;
  /** Existing site photo (resolved URL), shown decoratively (the title carries the meaning). */
  image: string;
  /** What the photo shows, for reference. The image itself stays decorative (alt=""). */
  imageDescription: string;
  /** CSS object-position that keeps the dog's face in frame when the tile is cropped. */
  imagePosition: string;
  /** Existing accent token name (see collections.yml `accent`). */
  accent: "ink" | "poppy" | "ochre" | "sage" | "sky" | "plum";
  /** The free intro quiz starting point that fits this world best. */
  ctx: CtxKey;
  slugs: readonly string[];
};

export const WORLDS: readonly World[] = [
  {
    id: "cozy",
    slug: "cozy-days-in",
    title: "Cozy days in",
    blurb: "Rainy afternoons, small spaces and slow evenings at home.",
    intro:
      "Nothing to book and nowhere to be. These collections turn a living room, a hallway or a wet Sunday into something you will both remember.",
    image: cozyImg,
    imageDescription:
      "A dog curled up on a knitted blanket beside someone in warm socks holding a cup of coffee.",
    imagePosition: "75% 50%",
    accent: "sky",
    ctx: "rainy-day",
    slugs: [
      "rainy-day-club",
      "home-sweet-home",
      "apartment-adventures",
      "after-hours",
      "creative-companions",
      "adventures-without-spending",
    ],
  },
  {
    id: "dates",
    slug: "little-doggy-dates",
    title: "Doggy dates",
    blurb: "An unhurried outing for two, with a theme and a treat.",
    intro:
      "A blanket, a morning and a theme. Dates for you and your dog, from a snack-led stroll to a small splurge worth saving up for.",
    image: dateImg,
    imageDescription:
      "A couple smiling at a cafe table while their French bulldog licks a small cup of whipped cream.",
    imagePosition: "65% 56%",
    accent: "ochre",
    ctx: "doggy-date",
    slugs: ["doggy-date-club", "taste-and-treat", "little-splurges"],
  },
  {
    id: "outdoors",
    slug: "the-great-outdoors",
    title: "The great outdoors",
    blurb: "Fresh air, familiar streets and every season.",
    intro:
      "Trails, city blocks and the park you pass every day, seen again through your dog's nose. Let curiosity set the pace.",
    image: trailImg,
    imageDescription:
      "A family crouching on an autumn woodland path to greet their older chocolate Labrador.",
    imagePosition: "35% 66%",
    accent: "sage",
    ctx: "weekend",
    slugs: ["the-great-outdoors", "city-explorers", "the-curious-explorer", "seasons-together"],
  },
  {
    id: "play",
    slug: "lets-play",
    title: "Let's play",
    blurb: "Games, energy and short bursts of fun.",
    intro: "Quick games and happy chaos for the dog who always wants one more round.",
    image: picnicImg,
    imageDescription:
      "A woman laughing beside her happy golden retriever on a picnic blanket in a sunny park.",
    imagePosition: "70% 42%",
    accent: "poppy",
    ctx: "high-energy",
    slugs: ["the-playful-pup", "five-minute-wonders"],
  },
  {
    id: "chapters",
    slug: "every-chapter",
    title: "Every chapter",
    blurb: "Puppyhood, the golden years, birthdays and the days in between.",
    intro:
      "Adventures shaped around where your dog is in life, plus birthdays and other days worth marking, and a place to keep your story.",
    image: puppyImg,
    imageDescription: "A corgi puppy in a yellow raincoat splashing along a wet city pavement.",
    imagePosition: "55% 28%",
    accent: "plum",
    ctx: "puppy",
    slugs: [
      "puppys-first-chapter",
      "the-golden-years",
      "rescue-and-new-beginnings",
      "the-gentle-soul",
      "birthday-and-gotcha-day",
      "holidays-and-celebrations",
      "our-story",
    ],
  },
  {
    id: "getaway",
    slug: "a-little-getaway",
    title: "Getaways",
    blurb: "Road trips, campsites and days by the water.",
    intro: "Small escapes that travel well: a car, a cooler and a dog who is ready to go.",
    image: carImg,
    imageDescription:
      "Two fluffy collies sitting in the open boot of a car, ready for a road trip.",
    imagePosition: "50% 35%",
    accent: "ink",
    ctx: "weekend",
    slugs: ["road-trip-adventures", "camping-companions", "beach-days-and-waterside"],
  },
];

export const worldBySlug = (slug: string | undefined): World | undefined =>
  WORLDS.find((w) => w.slug === slug);

export const worldOf = (collectionSlug: string): World | undefined =>
  WORLDS.find((w) => w.slugs.includes(collectionSlug));

/** The longest adventure in the Quick Wonders collection (verified: 20 adventures, longest 40 min). The "Quick Adventures" list and the "Up to 30 minutes" filter are separate 30-minute filters; each surface states its own minutes. */
export const QUICK_MINUTES = 40;

/** Practical shortcuts: each one is an existing collection, so nothing here is a new filter or a new count. */
export const SHORTCUT_COLLECTIONS: readonly { slug: string; label: string }[] = [
  { slug: "adventures-without-spending", label: "No spending" },
  { slug: "rainy-day-club", label: "Rainy days" },
  { slug: "five-minute-wonders", label: `Quick adventures, up to ${QUICK_MINUTES} minutes` },
  { slug: "home-sweet-home", label: "At home" },
];

/** A seasonal or occasion pick from existing collections, by calendar month (0 = January). */
export function seasonalPick(month: number): { slug: string; lead: string } {
  if (month === 10 || month === 11)
    return { slug: "holidays-and-celebrations", lead: "For the holidays" };
  if (month >= 5 && month <= 7) return { slug: "beach-days-and-waterside", lead: "For summer" };
  if (month >= 2 && month <= 4) return { slug: "the-great-outdoors", lead: "For spring" };
  if (month === 8 || month === 9) return { slug: "seasons-together", lead: "For autumn" };
  return { slug: "rainy-day-club", lead: "For a cold, wet day" };
}

/** The collection to feature at the top of the directory. */
export const FEATURED_SLUG = "home-sweet-home";

/** The one featured collection: this season's pick when the calendar has one, otherwise the evergreen starting point. */
export function featuredPick(month: number): { slug: string; lead: string } {
  if (month === 0 || month === 1) return { slug: FEATURED_SLUG, lead: "Start here" };
  return seasonalPick(month);
}
