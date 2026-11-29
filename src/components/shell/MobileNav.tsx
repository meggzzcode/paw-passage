import { useEffect, useRef } from "react";
import { AppLink } from "./AppLink";
import { AccountIcon } from "./AccountIcon";
import { Button } from "./Button";
import { accountMenu, exploreMore, signInLink, unlockCta, paidMore } from "./nav-items";
import { linkProps, primaryLinks, useNavMode } from "./useNavMode";

/** Simple dropdown sheet under the header (no focus trap needed: it is part of the page flow). Escape closes it. */
export function MobileNav({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLElement>(null);
  const { mode, introStarted, retry } = useNavMode();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  const links = primaryLinks(mode, introStarted);
  return (
    <nav ref={ref} id="mobile-nav" aria-label="Mobile" className="pp-sheet">
      <div className="pp-container pp-sheet-in">
        {mode === "loading" && (
          <p className="pa-fine py-3" role="status">
            Checking your access...
          </p>
        )}
        {links.map((n) => (
          <AppLink key={n.label} {...linkProps(n)} className="pp-sheetlink" onClick={onClose}>
            {n.label}
          </AppLink>
        ))}
        {mode !== "loading" && mode !== "error" && (
          <>
            <p className="pp-sheet-k">Explore</p>
            {exploreMore
              .filter((n) => mode !== "paid" || n.to !== "/collections")
              .map((n) => (
                <AppLink
                  key={n.label}
                  {...linkProps(n)}
                  className="pp-sheetlink pp-sheetlink-quiet"
                  onClick={onClose}
                >
                  {n.label}
                </AppLink>
              ))}
          </>
        )}
        {mode === "paid" && (
          <>
            <p className="pp-sheet-k">More</p>
            {paidMore.map((n) => (
              <AppLink
                key={n.label}
                {...linkProps(n)}
                className="pp-sheetlink pp-sheetlink-quiet"
                onClick={onClose}
              >
                {n.label}
              </AppLink>
            ))}
            <details className="pp-sheet-acct">
              <summary className="pp-sheet-k">Account</summary>
              {accountMenu.map((n) => (
                <AppLink
                  key={n.label}
                  {...linkProps(n)}
                  className="pp-sheetlink pp-sheetlink-quiet"
                  data-danger={n.danger ? "true" : undefined}
                  onClick={onClose}
                >
                  <AccountIcon kind={n.icon} />
                  {n.label}
                </AppLink>
              ))}
            </details>
          </>
        )}
        {mode === "error" && (
          <div className="py-3">
            <p className="pa-fine" role="status">
              We couldn't confirm your access. Your progress is safe on this device.
            </p>
            <button type="button" className="ed-btn ed-btn-secondary" onClick={retry}>
              Retry access check
            </button>
          </div>
        )}
        {mode === "free" && (
          <>
            <div className="py-4">
              <Button to={unlockCta.to} className="ed-btn-block">
                {unlockCta.label}
              </Button>
            </div>
            <AppLink
              to={signInLink.to}
              className="pp-sheetlink pp-sheetlink-quiet"
              onClick={onClose}
            >
              {signInLink.label}
            </AppLink>
          </>
        )}
      </div>
    </nav>
  );
}
