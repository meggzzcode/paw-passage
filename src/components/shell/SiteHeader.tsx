import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Menu, X } from "lucide-react";
import { site } from "@/config/site";
import { AccountIcon } from "./AccountIcon";
import { AppLink } from "./AppLink";
import { Button } from "./Button";
import { LogoMark } from "./Logo";
import { MobileNav } from "./MobileNav";
import {
  accountMenu,
  firstAdventureLink,
  freeNav,
  paidMore,
  signInLink,
  unlockCta,
} from "./nav-items";
import { linkProps, primaryLinks, useNavMode } from "./useNavMode";
import { uiV2 } from "@/design/ui-flag";
import { SiteHeaderV2 } from "@/components/site/v2/SiteHeaderV2";

function MoreMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);
  return (
    <div className="pp-more" ref={ref}>
      <button
        type="button"
        className="pp-navlink"
        aria-expanded={open}
        aria-controls="more-nav"
        onClick={() => setOpen((v) => !v)}
      >
        More
        {open ? (
          <ChevronUp size={16} aria-hidden="true" />
        ) : (
          <ChevronDown size={16} aria-hidden="true" />
        )}
      </button>
      {open && (
        <ul id="more-nav" className="pp-more-list">
          {paidMore.map((n) => (
            <li key={n.label}>
              <AppLink {...linkProps(n)} className="pp-more-link" onClick={() => setOpen(false)}>
                {n.label}
              </AppLink>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AccountMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      btnRef.current?.focus();
    };
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);
  return (
    <div className="pp-more pp-account" ref={ref}>
      <button
        ref={btnRef}
        type="button"
        className="pp-navlink"
        aria-expanded={open}
        aria-controls="account-nav"
        onClick={() => setOpen((v) => !v)}
      >
        Account
        {open ? (
          <ChevronUp size={16} aria-hidden="true" />
        ) : (
          <ChevronDown size={16} aria-hidden="true" />
        )}
      </button>
      {open && (
        <ul id="account-nav" className="pp-more-list pp-account-list">
          {accountMenu.map((n) => (
            <li key={n.label}>
              <AppLink
                {...linkProps(n)}
                className="pp-more-link pp-account-link"
                data-danger={n.danger ? "true" : undefined}
                onClick={() => setOpen(false)}
              >
                <span className="pp-account-label">
                  <AccountIcon kind={n.icon} />
                  {n.label}
                </span>
                <small>{n.note}</small>
              </AppLink>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Cutover guard (docs/PHASE6-UI.md): the approved header renders when the shell surface is enabled for this build. */
export function SiteHeader() {
  return uiV2("shell") ? <SiteHeaderV2 /> : <LegacySiteHeader />;
}

function LegacySiteHeader() {
  const [open, setOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => setOpen(false), [pathname]);
  const { mode, introStarted, retry } = useNavMode();
  // The free journey never changes the main nav: the way back to the first adventure is one more item on the shared nav row (same gap).
  const links = primaryLinks(mode, introStarted).filter((n) => n !== firstAdventureLink);
  return (
    <header className="pp-header no-print" data-nav={mode}>
      <div className="pp-container pp-header-row">
        <Link to="/" className="pp-logo">
          <LogoMark />
          <span>{site.name}</span>
          <span className="sr-only"> home</span>
        </Link>
        <nav className="pp-nav" aria-label="Main" aria-busy={mode === "loading" ? true : undefined}>
          {mode === "loading" ? (
            <span className="pp-nav-skeleton" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
          ) : (
            links.map((n) => (
              <AppLink
                key={n.label}
                {...linkProps(n)}
                className="pp-navlink"
                activeProps={{ className: "pp-navlink active" }}
                activeOptions={n.to === "/" || n.search ? { exact: true } : {}}
              >
                {n.label}
              </AppLink>
            ))
          )}
          {mode === "paid" && <MoreMenu />}
          {mode === "free" && introStarted && (
            <AppLink
              to={firstAdventureLink.to}
              className="pp-navlink pp-nav-first"
              activeProps={{ className: "pp-navlink pp-nav-first active" }}
            >
              {firstAdventureLink.label}
            </AppLink>
          )}
        </nav>
        <div className="pp-header-actions">
          {mode === "free" && (
            <>
              <AppLink to={signInLink.to} className="pp-restore-link">
                {signInLink.label}
              </AppLink>
              <Button to={unlockCta.to} size="sm" className="pp-header-cta">
                {unlockCta.label}
              </Button>
            </>
          )}
          {mode === "error" && (
            <button type="button" className="pp-restore-link pp-retry" onClick={retry}>
              Retry access check
            </button>
          )}
          {mode === "paid" && <AccountMenu />}
          <button
            type="button"
            className="pp-menu-btn"
            aria-controls="mobile-nav"
            aria-expanded={open}
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>
      </div>
      <noscript>
        <nav aria-label="Main (no JavaScript)" className="pp-sheet">
          <div className="pp-container flex flex-wrap gap-x-5">
            {freeNav.map((n) => (
              <a key={n.to} href={n.to} className="inline-flex min-h-11 items-center text-sm">
                {n.label}
              </a>
            ))}
          </div>
        </nav>
      </noscript>
      <MobileNav open={open} onClose={() => setOpen(false)} />
    </header>
  );
}
