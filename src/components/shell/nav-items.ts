// Navigation for each access state. A visitor sees only what applies to them: free visitors are offered the Passport,
// paying customers are never shown a purchase action.
export type NavItem = { to: string; label: string; hash?: string; search?: Record<string, string> };

/** Free visitors (no purchase): browse, read, and take the first adventure. */
export const freeNav: readonly NavItem[] = [
  { to: "/", label: "Home" },
  { to: "/previews", label: "Explore Adventures" },
  { to: "/journal", label: "Journal" },
  { to: "/our-story", label: "Our Story" },
];

/** Shown in the free nav once an intro adventure has been recommended or revealed: a way back to it. */
export const firstAdventureLink: NavItem = { to: "/discover", label: "My first adventure" };

/**
 * Paying customers: three principal destinations. Saved is not a fourth tab: it lives in My Passport (our bucket list),
 * behind the Saved shortcut on Discover and as a tab inside Collections; /collections?tab=favorites keeps working.
 */
export const paidNav: readonly NavItem[] = [
  { to: "/discover", label: "Discover" },
  { to: "/collections", label: "Collections" },
  { to: "/passport", label: "My Passport" },
];

/** Paying customers, secondary (the "More" menu on wide screens, below the main links in the phone menu). */
export const paidMore: readonly NavItem[] = [
  { to: "/journal", label: "Journal" },
  { to: "/our-story", label: "Our Story" },
  { to: "/passport", label: "Settings and account", hash: "acct-h" },
  { to: "/contact", label: "Support" },
];

/** Could not confirm access (offline): local progress still works, and nothing asks the customer to buy. */
export const limitedNav: readonly NavItem[] = [
  { to: "/", label: "Home" },
  { to: "/passport", label: "My Passport" },
  { to: "/journal", label: "Journal" },
];

export const unlockCta = { to: "/unlock", label: "Get the Passport" } as const;
export const restoreLink = { to: "/restore-access", label: "Sign in" } as const;
/** Secondary places for everyone (footer and phone menu): the main nav stays short. */
export const exploreMore: readonly NavItem[] = [
  { to: "/collections", label: "Collections" },
  { to: "/guides", label: "Guides" },
  { to: "/gear", label: "Gear" },
  { to: "/printables", label: "Printables" },
  { to: "/tools/packing-list", label: "Packing list" },
];

/** Guides are not a primary destination: the footer and the home page link to them. */
export const guidesLink = { to: "/guides", label: "Guides" } as const;

/** Free visitors: a quiet entry for someone who already bought (sign in with the purchase code). */
export const signInLink = { to: "/restore-access", label: "Sign in" } as const;

export type AccountItem = {
  to: string;
  hash?: string;
  label: string;
  note: string;
  danger?: boolean;
  /** Which icon the menu row shows (see AccountIcon in SiteHeader). */
  icon: "restore" | "signout" | "clear";
};
/** Paying customers: the account menu. The sign-out actions ask for confirmation on the account panel of My Passport. */
export const accountMenu: readonly AccountItem[] = [
  {
    to: "/restore-access",
    label: "Sign in on another device",
    icon: "restore",
    note: "Use your purchase code on a new phone or computer. This device stays signed in, and your synced progress comes with you.",
  },
  {
    to: "/passport",
    hash: "acct-h",
    label: "Sign out of this device",
    icon: "signout",
    note: "Ends this device's session; other devices you've signed in on stay signed in. Your progress stays. You will be asked to confirm.",
  },
  {
    to: "/passport",
    hash: "acct-h",
    label: "Sign out and clear this device",
    icon: "clear",
    danger: true,
    note: "For shared devices. Also removes your saved progress from this browser. You will be asked to confirm.",
  },
];
