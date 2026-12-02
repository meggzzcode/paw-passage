import { Link } from "@tanstack/react-router";
import { site } from "@/config/site";
import { hasApprovedAffiliates } from "@/lib/launch";
import { AnalyticsChoicesButton } from "../site/ConsentNotice";
import { AppLink } from "./AppLink";
import { LogoMark } from "./Logo";
import { unlockCta, restoreLink, type NavItem } from "./nav-items";
import { linkProps, useNavMode } from "./useNavMode";
import { uiV2 } from "@/design/ui-flag";
import { SiteFooterV2 } from "@/components/site/v2/SiteFooterV2";

type Group = { heading: string; links: readonly NavItem[] };

const help: Group = {
  heading: "Help",
  links: [
    { to: "/faq", label: "FAQ" },
    { to: "/contact", label: "Contact" },
    { to: "/how-we-write-adventures", label: "How we write" },
  ],
};

const legal: Group = {
  heading: "Legal",
  links: [
    { to: "/privacy", label: "Privacy" },
    { to: "/terms", label: "Terms" },
    { to: "/refund-policy", label: "Refund policy" },
    { to: "/disclaimer", label: "Disclaimer" },
    { to: "/affiliate-disclosure", label: "Affiliate disclosure" },
  ],
};

/** Four short link groups, the same for everyone except the first two, which follow the access state. */
function groups(mode: string): Group[] {
  const paid = mode === "paid";
  return [
    {
      heading: "Explore",
      links: [
        paid
          ? { to: "/discover", label: "Discover" }
          : { to: "/previews", label: "Explore adventures" },
        { to: "/collections", label: "Collections" },
        { to: "/journal", label: "Journal" },
        { to: "/guides", label: "Guides" },
        { to: "/gear", label: "Gear" },
        { to: "/printables", label: "Printables" },
        { to: "/our-story", label: "Our Story" },
      ],
    },
    {
      heading: "Your Passport",
      links: paid
        ? [
            { to: "/passport", label: "My Passport" },
            { to: restoreLink.to, label: "Sign in on another device" },
          ]
        : [
            { to: unlockCta.to, label: unlockCta.label },
            { to: restoreLink.to, label: restoreLink.label },
          ],
    },
    help,
    legal,
  ];
}

/** Cutover guard (docs/PHASE6-UI.md). */
export function SiteFooter() {
  return uiV2("shell") ? <SiteFooterV2 /> : <LegacySiteFooter />;
}

function LegacySiteFooter() {
  const { mode } = useNavMode();
  return (
    <footer className="pp-footer no-print">
      <div className="pp-container sf-grid">
        <div className="sf-brand-cell">
          <p className="sf-brand">
            <LogoMark size={30} /> {site.name}
          </p>
        </div>
        {groups(mode).map((g) => (
          <nav key={g.heading} aria-label={g.heading}>
            <p className="sf-h">{g.heading}</p>
            <ul>
              {g.links.map((n) => (
                <li key={n.label}>
                  <AppLink {...linkProps(n)}>{n.label}</AppLink>
                </li>
              ))}
              {g.heading === "Legal" && (
                <li>
                  <AnalyticsChoicesButton />
                </li>
              )}
            </ul>
          </nav>
        ))}
      </div>
      <div className="pp-footer-fine">
        <div className="pp-container sf-fine">
          <p>
            © {new Date().getFullYear()} {site.name}.
            {hasApprovedAffiliates() && (
              <>
                {" "}
                Some links on this site are affiliate links, and we may earn a commission.{" "}
                <Link to="/affiliate-disclosure" className="underline">
                  How we earn money
                </Link>
                .
              </>
            )}{" "}
            <Link to="/editorial-standards" hash="photo-credits" className="underline">
              Photo credits
            </Link>
            .
          </p>
        </div>
      </div>
    </footer>
  );
}
