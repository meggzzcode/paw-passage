import { Link } from "@tanstack/react-router";
import { BRAND } from "@/config/brand";
import { site } from "@/config/site";
import { hasApprovedAffiliates } from "@/lib/launch";
import { AnalyticsChoicesButton } from "../site/ConsentNotice";
import { AppLink } from "./AppLink";
import { LogoMark } from "./Logo";
import { exploreMore, freeNav, paidNav, restoreLink, unlockCta, type NavItem } from "./nav-items";
import { linkProps, useNavMode } from "./useNavMode";

const about = [
  ["/our-story", "Our Story"],
  ["/how-we-write-adventures", "How we write"],
  ["/contact", "Contact"],
  ["/privacy", "Privacy"],
  ["/terms", "Terms"],
  ["/disclaimer", "Disclaimer"],
  ["/affiliate-disclosure", "Affiliate disclosure"],
] as const;

/** Places to go, in the same order for everyone; the first group follows the access state (Our Story lives under About). */
const more: readonly NavItem[] = [
  exploreMore[0]!,
  { to: "/journal", label: "Journal" },
  ...exploreMore.slice(1),
];

export function SiteFooter() {
  const { mode } = useNavMode();
  const lead = (mode === "paid" ? paidNav : freeNav).filter(
    (n) => n.to !== "/our-story" && !more.some((m) => m.to === n.to),
  );
  return (
    <footer className="pp-footer no-print">
      <div className="pp-container sf-grid">
        <div>
          <p className="sf-brand">
            <LogoMark size={30} /> {site.name}
          </p>
          <p className="sf-tag">{BRAND.lifetime}</p>
        </div>
        <nav aria-label="Explore">
          <p className="sf-h">Explore</p>
          <ul>
            {lead.map((n) => (
              <li key={n.label}>
                <AppLink {...linkProps(n)}>{n.label}</AppLink>
              </li>
            ))}
            {more.map((n) => (
              <li key={n.to}>
                <AppLink to={n.to}>{n.label}</AppLink>
              </li>
            ))}
            {mode === "free" && (
              <>
                <li>
                  <AppLink to={unlockCta.to}>{unlockCta.label}</AppLink>
                </li>
                <li>
                  <AppLink to={restoreLink.to}>{restoreLink.label}</AppLink>
                </li>
              </>
            )}
          </ul>
        </nav>
        <nav aria-label="About and legal">
          <p className="sf-h">About</p>
          <ul>
            {about.map(([to, label]) => (
              <li key={to}>
                <AppLink to={to}>{label}</AppLink>
              </li>
            ))}
            <li>
              <AnalyticsChoicesButton />
            </li>
          </ul>
        </nav>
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
