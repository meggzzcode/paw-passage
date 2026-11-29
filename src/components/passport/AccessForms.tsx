// Activation and restore forms, plus the account panel for someone who is signed in.
// The code is held only in this component's input while typing. It is never put in a URL, a log, storage or an event.
import { AppLink } from "@/components/shell/AppLink";
import { InstallPrompt } from "@/components/site/InstallPrompt";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { CheckCircle2, Download, KeyRound, Trash2 } from "lucide-react";
import { importJson, getSave } from "@/passport/local-store";
import {
  clearThisDevice,
  getDeviceOwner,
  keepPreviousLocalOnly,
  noteSessionOwner,
  removePushOnThisDevice,
  startFreshForNewCustomer,
} from "@/passport/device-owner";
import { stopSync, useOwnerConflict } from "@/passport/useSync";
import {
  clearEntitlement,
  entitlementGranted,
  refreshCsrf,
  RETRY_CLEARED_TEXT,
  RETRY_CONFIRM_MS,
  RETRY_SIGNED_OUT_TEXT,
  retrySignOut,
  setSignOutPending,
  signOutPending,
  subscribeSignOutPending,
  SIGNOUT_FAILED_TEXT,
} from "@/passport/premium-client";
import { useEntitlement } from "@/passport/useEntitlement";
import { track } from "@/passport/events";
import {
  deleteAccount,
  exportAccount,
  signOutRequest,
  submitAccessCode,
  type AccessFailure,
  type AccessKind,
} from "@/lib/passport-api";
import { downloadBlob } from "@/passport/keepsake/download";
import { SettingGroup, SettingRow } from "./SettingRow";

/** Gumroad's own page for finding a download or license key again. Our site never emails, stores or resends a code. */
export const LICENSE_LOOKUP_URL = "https://gumroad.com/license-key-lookup";
/** Shown to customers in plain words. The server value is SESSION_DAYS (src/server/passport/config.ts); a test pins the two together. */
export const SESSION_LENGTH_TEXT = "about 30 days";

export const FAILURE_TEXT: Record<AccessFailure, string> = {
  invalid_format:
    "That doesn't look like a purchase code. It's a long run of letters, numbers and dashes. Copy it again from your receipt.",
  invalid_code: "We couldn't match that code to a purchase. Check for typos or a missing part.",
  refunded:
    "This purchase was refunded, so it no longer unlocks the full Passport. Your free adventure and your progress on this device are unaffected.",
  disputed:
    "This purchase is under a payment dispute, so access is paused for now. Contact us if you think that is a mistake.",
  revoked:
    "This code is no longer active, for example after a refund. Contact us if you think that is a mistake.",
  unavailable: "Gumroad isn't answering right now. Try again in a minute; your purchase is safe.",
  rate_limited: "Too many tries just now. Please wait a minute and try again.",
  misconfigured: "Sign-in isn't available just yet. Please try again later.",
  network: "We couldn't reach the site. Check your connection and try again.",
  error: "Something went wrong on our end. Please try again in a few minutes.",
};

/** Failures where finding the code again is the useful next step. */
const NEEDS_CODE_HELP: readonly AccessFailure[] = ["invalid_format", "invalid_code"];

/** Where to find a lost code. Points to the checkout provider's own lookup and the receipt email; promises no resend from us. */
export function LostCodeHelp({
  bare = false,
  short = false,
}: { bare?: boolean; short?: boolean } = {}) {
  if (short)
    return (
      <p className="ed-meta" data-testid="lost-code-help-short">
        <strong>Can't find your code? </strong>
        It is the license key in your Gumroad receipt email (check spam), or use{" "}
        <a href={LICENSE_LOOKUP_URL} target="_blank" rel="noopener noreferrer">
          Gumroad's license key lookup
        </a>{" "}
        (opens in a new tab). We can't see or resend it.
      </p>
    );
  return (
    <div className="ed-meta" data-testid="lost-code-help">
      <p>
        {!bare && <strong>Can't find your code? </strong>}
        It is the license key in the receipt email from our checkout provider (Gumroad), so search
        your inbox and spam folder for that receipt. You can also look it up with{" "}
        <a href={LICENSE_LOOKUP_URL} target="_blank" rel="noopener noreferrer">
          Gumroad's license key lookup
        </a>{" "}
        (opens in a new tab). We can't see or resend your code ourselves. Keep it somewhere safe,
        and never send it to anyone by email.
      </p>
    </div>
  );
}

export function AccessForm({
  kind,
  embedded = false,
  onState,
}: {
  kind: AccessKind;
  /** Lets the page around the form follow it: help hides after success, the recovery note shows after a failure. */
  onState?: (s: { done: boolean; error: AccessFailure | null }) => void;
  /** Inside a disclosure whose summary already says "Already have a code?": no second heading. */
  embedded?: boolean;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<AccessFailure | null>(null);
  const restoring = kind === "restore";
  // After Activate the focused button may disappear (the page changes to its confirmed state): focus the result instead.
  const status = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (done || error) status.current?.focus({ preventScroll: true });
  }, [done, error]);
  useEffect(() => {
    onState?.({ done: done !== null, error });
  }, [onState, done, error]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setDone(null);
    // Local records that already belong to a customer are never offered to the server: if this is a different customer they
    // must not be merged into that account. The same customer's records still sync right after sign-in.
    const r = await submitAccessCode(kind, code, getDeviceOwner() ? undefined : getSave());
    setBusy(false);
    if (!r.ok) {
      setError(r.reason);
      return;
    }
    setCode(""); // the code leaves the page as soon as it has been checked
    const verdict = noteSessionOwner(r.owner);
    try {
      // merge, never replace, what is already on this device; but never into a different customer's local records
      if (r.save && verdict !== "conflict") importJson(JSON.stringify(r.save));
    } catch {
      /* the save on the server stays safe even if this device could not merge it */
    }
    // Load the premium library and run the first sync now, so the free-to-paid merge shows straight away.
    void entitlementGranted(r.csrf);
    track(r.reason === "activated" ? "purchase_confirmed" : "access_restored", {
      reason: r.reason,
    });
    setDone(
      verdict === "conflict"
        ? "You're signed in. This device still has someone else's saved progress, so nothing has been merged yet."
        : r.reason === "activated"
          ? "Your purchase is confirmed and your progress is now linked to it."
          : r.reason === "restored"
            ? "You're signed in again, and your saved progress is back."
            : "Your purchase is confirmed on this device. Welcome back.",
    );
  }

  return (
    <form
      className={done ? "ed-stack" : "pa-card"}
      onSubmit={submit}
      aria-label={restoring ? "Sign in" : "Enter your purchase code"}
    >
      {!done && (
        <>
          {!embedded && <h2 className="pa-h">{restoring ? "Sign in" : "Already have a code?"}</h2>}
          {!(embedded && !restoring) && (
            <p className="ed-meta">
              {restoring
                ? "Enter your purchase code. No second purchase is needed."
                : "Enter the purchase code from your receipt to open the full Passport on this device."}
            </p>
          )}
          <label className="pa-field">
            <span>Purchase code</span>
            <input
              type="text"
              name="purchase-code"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setError(null);
              }}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              required
              aria-invalid={error === "invalid_code" || error === "invalid_format"}
              aria-describedby="access-status"
            />
          </label>
          <div className="pa-row">
            <button type="submit" className="pp-btn pp-btn-primary" disabled={busy}>
              {busy ? "Checking…" : "Sign in"}
            </button>
          </div>
        </>
      )}
      <div id="access-status" role="status" aria-live="polite" tabIndex={-1} ref={status}>
        {error && <p className="co-error">{FAILURE_TEXT[error]}</p>}
        {done && (
          <div className="pv12-done" data-testid="access-done">
            <CheckCircle2 size={24} aria-hidden="true" />
            <p>{done}</p>
          </div>
        )}
      </div>
      {error && NEEDS_CODE_HELP.includes(error) && <LostCodeHelp short />}
      {done && (
        <p className="ed-meta">
          This device stays signed in for {SESSION_LENGTH_TEXT}, or until you sign out of it. After
          that, sign in again with the same code.
        </p>
      )}
      {done && (!embedded || restoring) && (
        <p className="pa-row">
          <AppLink to="/welcome" className="ed-btn ed-btn-primary">
            Continue to your welcome page
          </AppLink>
        </p>
      )}
      {done && <SharedDeviceChoice />}
      {done && <InstallPrompt where="purchase" />}
      {!done && (
        <p className="ed-meta">
          Your code is only sent to confirm your purchase. It is never added to a web address or
          saved in this browser.
        </p>
      )}
    </form>
  );
}

/** Shown to the customer when the server could not record the sign-out. The device itself is already signed out. */
export { SIGNOUT_FAILED_TEXT };
export const DELETE_CONFIRM_TEXT =
  "Deleting your synced progress removes it from our servers. Your purchase stays valid; you can sign in again with your purchase code.";
export const SIGNED_OUT_TEXT =
  "Signed out of this device. Your progress is still here. Sign back in anytime with your purchase code.";
export const CLEARED_TEXT =
  "Signed out and cleared this device. Nothing from this account is left in this browser.";

/**
 * The account area of My Passport as three groups of settings rows: sign in and out, your data, your purchase.
 * `localRows` are the rows about this device's own data (backup, restore, delete); the synced-progress rows join them when
 * a purchase sign-in exists. Every sign-out path keeps its failed state, Retry and confirmation.
 */
export function AccountPanel({ localRows }: { localRows?: ReactNode }) {
  const ent = useEntitlement();
  const [msg, setMsg] = useState("");
  const [askDelete, setAskDelete] = useState(false);
  const [askSignOut, setAskSignOut] = useState(false);
  const [askClear, setAskClear] = useState(false);
  const [outMsg, setOutMsg] = useState("");
  /** Set (and kept on this device) when the server could not record the sign-out; survives a reload until Retry works. */
  const pending = useSyncExternalStore(subscribeSignOutPending, signOutPending, () => null);
  const [csrfHint, setCsrfHint] = useState("");
  const [retrying, setRetrying] = useState(false);
  /** Brief confirmation after a Retry succeeds (role=status); gone after RETRY_CONFIRM_MS. */
  const [retryOk, setRetryOk] = useState("");
  useEffect(() => {
    if (!retryOk) return;
    const t = setTimeout(() => setRetryOk(""), RETRY_CONFIRM_MS);
    return () => clearTimeout(t);
  }, [retryOk]);
  const failed = pending ? { cleared: pending === "clear" } : null;
  /** Asks the server to end this device's session; a stale CSRF token gets one fresh-token retry. */
  async function endServerSession(first: string) {
    let r = await signOutRequest(first);
    let used = first;
    if (!r.ok) {
      const csrf = await refreshCsrf();
      if (csrf) {
        used = csrf;
        r = await signOutRequest(csrf);
      }
    }
    return { ok: r.ok, csrf: used };
  }
  const retryButton = (
    <button
      type="button"
      className="pp-btn pp-btn-secondary"
      disabled={retrying}
      onClick={async () => {
        if (!pending) return;
        const cleared = pending === "clear";
        const done = cleared ? CLEARED_TEXT : SIGNED_OUT_TEXT;
        setRetrying(true);
        const ok = await retrySignOut(csrfHint || ent.csrf);
        setRetrying(false);
        if (ok) {
          // only with the server's confirmation is this device signed out
          setOutMsg(done);
          setRetryOk(cleared ? RETRY_CLEARED_TEXT : RETRY_SIGNED_OUT_TEXT);
        }
      }}
    >
      {retrying ? "Trying…" : "Retry"}
    </button>
  );
  /** Calls the API; if the token went stale, fetches a fresh one and tries once more. */
  async function withCsrf<T>(run: (csrf: string) => Promise<T | null | false>): Promise<T | null> {
    const first = await run(ent.csrf);
    if (first) return first;
    const csrf = await refreshCsrf();
    if (!csrf || csrf === ent.csrf) return null;
    return (await run(csrf)) || null;
  }

  const signedIn = ent.signedIn;
  const sessionRows = signedIn ? (
    <>
      {failed && !failed.cleared && (
        <SettingRow
          title={SIGNOUT_FAILED_TEXT}
          note="You are still signed in on this device. Nothing was changed."
        >
          {retryButton}
        </SettingRow>
      )}
      <SettingRow
        title={`Access: ${ent.status === "entitled" ? "active" : "not active"}`}
        note={`This device stays signed in for ${SESSION_LENGTH_TEXT}, or until you sign out. On another device, sign in with your purchase code.`}
      />
      <SettingRow
        title="Sign out"
        note="Ends this device's session. Other devices you've signed in on stay signed in."
      >
        {!askSignOut ? (
          <button
            type="button"
            className="pp-btn pp-btn-secondary"
            onClick={() => setAskSignOut(true)}
          >
            Sign out of this device
          </button>
        ) : (
          <>
            <p className="ed-meta" id="signout-note">
              Your progress stays on this device. The full Passport adventures are hidden here until
              you sign in again with your purchase code.
            </p>
            <div className="pa-row">
              <button
                type="button"
                className="pp-btn pp-btn-secondary"
                aria-describedby="signout-note"
                onClick={async () => {
                  // Only reset the signed-in state once the server confirmed. If it could not record the sign-out
                  // the session cookie is still valid, so we stay signed in, say so and offer Retry.
                  const { ok, csrf } = await endServerSession(ent.csrf);
                  setAskSignOut(false);
                  if (ok) {
                    clearEntitlement(); // flag, in-memory premium library and sync all reset; local progress untouched
                    setOutMsg(SIGNED_OUT_TEXT);
                  } else {
                    setCsrfHint(csrf);
                    setSignOutPending("signout"); // a reload must not quietly use the still-valid session
                  }
                }}
              >
                Yes, sign out of this device
              </button>
              <button
                type="button"
                className="pp-btn pp-btn-ghost"
                onClick={() => setAskSignOut(false)}
              >
                Stay signed in
              </button>
            </div>
          </>
        )}
      </SettingRow>
      <SettingRow
        title="Shared or borrowed device"
        note="Signs out and removes your saved progress from this browser."
      >
        {!askClear ? (
          <button
            type="button"
            className="pp-btn pp-btn-secondary pv12-danger-btn"
            onClick={() => setAskClear(true)}
          >
            Sign out and clear this device
          </button>
        ) : (
          <>
            <p className="ed-meta" id="clear-note">
              This signs this device out and removes from this browser your dog's names and profile,
              saved adventures, lists and completed adventures, memories, planned adventures,
              packing lists, the progress stamps and the notification subscription. It cannot be
              undone on this device. Your synced progress is not deleted (use "Delete synced
              progress" for that), and other devices stay signed in. Sign in with your purchase code
              and your synced progress comes back. Photos and keepsake files you downloaded are not
              part of this, and are not stored by us.
            </p>
            <div className="pa-row">
              <button
                type="button"
                className="pp-btn pp-btn-secondary pv12-danger-btn"
                aria-describedby="clear-note"
                onClick={async () => {
                  await removePushOnThisDevice(); // needs the session, so it goes first
                  const { ok, csrf } = await endServerSession(ent.csrf);
                  setAskClear(false);
                  stopSync();
                  clearEntitlement();
                  await clearThisDevice(); // local data is always wiped, whatever the server answered
                  if (ok) setOutMsg(CLEARED_TEXT);
                  else {
                    setCsrfHint(csrf);
                    setSignOutPending("clear"); // after the wipe (which removes customer keys); the session is still valid: Retry
                  }
                }}
              >
                Yes, sign out and clear this device
              </button>
              <button
                type="button"
                className="pp-btn pp-btn-ghost"
                onClick={() => setAskClear(false)}
              >
                Cancel
              </button>
            </div>
          </>
        )}
      </SettingRow>
    </>
  ) : failed ? (
    <SettingRow
      title={SIGNOUT_FAILED_TEXT}
      note={
        failed.cleared
          ? "This device is cleared, but we couldn't finish signing you out online. Try again."
          : "This device is not using that sign-in, but it is still active on our server until this works."
      }
    >
      {retryButton}
    </SettingRow>
  ) : (
    <>
      {retryOk && (
        <p role="status" className="ed-meta" data-testid="signout-retry-ok">
          {retryOk}
        </p>
      )}
      <SettingRow
        title={outMsg || "Bought the full Passport?"}
        note={outMsg ? undefined : "Sign in with your purchase code."}
      >
        <AppLink to="/restore-access" className="pp-btn pp-btn-secondary">
          <KeyRound size={18} aria-hidden="true" />
          Sign in
        </AppLink>
      </SettingRow>
    </>
  );

  return (
    <>
      <SettingGroup title="Sign in and out" labelId="acct-h">
        {sessionRows}
      </SettingGroup>
      <SettingGroup title="Your data">
        {localRows}
        {signedIn && (
          <>
            <SettingRow
              title="Synced progress"
              note="The progress we keep for your purchase, as a file. It is separate from the file you get from Download my data."
            >
              <button
                type="button"
                className="pp-btn pp-btn-secondary"
                onClick={async () => {
                  const text = await withCsrf(exportAccount);
                  if (text === null) {
                    setMsg("Couldn't download your synced progress. Please try again.");
                    return;
                  }
                  downloadBlob(
                    new Blob([text], { type: "application/json" }),
                    "paw-and-passage-account.json",
                  );
                  setMsg("Synced progress downloaded.");
                }}
              >
                <Download size={18} aria-hidden="true" />
                Download synced progress
              </button>
            </SettingRow>
            <SettingRow
              title="Remove from our servers"
              note="Deletes your synced progress from our servers and signs this device out. Progress on this device stays."
            >
              {!askDelete ? (
                <button
                  type="button"
                  className="pp-btn pp-btn-secondary pv12-danger-btn"
                  onClick={() => setAskDelete(true)}
                >
                  <Trash2 size={18} aria-hidden="true" />
                  Delete synced progress
                </button>
              ) : (
                <>
                  <p className="ed-meta" id="delete-note">
                    {DELETE_CONFIRM_TEXT}
                  </p>
                  <div className="pa-row">
                    <button
                      type="button"
                      className="pp-btn pp-btn-secondary pv12-danger-btn"
                      aria-describedby="delete-note"
                      onClick={async () => {
                        const ok = await withCsrf(deleteAccount);
                        setAskDelete(false);
                        if (ok) {
                          clearEntitlement(); // premium, the sign-in flag and sync all stop; progress on this device stays
                          setMsg(
                            "Your synced progress was deleted. Progress on this device is untouched.",
                          );
                        } else setMsg("Couldn't delete it right now. Please try again.");
                      }}
                    >
                      Yes, delete synced progress
                    </button>
                    <button
                      type="button"
                      className="pp-btn pp-btn-ghost"
                      onClick={() => setAskDelete(false)}
                    >
                      Keep it
                    </button>
                  </div>
                </>
              )}
            </SettingRow>
          </>
        )}
        {msg && (
          <p role="status" className="ed-meta">
            {msg}
          </p>
        )}
      </SettingGroup>
      <SettingGroup title="Your purchase">
        <SettingRow title="Questions about your purchase" note="Access, refunds or anything else.">
          <AppLink to="/contact" className="pp-btn pp-btn-secondary">
            Contact support
          </AppLink>
        </SettingRow>
      </SettingGroup>
    </>
  );
}

/** Shown only when a different customer signs in on a device that still holds someone else's synced progress. */
export function SharedDeviceChoice() {
  const state = useOwnerConflict();
  if (state === "none") return null;
  return (
    <div className="pa-card" role="region" aria-labelledby="shared-h">
      <h3 id="shared-h" className="pa-h">
        This device has someone else's progress
      </h3>
      <p className="pa-fine">
        The saved progress on this device was last synced with a different account. To protect both
        accounts it has not been uploaded or merged into yours.{" "}
        {state === "kept"
          ? "It is staying on this device only, and your own progress is not syncing from here until you start fresh."
          : "Choose what to do with it."}
      </p>
      <div className="pa-row">
        <button
          type="button"
          className="pp-btn pp-btn-primary"
          onClick={() => startFreshForNewCustomer()}
        >
          Start fresh on this device
        </button>
        {state === "ask" && (
          <button
            type="button"
            className="pp-btn pp-btn-secondary"
            onClick={() => keepPreviousLocalOnly()}
          >
            Keep it on this device only
          </button>
        )}
      </div>
      <p className="pa-fine">
        Starting fresh removes the earlier progress from this browser and loads your own from your
        account. Keeping it leaves it readable here, never uploaded, with syncing paused.
      </p>
    </div>
  );
}
