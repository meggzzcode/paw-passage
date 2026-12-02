// Settings, sign-out and account error states for the approved My Passport (design specification 6.17). Plain language, no technical
// codes, a support route on every state. Sign-out is honest about unsynced work: when any exists the owner chooses to wait for sync or
// to sign out and discard it (it is never kept for, or handed to, another account). Account-scoped storage and request epochs are
// the ones in src/passport/isolation; the server session is ended first and the screen only changes once the server confirmed.
import { useEffect, useState, useSyncExternalStore } from "react";
import { AppLink } from "@/components/shell/AppLink";
import { SyncStatus } from "@/components/passport/SyncStatus";
import { P2Button } from "@/components/ui/v2/Button";
import { P2Notice } from "@/components/ui/v2/Notice";
import { clearLocal, exportJson, importJson } from "@/passport/local-store";
import { downloadBlob } from "@/passport/keepsake/download";
import { hasUnsynced, subscribeScope } from "@/passport/isolation";
import {
  AccountSessionFlow,
  PHOTO_LINE,
  discardConsequence,
  liveAccountSessionDeps,
  type SessionFlowState,
} from "@/passport/account-session";
import { SIGNOUT_FAILED_TEXT, setSignOutPending } from "@/passport/premium-client";
import { useEntitlement } from "@/passport/useEntitlement";
import { Dialog, Status } from "./shared";

export type AccountIssue = "none" | "paused" | "revoked" | "offline";

export function accountIssue(
  status: string,
  message: string | null,
): { kind: AccountIssue; text: string } {
  if (status === "revoked")
    return {
      kind: "revoked",
      text:
        message ??
        "Your full Passport access is no longer active. Your progress is saved and nothing was deleted.",
    };
  if (status === "offline")
    return {
      kind: "offline",
      text: "We're having a little trouble reaching your Passport. Nothing has been deleted.",
    };
  return { kind: "none", text: "" };
}

export function SettingsV2() {
  const ent = useEntitlement();
  const [dlg, setDlg] = useState<null | "out" | "wipe">(null);
  const [msg, setMsg] = useState("");
  const [flow, setFlow] = useState<AccountSessionFlow | null>(null);
  const [fs, setFs] = useState<SessionFlowState>({ kind: "idle" });
  const unsynced = useSyncExternalStore(
    subscribeScope,
    () => hasUnsynced(),
    () => false,
  );
  const issue = accountIssue(ent.status, ent.message);

  useEffect(() => {
    if (!flow) return;
    setFs(flow.getState());
    return flow.subscribe(() => setFs(flow.getState()));
  }, [flow]);
  useEffect(() => {
    if (fs.kind === "server_signout_failed") setSignOutPending("signout"); // a reload must not quietly use the still-valid session
    if (fs.kind === "signed_out") {
      setDlg(null);
      setMsg(fs.lines.join(" "));
    }
    if (fs.kind === "cancelled") setDlg(null);
  }, [fs]);

  /** Sign-out: the flow syncs first, then ends the session and purges. It says "saved" only after a successful sync. */
  async function openSignOut() {
    setDlg("out");
    const f = flow ?? new AccountSessionFlow(await liveAccountSessionDeps());
    setFlow(f);
    await f.start("sign_out");
  }
  function exportUnsaved() {
    const x = flow?.exportUnsaved();
    if (!x) return;
    downloadBlob(new Blob([x.json], { type: x.mimeType }), x.filename);
    setMsg("Written memories downloaded. Keep the file somewhere safe.");
  }

  return (
    <section className="p2-panel p2-settings" id="acct-h" aria-labelledby="set-h">
      <h2 id="set-h">Account and settings</h2>
      {issue.kind !== "none" && (
        <P2Notice kind="caution">
          <p>{issue.text}</p>
          <p>
            <AppLink to="/contact" className="p2-link">
              Contact support
            </AppLink>
          </p>
        </P2Notice>
      )}
      {fs.kind === "server_signout_failed" && (
        <P2Notice kind="error">
          <p>{SIGNOUT_FAILED_TEXT}</p>
        </P2Notice>
      )}
      <SyncStatus />
      <p className="p2-meta">
        {PHOTO_LINE} Photos are processed on your device and are never uploaded.
      </p>
      <ul className="p2-settings-list">
        <li>
          <div>
            <b>Back up my Passport</b>
            <p className="p2-meta">
              A file with your profile, completed and saved adventures and memories, to keep safe or
              move to another device.
            </p>
          </div>
          <P2Button
            variant="secondary"
            onClick={() => {
              downloadBlob(
                new Blob([exportJson()], { type: "application/json" }),
                "paw-and-passage-progress.json",
              );
              setMsg("Backup downloaded. Keep the file somewhere safe.");
            }}
          >
            Back up my Passport
          </P2Button>
        </li>
        <li>
          <div>
            <b>Restore from backup</b>
            <p className="p2-meta">Merges a file you downloaded earlier with what is here.</p>
          </div>
          <label className="p2-btn p2-btn-secondary">
            Restore from backup
            <input
              type="file"
              accept="application/json"
              className="p2-sr"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const r = importJson(await f.text());
                setMsg(r.ok ? "Backup merged into this Passport." : r.error);
              }}
            />
          </label>
        </li>
        <li>
          <div>
            <b>Sign out of this device</b>
            <p className="p2-meta">Your Passport stays saved. Signing out never deletes it.</p>
          </div>
          <P2Button variant="secondary" onClick={() => void openSignOut()}>
            Sign out
          </P2Button>
        </li>
        <li>
          <div>
            <b>Clear this device</b>
            <p className="p2-meta">
              Removes your progress and memories from this browser only. Your synced Passport is not
              deleted.
              {unsynced &&
                " Some recent changes haven't been saved yet, so this is switched off until they are. Signing out shows your options."}
            </p>
          </div>
          <P2Button variant="secondary" disabled={unsynced} onClick={() => setDlg("wipe")}>
            Delete data on this device
          </P2Button>
        </li>
      </ul>

      <Dialog
        id="so"
        open={dlg === "out"}
        onClose={() => {
          if (fs.kind === "unsaved" || fs.kind === "server_signout_failed") flow?.cancel();
          setDlg(null);
        }}
        title="Sign out of this device?"
      >
        {fs.kind === "unsaved" ? (
          <>
            <p>
              <b>{fs.line}</b>
            </p>
            <p>{fs.detail}</p>
            <p>{discardConsequence(fs.unsavedMemories)}</p>
            <div className="p2-actions">
              <P2Button data-initial onClick={() => void flow?.retry()}>
                Retry
              </P2Button>
              <P2Button variant="secondary" onClick={() => flow?.cancel()}>
                Cancel sign-out
              </P2Button>
              <P2Button variant="secondary" onClick={exportUnsaved}>
                Export written memories
              </P2Button>
              <P2Button variant="secondary" onClick={() => void flow?.discardAndSignOut()}>
                Sign out and discard
              </P2Button>
            </div>
          </>
        ) : fs.kind === "server_signout_failed" ? (
          <>
            <p>
              <b>{fs.line}</b>
            </p>
            <div className="p2-actions">
              <P2Button data-initial onClick={() => void flow?.retry()}>
                Retry
              </P2Button>
              <P2Button variant="secondary" onClick={() => flow?.cancel()}>
                Stay signed in
              </P2Button>
            </div>
          </>
        ) : (
          <>
            <p role="status">Saving your latest changes first, then signing you out.</p>
            <div className="p2-actions">
              <P2Button data-initial variant="secondary" onClick={() => setDlg(null)}>
                Stay signed in
              </P2Button>
              <P2Button loading>Sign out</P2Button>
            </div>
          </>
        )}
      </Dialog>
      <Dialog
        id="wipe"
        open={dlg === "wipe"}
        onClose={() => setDlg(null)}
        title="Delete data on this device?"
      >
        <p>
          This removes your progress, memories and collections from this browser. It cannot be
          undone here. Your synced Passport is not deleted.
        </p>
        <div className="p2-actions">
          <P2Button data-initial variant="secondary" onClick={() => setDlg(null)}>
            Cancel
          </P2Button>
          <P2Button
            className="p2-danger"
            onClick={() => {
              clearLocal();
              setDlg(null);
              setMsg("Data removed from this device.");
            }}
          >
            Delete data on this device
          </P2Button>
        </div>
      </Dialog>
      <Status>{msg}</Status>
      {msg && <p className="p2-meta">{msg}</p>}
    </section>
  );
}
