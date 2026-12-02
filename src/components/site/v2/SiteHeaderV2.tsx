import { useEffect, useRef, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { site } from "@/config/site";
import { price } from "@/config/commercial";
import { AppLink } from "@/components/shell/AppLink";
import { LogoMark } from "@/components/shell/Logo";
import { useNavMode } from "@/components/shell/useNavMode";
import { usePassport } from "@/passport/usePassport";
import { V2Icon } from "@/components/ui/v2/icons";
import "@/design/v2/tokens.css";
import "@/design/v2/components.css";
import "@/design/v2/site.css";
import {
  GET_PASSPORT,
  PAID_MORE,
  PAID_NAV,
  PUBLIC_NAV,
  SIGN_IN,
  paidKeyFor,
  type V2NavItem,
} from "./nav-v2";

const linkTo = (n: V2NavItem) => ({ to: n.to, ...(n.hash ? { hash: n.hash } : {}) });

function Brand({ to }: { to: string }) {
  return (
    <Link to={to as never} className="p2-brand" aria-label={`${site.name}, home`}>
      <LogoMark size={30} />
      {site.name}
    </Link>
  );
}

function PaidMore() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      btn.current?.focus();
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
    <div className="p2-more" ref={ref}>
      <button
        ref={btn}
        type="button"
        className="p2-nl"
        aria-expanded={open}
        aria-controls="p2-more-list"
        onClick={() => setOpen((v) => !v)}
      >
        More
      </button>
      {open && (
        <ul id="p2-more-list" className="p2-more-list">
          {PAID_MORE.map((n) => (
            <li key={n.label}>
              <AppLink {...linkTo(n)} onClick={() => setOpen(false)}>
                {n.label}
              </AppLink>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Public header (spec component 1) and paid header (component 2). No purchase button anywhere in the paid shell. */
export function SiteHeaderV2() {
  const { mode, retry } = useNavMode();
  const { profile } = usePassport();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  const paid = mode === "paid";
  const current = (n: V2NavItem) =>
    n.hash
      ? undefined
      : pathname === n.to || (n.to !== "/" && pathname.startsWith(`${n.to}/`))
        ? "page"
        : undefined;
  const paidKey = paidKeyFor(pathname);
  const dog = (profile as { name?: string }).name?.trim();

  return (
    <header className="pp2 pp2-shell p2-header no-print" data-nav={mode}>
      <div className="p2-wrap p2-hbar">
        <Brand to={paid ? "/discover" : "/"} />
        <nav className="p2-nav" aria-label="Main" aria-busy={mode === "loading" ? true : undefined}>
          {mode === "loading" && (
            <span className="p2-nav-skel" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          )}
          {paid &&
            PAID_NAV.map((n) => (
              <AppLink
                key={n.key}
                to={n.to}
                className="p2-nl"
                aria-current={paidKey === n.key ? "page" : undefined}
              >
                {n.label}
              </AppLink>
            ))}
          {paid && <PaidMore />}
          {(mode === "free" || mode === "error") && (
            <>
              {PUBLIC_NAV.map((n) => (
                <AppLink
                  key={n.label}
                  {...linkTo(n)}
                  className="p2-nl"
                  activeOptions={n.hash ? { exact: true, includeHash: true } : { exact: true }}
                  aria-current={current(n)}
                >
                  {n.label}
                </AppLink>
              ))}
              {mode === "error" ? (
                <button type="button" className="p2-nl" onClick={retry}>
                  Retry access check
                </button>
              ) : (
                <>
                  <AppLink to={SIGN_IN.to} className="p2-nl" aria-current={current(SIGN_IN)}>
                    {SIGN_IN.label}
                  </AppLink>
                  <AppLink to={GET_PASSPORT.to} className="p2-btn p2-btn-primary">
                    {GET_PASSPORT.label}
                  </AppLink>
                </>
              )}
            </>
          )}
        </nav>
        {!paid && (
          <button
            type="button"
            className="p2-menu-btn"
            aria-expanded={open}
            aria-controls="p2-mobile-menu"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? "Close" : "Menu"}
          </button>
        )}
        {paid && (
          <AppLink
            to="/passport"
            className="p2-profile-chip"
            aria-label={dog ? `${dog}, your Passport` : "Your Passport"}
          >
            <span>{dog || "Your Passport"}</span>
          </AppLink>
        )}
      </div>
      {!paid && (
        <div className="p2-wrap">
          <nav
            id="p2-mobile-menu"
            className={`p2-mobile-menu${open ? " is-open" : ""}`}
            aria-label="Main menu"
          >
            {PUBLIC_NAV.map((n) => (
              <AppLink
                key={n.label}
                {...linkTo(n)}
                className="p2-nl"
                onClick={() => setOpen(false)}
              >
                {n.label}
              </AppLink>
            ))}
            <AppLink to={SIGN_IN.to} className="p2-nl" onClick={() => setOpen(false)}>
              {SIGN_IN.label}
            </AppLink>
            <AppLink
              to={GET_PASSPORT.to}
              className="p2-btn p2-btn-primary p2-btn-lg"
              onClick={() => setOpen(false)}
            >
              {GET_PASSPORT.label} · {price}
            </AppLink>
          </nav>
        </div>
      )}
      {paid && (
        <nav className="p2-bottomnav" aria-label="Main">
          {PAID_NAV.map((n) => (
            <AppLink key={n.key} to={n.to} aria-current={paidKey === n.key ? "page" : undefined}>
              <V2Icon name={n.icon} />
              {n.label}
            </AppLink>
          ))}
        </nav>
      )}
    </header>
  );
}
