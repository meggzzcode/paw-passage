import { useRouterState } from "@tanstack/react-router";
import { useEffect, useState, useSyncExternalStore } from "react";
import { AlertTriangle, KeyRound } from "lucide-react";
import {
  dismissLapsedNotice,
  hasLapsedSession,
  RETRY_CLEARED_TEXT,
  RETRY_CONFIRM_MS,
  RETRY_SIGNED_OUT_TEXT,
  retrySignOut,
  signOutPending,
  subscribeLapsed,
  subscribeSignOutPending,
  SIGNOUT_FAILED_TEXT,
} from "@/passport/premium-client";
import { useEntitlement } from "@/passport/useEntitlement";
import { useOwnerConflict } from "@/passport/useSync";
import { usePassport } from "@/passport/usePassport";
import { emptySave, type Save } from "@/passport/progress";
import { canon } from "@/passport/sync";
import { AppLink } from "./AppLink";
import { Container } from "./Container";

/** Only shown when this device really holds saved progress (see hasLocalProgress). */
export const EXPIRED_NOTICE =
  "Your sign-in on this device has expired. Sign in with your purchase code to restore access on this device. Your progress is safe here.";
/** Nothing is saved here (for example the device data was cleared): never claim progress is safe, point to what brings it back. */
export const EXPIRED_NOTICE_EMPTY =
  "Your sign-in on this device has expired. Sign in with your purchase code to restore access and bring back any progress saved to your account.";
export const CONFLICT_NOTICE =
  "Syncing is paused: this device holds someone else's saved progress.";

/** True when the local save holds anything at all (profile, completed or saved adventures, memories, lists). */
export function hasLocalProgress(save: Save): boolean {
  return canon(save) !== canon(emptySave());
}

/** Pages where an expired sign-in is called out (the places that would otherwise show the sales home or a locked page). */
const EXPIRED_PAGES = /^\/($|discover|collections|passport)/;

/**
 * Two calm, persistent notices under the header:
 * - this device remembers a purchase sign-in that has expired (instead of silently showing the sales home);
 * - sync is paused because the device holds a different customer's progress (every paid page links to the choice).
 */
export function SessionNotices() {
  const ent = useEntitlement();
  const { save } = usePassport();
  const conflict = useOwnerConflict();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const lapsed = useSyncExternalStore(subscribeLapsed, hasLapsedSession, () => false);
  const pending = useSyncExternalStore(subscribeSignOutPending, signOutPending, () => null);
  const [retrying, setRetrying] = useState(false);
  /** Brief confirmation after Retry completes a sign-out (the failure notice is gone by then). */
  const [retryOk, setRetryOk] = useState("");
  useEffect(() => {
    if (!retryOk) return;
    const t = setTimeout(() => setRetryOk(""), RETRY_CONFIRM_MS);
    return () => clearTimeout(t);
  }, [retryOk]);

  if (!mounted) return null;
  // A sign-out the server did not record: shown on every page except My Passport (its account panel carries the same Retry).
  if (pending && pathname !== "/passport") {
    return (
      <div className="pp-notice no-print" role="region" aria-label="Sign-out not finished">
        <Container>
          <div className="pp-notice-row">
            <AlertTriangle size={20} aria-hidden="true" />
            <p>{SIGNOUT_FAILED_TEXT}</p>
            <button
              type="button"
              className="pp-btn pp-btn-secondary"
              disabled={retrying}
              onClick={async () => {
                const cleared = pending === "clear";
                setRetrying(true);
                const ok = await retrySignOut();
                setRetrying(false);
                if (ok) setRetryOk(cleared ? RETRY_CLEARED_TEXT : RETRY_SIGNED_OUT_TEXT);
              }}
            >
              {retrying ? "Trying…" : "Retry"}
            </button>
          </div>
        </Container>
      </div>
    );
  }
  if (retryOk && pathname !== "/passport") {
    return (
      <div className="pp-notice no-print" role="status" data-testid="signout-retry-ok">
        <Container>
          <div className="pp-notice-row">
            <p>{retryOk}</p>
          </div>
        </Container>
      </div>
    );
  }
  if (ent.status === "free" && lapsed && EXPIRED_PAGES.test(pathname)) {
    return (
      <div className="pp-notice no-print" role="region" aria-label="Sign-in expired">
        <Container>
          <div className="pp-notice-row">
            <KeyRound size={20} aria-hidden="true" />
            <p>{hasLocalProgress(save) ? EXPIRED_NOTICE : EXPIRED_NOTICE_EMPTY}</p>
            <AppLink to="/restore-access" className="pp-btn pp-btn-primary">
              Sign in
            </AppLink>
            <button type="button" className="pp-btn pp-btn-ghost" onClick={dismissLapsedNotice}>
              Not now
            </button>
          </div>
        </Container>
      </div>
    );
  }
  if (ent.status === "entitled" && conflict !== "none" && pathname !== "/passport") {
    return (
      <div className="pp-notice no-print" role="region" aria-label="Syncing paused">
        <Container>
          <div className="pp-notice-row">
            <AlertTriangle size={20} aria-hidden="true" />
            <p>{CONFLICT_NOTICE}</p>
            <AppLink to="/passport" hash="shared-h" className="pp-notice-link">
              Choose what to do
            </AppLink>
          </div>
        </Container>
      </div>
    );
  }
  return null;
}
