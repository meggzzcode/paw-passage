// Activation and restore forms, plus the account panel for someone who is signed in.
// The code is held only in this component's input while typing. It is never put in a URL, a log, storage or an event.
import { AppLink } from "@/components/shell/AppLink";
import { InstallPrompt } from "@/components/site/InstallPrompt";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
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
    "That doesn't look like a purchase code. It is one long string of letters, numbers and dashes, so check for spaces or a missing part, and copy it from your purchase email.",
  invalid_code: "We couldn't match that code to a purchase. Check for typos or a missing part.",
  refunded:
    "This purchase was refunded, so it no longer unlocks the full Passport. Your free adventure and your progress on this device are unaffected.",
  disputed:
    "This purchase is under a payment dispute, so access is paused for now. Contact us if you think that is a mistake.",
  revoked:
    "This code is no longer active, for example after a refund. Contact us if you think that is a mistake.",
  unavailable: "Gumroad isn't answering right now. Try again in a minute; your purchase is safe.",
  rate_limited: "Too many tries just now. Please wait a minute and try again.",
  misconfigured: "Activation isn't switched on for this site yet. Please try again later.",
  network: "We couldn't reach the site. Check your connection and try again.",
  error: "Something went wrong on our side. Please try again in a little while.",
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
}: {
  kind: AccessKind;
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
        ? "Access is confirmed on this device. This device still holds saved progress from someone else, so nothing has been merged yet."
        : r.reason === "activated"
          ? "Your purchase is confirmed and your progress is now linked to it."
          : r.reason === "restored"
            ? "Welcome back. Access is restored on this device and your saved progress has been restored and merged in."
            : "Your purchase is confirmed on this device. Welcome back.",
    );
  }

  return (
    <form
      className={done ? "ed-stack" : "pa-card"}
      onSubmit={submit}
      aria-label={restoring ? "Sign in" : "Activate your code"}
    >
      {!done && (
        <>
          {!embedded && <h2 className="pa-h">{restoring ? "Sign in" : "Already have a code?"}</h2>}
          <p className="pa-fine">
            {restoring
              ? "Sign in with your purchase code to restore access on this device. No second purchase, and the progress saved to your account comes back with it."
              : "Enter the code from your purchase email to unlock the full Passport on this device."}
          </p>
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
        {done && <p>{done}</p>}
      </div>
      {error && NEEDS_CODE_HELP.includes(error) && <LostCodeHelp short />}
      {done && (
        <p className="pa-fine">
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
        <p className="pa-fine">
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
  "Deleting your account copy removes your saved progress from our servers. Your purchase stays valid; you can sign in again with your purchase code.";
export const SIGNED_OUT_TEXT =
  "Signed out of this device. Your progress is still here. Sign back in anytime with your purchase code.";
export const CLEARED_TEXT =
  "Signed out and cleared this device. Nothing from this account is left in this browser.";

/** Shown on My Passport only when a signed-in session exists. Quietly absent for the free passport. */
export function AccountPanel() {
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
  if (!ent.signedIn && !outMsg && !failed) return null;
  if (!ent.signedIn)
    return (
      <SettingGroup title="Full Passport account" labelId="acct-h">
        {failed ? (
          <SettingRow
            title={SIGNOUT_FAILED_TEXT}
            note={
              failed.cleared
                ? "This device's saved data is cleared, but your sign-in on our server is still active until this works."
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
            <SettingRow title={outMsg}>
              <AppLink to="/restore-access" className="pp-btn pp-btn-secondary">
                Sign in
              </AppLink>
            </SettingRow>
          </>
        )}
      </SettingGroup>
    );
  /** Calls the API; if the token went stale, fetches a fresh one and tries once more. */
  async function withCsrf<T>(run: (csrf: string) => Promise<T | null | false>): Promise<T | null> {
    const first = await run(ent.csrf);
    if (first) return first;
    const csrf = await refreshCsrf();
    if (!csrf || csrf === ent.csrf) return null;
    return (await run(csrf)) || null;
  }
  return (
    <SettingGroup title="Full Passport account" labelId="acct-h">
      {failed && !failed.cleared && ent.signedIn && (
        <SettingRow
          title={SIGNOUT_FAILED_TEXT}
          note="You are still signed in on this device. Nothing was changed."
        >
          {retryButton}
        </SettingRow>
      )}
      <SettingRow
        title={`Access: ${ent.status === "entitled" ? "active" : "not active"}`}
        note={`This device stays signed in for ${SESSION_LENGTH_TEXT}, or until you sign out of it. To use the Passport on another device, sign in there with your purchase code.`}
      />
      <SettingRow
        title="Account copy"
        note="The progress we keep in your account, as a file. It is separate from the file you get from Download my data."
      >
        <button
          type="button"
          className="pp-btn pp-btn-ghost"
          onClick={async () => {
            const text = await withCsrf(exportAccount);
            if (text === null) {
              setMsg("Couldn't download your account data. Please try again.");
              return;
            }
            downloadBlob(
              new Blob([text], { type: "application/json" }),
              "paw-and-passage-account.json",
            );
            setMsg("Account data downloaded.");
          }}
        >
          Download account copy
        </button>
      </SettingRow>
      <SettingRow
        title="Sign out of this device"
        note="Signing out ends this device's session; other devices you've signed in on stay signed in."
      >
        {!askSignOut ? (
          <button type="button" className="pp-btn pp-btn-ghost" onClick={() => setAskSignOut(true)}>
            Sign out of this device
          </button>
        ) : (
          <>
            <p className="ed-meta" id="signout-note">
              Your progress stays on this device. This hides the premium adventures here until you
              sign in again. Sign back in anytime with your purchase code.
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
        title="Sign out and clear this device"
        note="For shared or borrowed devices. Signs out and removes your saved progress from this browser."
      >
        {!askClear ? (
          <button type="button" className="pp-btn pp-btn-ghost" onClick={() => setAskClear(true)}>
            Sign out and clear this device
          </button>
        ) : (
          <>
            <p className="ed-meta" id="clear-note">
              This signs this device out and removes from this browser your dog's names and profile,
              saved adventures, lists and completed adventures, memories, planned adventures,
              packing lists, the progress stamps and the notification subscription. It cannot be
              undone on this device. Your account copy is not deleted (use "Delete account copy" for
              that), and other devices stay signed in. Sign in with your purchase code and your
              synced progress comes back. Photos and keepsake files you downloaded are not part of
              this, and are not stored by us.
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
      <SettingRow
        title="Delete account copy"
        note="Removes your saved progress from our servers and signs this device out. Progress on this device stays."
      >
        {!askDelete ? (
          <button type="button" className="pp-btn pp-btn-ghost" onClick={() => setAskDelete(true)}>
            Delete account copy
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
                    setMsg("Your account copy was deleted. Progress on this device is untouched.");
                  } else setMsg("Couldn't delete it right now. Please try again.");
                }}
              >
                Yes, delete the account copy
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
      {msg && (
        <p role="status" className="ed-meta">
          {msg}
        </p>
      )}
    </SettingGroup>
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
