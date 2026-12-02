// Sign-out and account switch, orchestrated honestly (docs/PHASE6-ACCOUNT.md). Framework-light: no React, no router; the screens drive
// it and render `state`. The server copy of the Passport (Netlify Blobs customer store, via /api/progress) is the authoritative record;
// browser storage is a cache. Order, always:
//   1. try to sync pending changes (result: saved | nothing_pending | failed)
//   2. failed -> STOP and tell the truth ("Some recent changes haven't been saved yet."): retry, cancel (stay signed in, keep the
//      changes), export the unsaved written memories, or - only on an explicit choice - discard them with an accurate consequence
//   3. only then end the server session, clear authenticated app state and purge this account's local cache
// Nothing here deletes the server Passport. Account deletion is a different, intentional action (/api/account/delete).
import type { Save } from "./progress";
import { liveEntries } from "./save-v3/journal";
import type { SaveV3 } from "./save-v3/types";
import type { SyncFailure, SyncOutcome } from "./sync";

export const SAVED_LINE =
  "Your adventures, stamps and written memories are saved to your Passport.";
/** Shown only because tests/account-*.test.ts verify a clean browser context gets the whole Passport back from the server. */
export const CROSS_DEVICE_LINE = "Sign in on another device to pick up where you left off.";
export const UNSAVED_LINE = "Some recent changes haven't been saved yet.";
export const PHOTO_LINE = "Written memories sync. Download your photo keepsakes to keep them.";

export type Mode = "sign_out" | "switch";
export type UnsavedAction = "retry" | "cancel" | "export" | "discard";
export type SessionFlowState =
  | { kind: "idle" }
  | { kind: "syncing"; mode: Mode }
  | { kind: "ending_session"; mode: Mode }
  | {
      kind: "unsaved";
      mode: Mode;
      reason: SyncFailure;
      line: string; // UNSAVED_LINE, never a success reassurance
      detail: string;
      unsavedMemories: number;
      actions: readonly UnsavedAction[];
    }
  | { kind: "server_signout_failed"; mode: Mode; line: string } // sync is fine but the server did not record the sign-out: still signed in
  | { kind: "cancelled"; line: string } // stayed signed in (or the session had ended) with the changes kept
  | { kind: "signed_out"; mode: Mode; saved: boolean; discarded: boolean; lines: string[] };

export interface AccountSessionDeps {
  syncNow(): Promise<SyncOutcome>;
  lastFailure(): SyncFailure | null;
  /** The persisted "this account has unsynced work" flag (survives reloads). */
  hasUnsynced(): boolean;
  /** Local Save as it goes on the wire, and the newest Save the server confirmed (null = never confirmed in this run). */
  getLocal(): Save;
  getConfirmed(): Save | null;
  /** Asks the server to end THIS device's session (CSRF refresh once). true = recorded or already gone. */
  endServerSession(): Promise<boolean>;
  stopSync(): void;
  /** Clears the authenticated in-memory app state (premium library, entitlement flag). */
  clearAuth(): void;
  /** Purges this account's local cache. `discard` is true only after a sync result of saved/nothing_pending or an explicit discard. */
  leave(discard: boolean): void;
  now?(): number;
}

export type UnsavedExport = {
  filename: string;
  mimeType: string;
  json: string;
  text: string;
  count: number;
};

/** Written memories that the server has not confirmed (everything local when nothing was ever confirmed in this run). */
export function exportUnsavedMemories(
  local: Save,
  confirmed: Save | null,
  now: number = Date.now(),
): UnsavedExport {
  const rows = new Map<string, { adventure: string; text: string; writtenAt: number }>();
  const conf = confirmed as unknown as Partial<SaveV3> | null;
  const confirmedTexts = new Set<string>();
  for (const [adv, m] of Object.entries(conf?.memories ?? {}))
    confirmedTexts.add(`${adv}\u0000${m.text}`);
  for (const e of liveEntries((conf?.journal ?? {}) as SaveV3["journal"]))
    if (e.kind === "memory") confirmedTexts.add(`${e.adventure}\u0000${e.text}`);
  const consider = (adv: string, text: string, at: number) => {
    const t = text.trim();
    if (!t || confirmedTexts.has(`${adv}\u0000${t}`)) return;
    rows.set(`${adv}\u0000${t}`, { adventure: adv, text: t, writtenAt: at });
  };
  for (const [adv, m] of Object.entries(local.memories ?? {})) consider(adv, m.text, m.at);
  const lj = (local as unknown as Partial<SaveV3>).journal;
  if (lj)
    for (const e of liveEntries(lj))
      if (e.kind === "memory") consider(e.adventure, e.text, e.edited);
  const list = [...rows.values()].sort((a, b) => a.writtenAt - b.writtenAt);
  const iso = (t: number) => new Date(t).toISOString();
  const json = JSON.stringify(
    {
      kind: "paws-passage-unsaved-memories",
      exportedAt: iso(now),
      note: "Written memories that were not yet saved to the Passport when this file was made.",
      memories: list.map((r) => ({
        adventure: r.adventure,
        text: r.text,
        writtenAt: iso(r.writtenAt),
      })),
    },
    null,
    2,
  );
  const text =
    `Unsaved written memories (${iso(now)})\n\n` +
    (list.length
      ? list.map((r) => `${iso(r.writtenAt)}  [${r.adventure}]\n${r.text}`).join("\n\n")
      : "None.") +
    "\n";
  return {
    filename: "paws-passage-unsaved-memories.json",
    mimeType: "application/json",
    json,
    text,
    count: list.length,
  };
}

export function discardConsequence(unsavedMemories: number): string {
  const what =
    unsavedMemories > 0
      ? `${unsavedMemories} written ${unsavedMemories === 1 ? "memory" : "memories"} and other recent changes`
      : "recent changes";
  return `If you sign out without saving, ${what} made since your last save will be removed from this browser and cannot be recovered. Everything already saved to your Passport stays there.`;
}

/** What to say when a session ended on its own (expiry, revoked) while changes were pending. Never a success line. */
export function expiryNotice(hadPending: boolean): string {
  return hadPending
    ? `You've been signed out. ${UNSAVED_LINE} They are kept on this browser for your account: sign in again to save them.`
    : "You've been signed out. Sign in again to see your Passport.";
}

export class AccountSessionFlow {
  private s: SessionFlowState = { kind: "idle" };
  private busy = false;
  private listeners = new Set<() => void>();
  constructor(private d: AccountSessionDeps) {}
  getState = (): SessionFlowState => this.s;
  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  private set(s: SessionFlowState) {
    this.s = s;
    this.listeners.forEach((l) => l());
  }

  /** Begin sign-out (or the sign-out half of an account switch). Safe to call twice: the second call is ignored while one runs. */
  async start(mode: Mode = "sign_out"): Promise<SessionFlowState> {
    if (this.busy) return this.s;
    this.busy = true;
    try {
      return await this.attempt(mode, false);
    } finally {
      this.busy = false;
    }
  }
  /** "Try again" on the unsaved screen: sync once more, then continue only if it worked. */
  async retry(): Promise<SessionFlowState> {
    const cur = this.s;
    if (this.busy || (cur.kind !== "unsaved" && cur.kind !== "server_signout_failed"))
      return this.s;
    this.busy = true;
    try {
      return await this.attempt(cur.mode, false);
    } finally {
      this.busy = false;
    }
  }
  /** "Stay signed in": nothing is purged, nothing is ended; the pending changes stay and sync resumes as normal. */
  cancel(): SessionFlowState {
    const cur = this.s;
    if (cur.kind === "unsaved" || cur.kind === "server_signout_failed") {
      this.set({
        kind: "cancelled",
        line:
          cur.kind === "unsaved" && cur.reason === "session_ended"
            ? `${UNSAVED_LINE} They are kept on this browser for your account. Sign in again to save them.`
            : `You are still signed in. ${UNSAVED_LINE} They are kept here and will be saved when you are back online.`,
      });
    }
    return this.s;
  }
  /** Written memories not yet saved, for the customer to keep. Available on the unsaved screen (and any time before purge). */
  exportUnsaved(): UnsavedExport {
    return exportUnsavedMemories(
      this.d.getLocal(),
      this.d.getConfirmed(),
      this.d.now?.() ?? Date.now(),
    );
  }
  /** The customer explicitly chose to proceed without saving. Only valid from the unsaved screen. */
  async discardAndSignOut(): Promise<SessionFlowState> {
    const cur = this.s;
    if (this.busy || cur.kind !== "unsaved") return this.s;
    this.busy = true;
    try {
      return await this.finish(cur.mode, { saved: false, discarded: true });
    } finally {
      this.busy = false;
    }
  }

  private async attempt(mode: Mode, _again: boolean): Promise<SessionFlowState> {
    void _again;
    this.set({ kind: "syncing", mode });
    let outcome: SyncOutcome;
    try {
      outcome = await this.d.syncNow();
    } catch {
      outcome = "failed";
    }
    // A persisted unsynced flag with nothing running to send it (reload while offline, expired session) is still unsaved work.
    if (outcome !== "saved" && this.d.hasUnsynced()) outcome = "failed";
    if (outcome === "failed") {
      const unsavedMemories = this.exportUnsaved().count;
      return this.setReturn({
        kind: "unsaved",
        mode,
        reason: this.d.lastFailure() ?? "error",
        line: UNSAVED_LINE,
        detail:
          this.d.lastFailure() === "session_ended"
            ? "Your sign-in has ended, so they cannot be sent right now."
            : "We could not reach your Passport. Check your connection and try again.",
        unsavedMemories,
        actions:
          unsavedMemories > 0
            ? ["retry", "cancel", "export", "discard"]
            : ["retry", "cancel", "discard"],
      });
    }
    return this.finish(mode, { saved: true, discarded: false });
  }

  private setReturn(s: SessionFlowState): SessionFlowState {
    this.set(s);
    return s;
  }

  private async finish(
    mode: Mode,
    how: { saved: boolean; discarded: boolean },
  ): Promise<SessionFlowState> {
    this.set({ kind: "ending_session", mode });
    let ended = false;
    try {
      ended = await this.d.endServerSession();
    } catch {
      ended = false;
    }
    if (!ended)
      // The server did not record it: the session may still be valid. Nothing is purged and nothing is claimed.
      return this.setReturn({
        kind: "server_signout_failed",
        mode,
        line: "We could not finish signing you out. You are still signed in. Please try again.",
      });
    this.d.stopSync();
    this.d.clearAuth();
    this.d.leave(true); // safe: synced, or an explicit discard
    return this.setReturn({
      kind: "signed_out",
      mode,
      saved: how.saved,
      discarded: how.discarded,
      lines: how.discarded
        ? [
            "You are signed out.",
            "The changes that had not been saved were removed from this browser.",
          ]
        : [SAVED_LINE, CROSS_DEVICE_LINE],
    });
  }
}

/** The real wiring (browser app). Tests inject fakes instead; this is verified only through the app's own tests, not a live provider. */
export async function liveAccountSessionDeps(): Promise<AccountSessionDeps> {
  const [{ getSyncController, stopSync }, store, client, api, iso] = await Promise.all([
    import("./useSync"),
    import("./local-store"),
    import("./premium-client"),
    import("@/lib/passport-api"),
    import("./isolation"),
  ]);
  const c = getSyncController();
  return {
    syncNow: () => c.syncNow(),
    lastFailure: () => c.lastFailure,
    hasUnsynced: () => iso.hasUnsynced(),
    getLocal: () => store.getWireSave(),
    getConfirmed: () => c.getConfirmed(),
    endServerSession: async () => {
      let r = await api.signOutRequest(client.getEntitlement().csrf);
      if (!r.ok) {
        const csrf = await client.refreshCsrf();
        if (csrf) r = await api.signOutRequest(csrf);
      }
      return r.ok;
    },
    stopSync,
    clearAuth: () => client.clearEntitlement(),
    leave: (discard) => void iso.leaveAccount({ discardUnsynced: discard }),
  };
}
