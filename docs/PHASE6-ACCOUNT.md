# Phase 6 account session contract (sign-out, account switch, restore, pending changes)

Owner rule (binding): the Passport is a persistent customer ACCOUNT record. The server copy (Netlify Blobs customer store, `/api/progress`) is authoritative for the dog profile (name, life stage, interests, motivators, comfort, suitability), saved/favourite/completed adventures, repeats, written memories, stamps and milestones (derived), feedback and history. Browser storage is a cache, an offline buffer, pending sync, and anonymous pre-purchase continuity. Sign-out, expiry, a browser change and switching accounts are never deletion. Only `/api/account/delete` removes server data.

Verification status: EVERYTHING below is verified with local mocks only (real request handler over an in-memory KV and the test provider, jsdom, one in-memory Storage per simulated browser context): `src/test/account-two-accounts.test.ts`, `account-milestone.test.ts`, `account-wording.test.ts`. Nothing was run against real Netlify Blobs, a real browser, Resend or Gumroad.

## 1. Audit (evidence)

| Question | Answer |
|---|---|
| Does sign-out/switch keep synced server data? | Yes. `/api/session/signout` only writes a revocation marker; `purgeScope` / `leaveAccount` remove localStorage keys only (`src/passport/isolation/purge.ts`). No server delete exists outside `/api/account/delete`. |
| Does purge affect only local cache? | Yes (localStorage `pp.<tag>.*`, legacy unscoped keys, sessionStorage, in-memory stores, object URLs, `pp-*` Cache API). |
| Does cross-device restore work? | Yes for everything in the Save. A clean context signing in pulls `/api/progress` (`SyncController.start` -> `pull` -> `mergeRemote`). Tested: clean browser, cleared storage, device previously used by another customer. |
| GAP 1 (fixed): the v2 profile (life stage, interests, motivators, comfort, suitability) was device-local | `profile-store` kept it only in `pp.<tag>.profile.v2` and nothing mirrored it into `save.profileV2`, so it did NOT reach the server and was lost on a clean device. Now mirrored both ways by `src/passport/profile-bridge.ts` (called from `local-store.getWireSave` / `mergeRemote`). |
| GAP 2 (fixed): sign-out without a sync attempt | `SettingsV2.signOut` ended the server session first, then `stopSync()`, then purged. Unsynced work (flag set) was only handled by a "wait / discard" dialog and the session was already gone. |
| GAP 3 (fixed): the unsynced flag was erased on reload and on expiry | `SyncController.start()` reported `dirty=false` (clearing the persisted flag) before the first pull, and `stop()` (also called on 401 expiry) set `dirty=false`. After an offline reload or an expiry, a later sign-out or account switch purged real pending work silently. |
| GAP 4 (fixed): parking then another account silently purged pending work | `enterAccount(B)` purged parked A completely. Now only A's cache is purged; A's unsynced Save is HELD isolated (see 3). |
| Offline memory creation | Was safe while the page stayed open; unsafe through GAP 3. Now safe. |

## 2. Orchestration API: `src/passport/account-session.ts`

`new AccountSessionFlow(deps)` (real wiring: `await liveAccountSessionDeps()`). `getState()` / `subscribe()` drive the screen. `mode` is `"sign_out"` or `"switch"` (call `start("switch")` BEFORE asking for another account's code, so the old account can still sync).

Sequence: `start()` -> `syncing` -> sync result `saved | nothing_pending | failed` -> if failed: state `unsaved` and STOP. Otherwise `ending_session` (server sign-out, CSRF refresh once) -> stop sync, `clearEntitlement()`, `leaveAccount` purge -> `signed_out`.

States: `idle`, `syncing`, `ending_session`, `unsaved { reason: offline|error|session_ended|inactive, line, detail, unsavedMemories, actions }`, `server_signout_failed` (still signed in, nothing purged), `cancelled`, `signed_out { saved, discarded, lines }`.

On `unsaved` render `line` = "Some recent changes haven't been saved yet." and these actions: `retry()`, `cancel()` (stay signed in, changes kept), `exportUnsaved()` (returns `{filename, mimeType, json, text, count}` of written memories the server has not confirmed; offer a download; shown only when `count > 0`), and `discardAndSignOut()` ONLY after showing `discardConsequence(unsavedMemories)` and an explicit confirm control. Never show a success line on `unsaved`. Discard removes the account's unsaved changes from this browser and cannot be undone; the saved Passport on the server is untouched.

On `signed_out` with `saved: true` show `lines` = [SAVED_LINE, CROSS_DEVICE_LINE]. With `discarded: true` show its two plain lines (no reassurance). `CROSS_DEVICE_LINE` ("Sign in on another device to pick up where you left off.") is enabled because the tests verify a clean context restores everything.

Exported lines: `SAVED_LINE`, `CROSS_DEVICE_LINE`, `UNSAVED_LINE`, `PHOTO_LINE` (= `MEMORIES_SYNC_LINE`, unchanged). `expiryNotice(hadPending)` is the sentence for a session that ended on its own. Retired everywhere: the old device-only progress sentence (`premium-client.RETRY_SIGNED_OUT_TEXT` now reads "You are signed out. Sign in again to see your Passport.").

## 3. Parking, switching, quarantine (`src/passport/isolation`)

- Expiry (401) parks the account: private content hides, in-flight work stops, the unsynced flag and the Save stay. The same account signing in again re-reads the server (sync always pulls on start; the parked cache is only an optimisation, shown only after the server confirmed the owner) and uploads anything pending.
- Another account entering: A's cache is purged EXCEPT, when A has unsynced work, the Save + unsynced flag + profile mirror (`PENDING_KEEP_SUFFIXES`), which stay in A's own `pp.<A>.` namespace. B cannot read them (`canRender` + scoped keys), they are never uploaded under B (outbox/uploadAllowed + per-account scope), and they resume when A signs in. `quarantinedTags()` lists held accounts (tags only); `discardQuarantine(tag?)` is the explicit removal; "Clear this device" (`clearThisDevice`) removes them too, "Start fresh" (`startFreshForNewCustomer`) does not. Say plainly if you mention it: "Unsaved changes from an earlier sign-in are held on this device until that account signs in again or you clear this device." Do not describe them as recoverable by anyone else.
- `SyncController.stop()` no longer forgets pending work; `start()` seeds `dirty` from the persisted flag (`getUnsynced`, wired in `useSync`); `syncNow()` returns the outcome; edits that do not notify (the v2 profile) are caught by comparing with the last server-confirmed Save (`refreshDirty`).

## 4. UI wiring required (not done here: UI files belong to W5b)

1. Replace the body of `SettingsV2.signOut` / `AccessForms` sign-out with `AccountSessionFlow` (do not call `signOutRequest` first; the flow does it AFTER the sync attempt). Use `setSignOutPending("signout")` when the state is `server_signout_failed` if you want the existing Retry notice.
2. Call `touchProfile()` (from `passport/local-store`) after `profile-store.writeProfile` so a profile edit syncs at once (it is also caught at sign-out, tab hide and the next sync).
3. Remove the retired sentence from `src/components/passport/AccessForms.tsx` (line ~328), `src/routes/privacy.tsx`, `src/components/v2/SettingsV2.tsx` (if still present), and `src/components/shell/nav-items.ts` note; then empty `UI_PENDING` in `src/test/account-wording.test.ts` and update `premium-client.test.tsx` line ~448. The "Wait for sync" dialog in `SettingsV2` and its "discard unsynced" button are superseded by the flow.
4. Settings "Delete data on this device" (`clearLocal`) can discard unsynced work: show `discardConsequence` and run `AccountSessionFlow.start()` semantics first, or only offer it after a `saved/nothing_pending` result.
5. Show `PHOTO_LINE` exactly where it is; the milestone 40 badge stays text-only: use `milestoneDisplay(40)` from `src/passport/milestone-assets.ts` (`textOnly: true`, `badgeSrc: null`) until art exists (set `art` and `assetPending: false` in `MILESTONE_ART`).
6. `pp.resume.v2` (UI key) is unclassified in `device-owner.ts`; `shared-device.test.tsx` fails on it until the UI owner classifies it.

## 5. Mocked versus real

Mocked: storage (in-memory), KV (MemoryKV; no real Blobs CAS), provider, network faults (`net.offline`, forced statuses), jsdom. Real code under test: request handler, sessions, CSRF, merge, SyncController, local-store, isolation, profile bridge. Not verified: real Blobs behaviour under concurrency, real multi-tab bus, bfcache, real devices, cookie behaviour in real browsers, `keepalive` flush on pagehide.
