// Homepage content (Prompt 07 order, design specification 6.1). Example adventures are PUBLIC fields only (title, hook,
// practical information), written as fixtures labelled "Example adventure" on the page; the pipeline's public projection
// replaces them through fromPublicCard without a component change. Library size comes from library-claim.ts, never typed here.
import cozyImg from "@/assets/concept/cozy.jpg";
import dateImg from "@/assets/concept/date.jpg";
import picnicImg from "@/assets/concept/picnic.jpg";
import portraitImg from "@/assets/concept/portrait.jpg";
import puppyImg from "@/assets/concept/puppy.jpg";
import type { PublicAdventureView } from "@/components/ui/v2/adventure-projection";
import { LIBRARY_CLAIM_TEXT } from "@/design/library-claim";
import { price } from "@/config/commercial";

export const HERO_IMAGE = {
  src: picnicImg as string,
  alt: "Illustrative image: a woman laughing with her golden retriever on a picnic blanket in a sunny park",
};
export const HERO_LEAD = `Discover ${LIBRARY_CLAIM_TEXT} fun things to do together, with activities tailored to your dog's interests, abilities and your everyday life.`;

/**
 * Image gaps: the content pipeline's image map marks these activities as gaps (no photograph that shows the exact activity).
 * Until the sourced images arrive each uses an accurate neutral existing picture, or the labelled "Illustration to come" tile.
 * Every use is listed in docs/PHASE6-UI.md.
 */
export const IMAGE_FALLBACKS = {
  "park-play-day": "detective-photo.webp: CC0 dog with a ball outdoors, no owner in frame",
  "nosework-night": "none: neutral tile, no existing picture shows a voluntary search",
  "living-room-campout": "cozy.jpg: illustrative, owner-confirmed, a dog settled at home",
} as const;

export const EXAMPLE_ADVENTURES: readonly PublicAdventureView[] = [
  {
    id: "example-park-play-day",
    title: "Park Play Day",
    collection: "The Curious Explorer",
    hook: "Pack a favorite toy, head to a quiet park and turn your usual outing into a little playdate. Try a game picked for your dog's favorite way to play, enjoy a fun teamwork moment and finish with some well-earned time to relax.",
    practical: {
      duration: "20-45 min",
      setting: "Outdoors",
      cost: "Free",
      preparation: "10 min prep",
    },
    image: {
      src: "/examples/detective-photo.webp",
      alt: "A dog with a ball in tall grass outdoors",
    },
  },
  {
    id: "example-nosework-night",
    title: "Nosework Night",
    collection: "Play, Learn & Bond",
    hook: "Hide one favorite thing, then watch your dog work out where it went.",
    practical: {
      duration: "10-25 min",
      setting: "Indoors",
      cost: "$0-5",
      preparation: "5 min prep",
    },
    image: null,
  },
  {
    id: "example-living-room-campout",
    title: "Living Room Campout",
    collection: "Cozy Days In",
    hook: "A floor-level campsite, a toy hunt before dark, and a long unhurried evening on the rug.",
    practical: {
      duration: "30-90 min",
      setting: "Indoors",
      cost: "$0-10",
      preparation: "10 min prep",
    },
    image: {
      src: cozyImg as string,
      alt: "Illustrative image: a dog settled on a blanket at home",
    },
  },
  {
    id: "example-little-day-trip",
    title: "The Little Day Trip",
    collection: "The Curious Explorer",
    hook: "A half-day away from home built around one real thing your dog gets to do.",
    practical: {
      duration: "2-5 hours",
      setting: "Outdoors, by car",
      cost: "$0-60",
      preparation: "20-30 min prep",
    },
    image: {
      src: "/journal/new-year-dog-adventure-bucket-list.webp",
      alt: "A woman sitting by a quiet road with her dog beside her, mountains in the distance",
    },
  },
];

export const STEPS = [
  {
    h: "Tell us about your dog.",
    p: "Share a little about what they enjoy and what suits your life.",
    src: "/v2/ui/quiz.png",
    alt: "Example screen of the quiz: a question with option tiles",
  },
  {
    h: "Discover your adventure match.",
    p: "Get a personalized recommendation and a sneak peek at the experience.",
    src: "/v2/ui/match.png",
    alt: "Example screen of an adventure match result",
  },
  {
    h: "Unlock your Adventure Passport.",
    p: "Explore the full collection, enjoy adventures together and keep your favorite memories.",
    src: "/v2/ui/explore.png",
    alt: "Example screen of the paid Explore page",
  },
] as const;

export const PERSONALIZATION = [
  {
    tag: "A",
    who: "Illustrative active adult dog",
    likes: "Enjoys toys and outdoor experiences",
    pick: "Park Play Day",
    img: "/examples/detective-photo.webp",
    text: "Your version: toy games picked for a playful dog, plus one easy teamwork moment. Always on leash.",
  },
  {
    tag: "B",
    who: "Illustrative gentle dog",
    likes: "Enjoys familiar spaces and companionship",
    pick: "Adventure Comes to You",
    img: "/journal/winter-activities-for-dogs.webp",
    text: "Your version: a sunlit window, a well-loved object and a dog who gets to choose.",
  },
] as const;

/** Seven collections, a 4 + 3 grid, no counts. One-line descriptions are new copy (design D7) awaiting owner approval. */
export const COLLECTIONS = [
  {
    slug: "little-dates-together",
    title: "Little Dates Together",
    line: "Little dates and outings that genuinely include your dog.",
    img: dateImg as string,
    alt: "Illustrative image: a couple and their dog at a cafe table",
  },
  {
    slug: "the-curious-explorer",
    title: "The Curious Explorer",
    line: "Meaningful exploration and new places to sniff out together.",
    img: "/journal/new-year-dog-adventure-bucket-list.webp",
    alt: "A woman sitting beside her dog on a quiet road with mountains behind",
  },
  {
    slug: "play-learn-bond",
    title: "Play, Learn & Bond",
    line: "Interactive fun and shared learning, from scent games to new tricks.",
    img: "/examples/detective-photo.webp",
    alt: "A dog playing with a ball in tall grass",
  },
  {
    slug: "cozy-days-in",
    title: "Cozy Days In",
    line: "Substantial indoor adventures for any weather or any schedule.",
    img: cozyImg as string,
    alt: "Illustrative image: a dog on a blanket",
  },
  {
    slug: "life-in-the-slow-lane",
    title: "Life in the Slow Lane",
    line: "Gentler experiences where taking it slowly is the whole idea.",
    img: "/journal/winter-activities-for-dogs.webp",
    alt: "A fluffy dog resting on a blanket by a bright window",
  },
  {
    slug: "busy-days-little-breaks",
    title: "Busy Days & Little Breaks",
    line: "Short, rewarding activities that make a break worth taking.",
    img: puppyImg as string,
    alt: "Illustrative image: a corgi in a yellow raincoat splashing in a puddle",
  },
  {
    slug: "days-worth-remembering",
    title: "Days Worth Remembering",
    line: "Firsts, celebrations and traditions worth keeping.",
    img: portraitImg as string,
    alt: "Illustrative image: a smiling dog wearing a flower crown in a wildflower meadow",
  },
] as const;

export const OFFER_FEATURES = [
  `Full available collection of ${LIBRARY_CLAIM_TEXT} adventures`,
  "Personalized activity recommendations",
  "Versions of every adventure for different dogs and lifestyles",
  "Your own digital Adventure Passport",
  "Collectible stamps and progress",
  "Written memories and downloadable photo keepsakes",
] as const;

export const FOUNDER = [
  "I created Paws & Passage because I wanted more things to do with my dog beyond our usual walks and enrichment toys. I wanted activities we could both genuinely enjoy, new experiences to look forward to and little moments that made our everyday routine feel different.",
  "That's what the Adventure Passport is about. Making more of the time we already have together.",
] as const;

/** Approved testimonials shown on the home page (content/testimonials.yml, wording unchanged). */
export const HOME_TESTIMONIAL_IDS = ["t01", "t04", "t06"] as const;

export type FaqMode = "email_first" | "purchase_code_first";
/** Ten FAQs. The two access answers follow the real sign-in capability (GET /api/auth/config), never a promise. */
export function homeFaqs(mode: FaqMode): readonly { q: string; a: string }[] {
  return [
    {
      q: "What exactly am I buying?",
      a: `One payment of ${price} for your Adventure Passport: the full available library of ${LIBRARY_CLAIM_TEXT} adventures, personalized recommendations, versions of each adventure for different dogs and lifestyles, collectible stamps and progress, written memories and downloadable photo keepsakes. Adventures added later are a bonus, not a promise.`,
    },
    { q: "Is this a subscription?", a: "No. It's a one-time purchase with no renewals." },
    {
      q: "Can I use it with a puppy or senior dog?",
      a: "Many adventures include gentler versions for puppies, older dogs and dogs who prefer to take things slowly. Every adventure says who it suits, and some outings are held back for puppies and recently adopted dogs until you've checked with your vet.",
    },
    {
      q: "Do I need to buy extra equipment?",
      a: "Most adventures use things you already own. Each one lists required and optional items, and any extra cost, before you start.",
    },
    {
      q: "Can I choose activities without taking the quiz?",
      a: "Yes. You can browse every adventure preview or buy the Passport directly. The quiz simply helps us suggest a good match.",
    },
    {
      q: "How do I access my Passport after purchasing?",
      a:
        mode === "email_first"
          ? "After purchase, enter the email address you bought with and we'll send a secure sign-in link. If you'd rather, you can use your purchase code instead."
          : "After purchase, Gumroad sends you a purchase code. Enter it once on the welcome page to open your Passport, then set up easy email sign-in for next time.",
    },
    {
      q: "Can I use it on another device?",
      a: "Yes. Sign in on the other device with an email link (or with your purchase code if you haven't set up email sign-in yet). Your written memories, profile, progress and favorites come with you.",
    },
    {
      q: "Are my photos saved online?",
      a: "No. Your written memories sync with your Passport, but photos and keepsake images aren't backed up online. Download the keepsakes you'd like to keep.",
    },
    {
      q: "What if an adventure isn't suitable for my dog?",
      a: "Every adventure lists who it suits and when to pause. Skip it, choose another version, or pick something else. Our adventures aren't a substitute for individualized veterinary or professional behavioral advice.",
    },
    {
      q: "What is the refund policy?",
      a: "Our 14-day money-back guarantee: contact us within 14 days of your purchase for a refund. Once refunded, access to the full Adventure Passport ends. Your statutory consumer rights are not affected.",
    },
  ];
}
