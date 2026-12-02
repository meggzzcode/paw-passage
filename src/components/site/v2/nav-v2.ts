// Approved navigation (design specification sections 6 and 13). One file, so retargeting a destination is one edit.
// Public: Adventures, How it works, Journal, Our story, Sign in, and the emphasised Get the Passport button.
// Paid: Explore, My Passport, Memories (desktop header and mobile bottom nav) plus a "More" menu; no purchase action.
export type V2NavItem = { to: string; label: string; hash?: string };

export const PUBLIC_NAV: readonly V2NavItem[] = [
  { to: "/previews", label: "Adventures" },
  { to: "/", hash: "how", label: "How it works" },
  { to: "/journal", label: "Journal" },
  { to: "/our-story", label: "Our story" },
];
export const SIGN_IN: V2NavItem = { to: "/welcome", label: "Sign in" };
export const GET_PASSPORT: V2NavItem = { to: "/unlock", label: "Get the Passport" };

export type PaidKey = "explore" | "passport" | "memories";
export const PAID_NAV: readonly (V2NavItem & {
  key: PaidKey;
  icon: "compass" | "book" | "heart";
})[] = [
  { key: "explore", to: "/discover", label: "Explore", icon: "compass" },
  { key: "passport", to: "/passport", label: "My Passport", icon: "book" },
  { key: "memories", to: "/memories", label: "Memories", icon: "heart" },
];
export const PAID_MORE: readonly V2NavItem[] = [
  { to: "/journal", label: "Journal" },
  { to: "/our-story", label: "Our story" },
  { to: "/disclaimer", label: "Safety guidance" },
  { to: "/passport", hash: "acct-h", label: "Account and data" },
  { to: "/contact", label: "Support" },
];

/** Which paid destination a path belongs to, for aria-current. */
export function paidKeyFor(pathname: string): PaidKey | null {
  if (pathname.startsWith("/passport")) return "passport";
  if (pathname.startsWith("/memories")) return "memories";
  if (
    pathname.startsWith("/discover") ||
    pathname.startsWith("/collections") ||
    pathname.startsWith("/adventures")
  )
    return "explore";
  return null;
}

export const FOOTER_GROUPS: readonly { heading: string; links: readonly V2NavItem[] }[] = [
  {
    heading: "Explore",
    links: [
      { to: "/previews", label: "Adventures" },
      { to: "/journal", label: "Journal" },
      { to: "/our-story", label: "Our story" },
    ],
  },
  {
    heading: "Help",
    links: [
      { to: "/faq", label: "FAQ" },
      { to: "/contact", label: "Contact" },
      { to: "/disclaimer", label: "Safety guidance" },
    ],
  },
  {
    heading: "Legal",
    links: [
      { to: "/privacy", label: "Privacy policy" },
      { to: "/terms", label: "Terms" },
      { to: "/refund-policy", label: "Refund policy" },
    ],
  },
];
