// One source for the questions buyers ask. Used by /faq (all of them) and /unlock (a summary).
// Rules: say only what the product does today. Nothing here promises a feature that is not built, quotes a number we
// have not verified, or makes a medical or behavior claim. Price comes from the single offer constant.
import {
  flags,
  price,
  pricing,
  GIFT_HELP_URL,
  KEEP_LINE,
  ONE_TIME_LINE,
} from "@/config/commercial";

export type Faq = { id: string; q: string; a: string; group: "buying" | "dogs" | "privacy" };

const BASE_FAQS: readonly Faq[] = [
  {
    id: "what-you-buy",
    group: "buying",
    q: "What exactly do I get when I buy?",
    a: `${price}, paid once, unlocks the full Adventure Passport library: every adventure in every collection, the personalized discovery tools, and personalized keepsakes made from your own photos. The one free introductory adventure and your passport pages stay free either way.`,
  },
  {
    id: "subscription",
    group: "buying",
    q: "Is this a subscription?",
    a: `No. It is a ${pricing}. ${ONE_TIME_LINE} ${KEEP_LINE} There is no trial that turns into a charge and nothing to cancel.`,
  },
  {
    id: "pay-again",
    group: "buying",
    q: "Do I pay again later?",
    a: "No. You pay once and that is the whole price: no renewal and no yearly fee. If we ever publish a new edition as a separate product, we will say so clearly, and your purchase is not affected.",
  },
  {
    id: "keep-access",
    group: "buying",
    q: "How long do I keep access?",
    a: `${ONE_TIME_LINE} ${KEEP_LINE} You can use it on your own devices and restore it with your purchase code. We aim to keep the Passport available and will tell customers well ahead of any significant change, but we cannot promise it will never change, so keep a copy of your purchase email and code, and download a backup of your progress now and then. We may add adventures over time, but we do not promise future additions. If a purchase is refunded or reversed, full access is switched off, as described in our refund policy.`,
  },
  {
    id: "digital-not-book",
    group: "buying",
    q: "Is it a book or something that ships to me?",
    a: "No. It is a digital product that you use on your phone, tablet or computer. Nothing is mailed. If you want something on paper, a keepsake you make with the full Passport can be saved as an image and printed at home or at a print shop.",
  },
  {
    id: "no-app",
    group: "buying",
    q: "Do I have to download an app?",
    a: "No. It works in your web browser. Open the site, and your passport is there.",
  },
  {
    id: "try-first",
    group: "buying",
    q: "Can I try before I buy?",
    a: 'Yes. Answer a few questions about your dog and we pick one complete adventure for them, free, with no account and no card. You can also browse selected previews from the larger collection. The free adventure gives you a stamp and shows the matching keepsake style as an example; making your own personalized keepsake is part of the full Passport. If the first pick is not right, ask for another before you reveal: the first adventure you reveal is your free one. Questions about your dog keep the pick suitable, and an answer you skip or mark "Not sure" is treated cautiously, never as safe. You do not have to finish the free adventure before you buy, and you can buy at any time.',
  },
  {
    id: "puppies",
    group: "dogs",
    q: "Is it suitable for puppies?",
    a: "There is a collection built for a puppy's first chapter, and the picks respect life stage: an adventure that does not suit a puppy is not offered to one. Every adventure is a gentle suggestion, short sessions are fine, and your dog can stop at any time.",
  },
  {
    id: "seniors",
    group: "dogs",
    q: "Is it suitable for senior dogs?",
    a: "Yes. There is a collection for the golden years, and when you tell us your dog is older or slower we only offer adventures that suit that. Many adventures are gentle and low effort. If your dog has a health concern, your vet is the right person to ask what is comfortable.",
  },
  {
    id: "limited-mobility",
    group: "dogs",
    q: "What if my dog or I have limited mobility?",
    a: "Tell us in the short questions. If your dog has limited mobility, or you need step-free or seated options, adventures that need more than that are filtered out before anything is recommended. When we do not know something that matters, we ask instead of guessing.",
  },
  {
    id: "quiet-dogs",
    group: "dogs",
    q: "Is it only for active, outgoing dogs?",
    a: "No. There are calm, quiet adventures for homebodies, shy dogs and dogs who dislike crowds, noise or other dogs. We leave out crowds for dogs who find them hard, and your dog can always opt out.",
  },
  {
    id: "backyard",
    group: "dogs",
    q: "Do I need a backyard?",
    a: "No. Many adventures happen indoors or on a short walk. When an adventure needs a yard, we only suggest it if you have one.",
  },
  {
    id: "car",
    group: "dogs",
    q: "Do I need a car?",
    a: "No. Many adventures need no car, and each one tells you up front if it does. If you do not have a car, or your dog does not ride, those adventures are left out.",
  },
  {
    id: "spending",
    group: "buying",
    q: "Will I have to spend more money on each adventure?",
    a: "Not necessarily. Each adventure shows its cost range before you start, and many cost nothing extra to do. Some use things you already have at home. A few suggest an outing, a treat or a small supply, and those are marked so you can choose.",
  },
  {
    id: "choose-own",
    group: "buying",
    q: "Can I choose my own adventures?",
    a: "Yes. With the full Passport you can browse the whole library with filters, save favorites, and make your own collections. You can also take the personalized picks, or ask for a surprise. Nothing is forced on you.",
  },
  {
    id: "phone-use",
    group: "dogs",
    q: "Will I be on my phone the whole time?",
    a: "No. Read the adventure, put the phone away and go. You only need it again to mark the adventure done, add a short note, or, with the full Passport, make a keepsake afterward.",
  },
  {
    id: "household",
    group: "dogs",
    q: "Can I share it with my household?",
    a: "One purchase covers your household's use on your own devices, so the people you live with can use it too, and you can restore it on your other devices with your purchase code.",
  },
  {
    id: "multi-dog",
    group: "dogs",
    q: "What if I have more than one dog?",
    a: "You keep one shared profile for all your dogs. Type their names together, such as Luna and Milo, and choose activities that suit every dog, because the most careful needs win. There are no separate profiles, no switching and no extra charge. Not every activity suits several dogs: food, toy and group games can bring out guarding, so do those one dog at a time if that is safer.",
  },
  {
    id: "recover",
    group: "buying",
    q: "What if I lose access or switch devices?",
    a: "Your purchase code is the license key from your receipt email, sent by our checkout provider when you paid. On a new device, use Restore access and enter that code. If you cannot find it, search your inbox for that receipt, or use the checkout provider's license key lookup, which finds your key from the email you bought with. Keep the code somewhere safe, and never send it to anyone by email.",
  },
  {
    id: "promo-code",
    group: "buying",
    q: "What is the difference between a promo code and a purchase code?",
    a: "A promo code, if you have one, is a discount: you enter it on the checkout page when you pay. A purchase code is the license key from your receipt, and you enter it on this site to activate the Passport, or to restore it on another device. They are not interchangeable.",
  },
  {
    id: "sync",
    group: "buying",
    q: "Does my progress sync between devices?",
    a: "With the full Passport, your progress can follow you to your other devices once you restore access there. Free progress is stored on your own device, and you can export a backup file any time.",
  },
  {
    id: "keepsake-paid",
    group: "buying",
    q: "Can I make a keepsake for free?",
    a: "Free visitors can see finished examples, and the free adventure shows the matching keepsake style. Making a personalized keepsake from your own photo is part of the full Passport, and it is made on your device.",
  },
  {
    id: "keep-photos",
    group: "privacy",
    q: "Can I keep the photos I create?",
    a: "Yes. In the full Passport, keepsakes are made on your device and saved as images that you own and can print or share if you choose. We do not keep a copy, and nothing is shared unless you share it.",
  },
  {
    id: "photos-not-uploaded",
    group: "privacy",
    q: "Are my photos uploaded anywhere?",
    a: "No. Photos are used only in your browser to draw your keepsake (in the full Passport) and they never leave your device. They are not uploaded, not stored by us and not included in analytics.",
  },
  {
    id: "refund",
    group: "buying",
    q: "What is the refund policy?",
    a: "Our checkout provider's terms govern the transaction and are shown on the checkout page before you pay. Our refund policy page describes our process; if the two differ, the provider's terms for your purchase apply. To ask, contact us with the email you bought with and the date; the refund goes through our checkout provider, to the way you paid. Full access then switches off within about a day, the free Passport stays, and your progress stays yours. If you were charged and cannot unlock, try Restore access first, then contact us. The refund policy page has the details.",
  },
  {
    id: "contact",
    group: "buying",
    q: "How do I reach you?",
    a: "Use the contact page. For a purchase question, tell us the email you bought with, and never include your purchase code.",
  },
];

/** Only when gifting is on (verified): how a gift works. Built conditionally so nothing about gifts is published before then. */
const GIFT_FAQ: Faq = {
  id: "gift",
  group: "buying",
  q: "Can I give the Adventure Passport as a gift?",
  a: `Yes. Choose the gift option at checkout: it is the same Passport at the same ${price}, and the recipient gets their own purchase code and their own passport. Your dog's profile and progress are never copied to them. Details are in the checkout provider's help article (${GIFT_HELP_URL}).`,
};

/** The FAQ list for a given gifting flag. Gift wording exists only when the flag is true. */
export function buildFaqs(gifting: boolean): readonly Faq[] {
  return gifting ? [...BASE_FAQS, GIFT_FAQ] : BASE_FAQS;
}
export const FAQS: readonly Faq[] = buildFaqs(flags.gifting);

/** The questions summarized on /unlock. */
export const UNLOCK_FAQ_IDS = [
  "what-you-buy",
  "subscription",
  "keep-access",
  "try-first",
  "spending",
  "multi-dog",
  "keepsake-paid",
  "recover",
  "promo-code",
  "refund",
] as const;
