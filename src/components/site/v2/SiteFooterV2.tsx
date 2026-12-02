import { Link } from "@tanstack/react-router";
import { site } from "@/config/site";
import { hasApprovedAffiliates } from "@/lib/launch";
import { AppLink } from "@/components/shell/AppLink";
import { LogoMark } from "@/components/shell/Logo";
import { AnalyticsChoicesButton } from "@/components/site/ConsentNotice";
import "@/design/v2/tokens.css";
import "@/design/v2/components.css";
import "@/design/v2/site.css";
import { FOOTER_GROUPS } from "./nav-v2";

/** Approved footer (spec section 13): existing items only; the affiliate disclosure and the analytics choice stay. */
export function SiteFooterV2() {
  return (
    <footer className="pp2 pp2-shell p2-footer no-print">
      <div className="p2-wrap">
        <div className="p2-footer-grid">
          <div>
            <Link to="/" className="p2-brand" aria-label={`${site.name}, home`}>
              <LogoMark size={30} />
              {site.name}
            </Link>
            <p className="p2-disc" style={{ marginTop: "0.625rem" }}>
              Helping dog owners make ordinary days more meaningful through shared adventures.
            </p>
            <p
              className="p2-disc"
              style={{ marginTop: "0.375rem", fontFamily: "var(--serif)", fontSize: "1rem" }}
            >
              A lifetime of little adventures.
            </p>
          </div>
          {FOOTER_GROUPS.map((g) => (
            <nav key={g.heading} aria-label={g.heading}>
              <h2>{g.heading}</h2>
              <ul>
                {g.links.map((n) => (
                  <li key={n.label}>
                    <AppLink to={n.to}>{n.label}</AppLink>
                  </li>
                ))}
                {g.heading === "Legal" && (
                  <li>
                    <AnalyticsChoicesButton className="p2-footer-link-btn" />
                  </li>
                )}
              </ul>
            </nav>
          ))}
        </div>
        <p className="p2-footer-small">
          © {new Date().getFullYear()} {site.name}.
          {hasApprovedAffiliates() && (
            <>
              {" "}
              Some links on this site are affiliate links, and we may earn a commission.{" "}
              <Link to="/affiliate-disclosure" style={{ textDecoration: "underline" }}>
                How we earn money
              </Link>
              .
            </>
          )}{" "}
          <Link
            to="/editorial-standards"
            hash="photo-credits"
            style={{ textDecoration: "underline" }}
          >
            Photo credits
          </Link>
          .
        </p>
      </div>
    </footer>
  );
}
