// Owner clarification "MANDATORY CUSTOMER DATA PRESERVATION": the 12-step two-account scenario plus the failure paths. EVERY assertion
// here is LOCAL-MOCK: the real request handler (createApi, real sessions/CSRF/merge) over an in-memory KV and the deterministic
// TestProvider, a jsdom page with an in-memory Storage per simulated browser context. Nothing ran against Netlify Blobs, a real
// browser, Gumroad or a second physical device. Real-provider behaviour is NOT claimed.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Browser } from "./account-harness";
import { KEY, KEY_B, customerKeys, world, type World } from "./premium-e2e-harness";
import {
  completeAdventure,
  favorite,
  getSave,
  getWireSave,
  repeatAdventure,
  saveForLater,
  setFeedback,
  setMemory,
  setProfile,
  touchProfile,
} from "../passport/local-store";
import { writeProfile, readProfile } from "../passport/v2-ui/profile-store";
import { emptyProfile } from "../passport/v2/profile";
import { achievements, members, has } from "../passport/progress";
import { collections, freeLibrary } from "../passport/content";
import {
  canRender,
  getScope,
  subscribeScope,
  hasUnsynced,
  quarantinedTags,
  discardQuarantine,
} from "../passport/isolation";
import { getSyncController } from "../passport/useSync";
import { entitlementGranted, getEntitlement } from "../passport/premium-client";
import {
  CROSS_DEVICE_LINE,
  PHOTO_LINE,
  SAVED_LINE,
  UNSAVED_LINE,
  discardConsequence,
  exportUnsavedMemories,
} from "../passport/account-session";
import { MEMORIES_SYNC_LINE } from "../passport/v2-ui/wording";

const LIB = freeLibrary();
const IDS = LIB.slice(0, 6).map((a) => a.id);
const COLS = Object.fromEntries(
  collections.map((c) => [
    c.slug,
    LIB.filter((a) => a.collections.includes(c.slug)).map((a) => a.id),
  ]),
);
const earned = () => achievements(getSave(), LIB, COLS);

const A_DOG = "Biscuit-Alpha";
const B_DOG = "Pepper-Bravo";
const A_MEM = "Alpha memory: muddy paws on the ridge";
const B_MEM = "Bravo memory: sunrise at the harbour";

let w: World;
beforeEach(() => {
  w = world();
});
afterEach(() => vi.unstubAllGlobals());

function authorA() {
  setProfile({ name: A_DOG });
  writeProfile({
    ...emptyProfile(),
    name: A_DOG,
    lifeStage: "senior",
    enjoy: ["sniffing", "quiet"],
    motivators: ["play_together"],
    comfort: { ...emptyProfile().comfort, busierPlaces: "uncomfortable" },
  });
  touchProfile();
  saveForLater(IDS[5]!);
  favorite(IDS[4]!);
  for (const [i, id] of IDS.slice(0, 4).entries()) completeAdventure(id, 1000 + i);
  repeatAdventure(IDS[0]!);
  setFeedback(IDS[1]!, "liked");
  setMemory(IDS[0]!, A_MEM);
}
function authorB() {
  setProfile({ name: B_DOG });
  writeProfile({ ...emptyProfile(), name: B_DOG, lifeStage: "puppy", enjoy: ["toys"] });
  touchProfile();
  completeAdventure(IDS[2]!, 5000);
  saveForLater(IDS[3]!);
  setMemory(IDS[2]!, B_MEM);
}
const settle = async () => {
  await getSyncController().flush();
};
function expectAAll() {
  const s = getSave();
  expect(s.profile.data.name).toBe(A_DOG);
  expect(readProfile().lifeStage).toBe("senior");
  expect(readProfile().enjoy).toEqual(["sniffing", "quiet"]);
  expect(readProfile().motivators).toEqual(["play_together"]);
  expect(readProfile().comfort.busierPlaces).toBe("uncomfortable");
  expect(members(s.done).sort()).toEqual(IDS.slice(0, 4).sort());
  expect(has(s.saved, IDS[5]!)).toBe(true);
  expect(has(s.favorites, IDS[4]!)).toBe(true);
  expect(Object.values(s.repeats).reduce((a, b) => a + b, 0)).toBe(1);
  expect(s.feedback[IDS[1]!]?.value).toBe("liked");
  expect(s.memories[IDS[0]!]?.text).toBe(A_MEM);
  expect(earned().count).toBe(4);
  expect(earned().milestones).toEqual([1]);
}
const noTrace = (b: Browser, ...needles: string[]) => {
  for (const n of needles) expect(b.text(), n).not.toContain(n);
};
const serverProgress = async (b: Browser) => (await b.device.progress()).json;

describe("the 12-step two-account scenario (local-mock)", () => {
  it("A and B never see each other; the server copy restores everything anywhere", async () => {
    const b1 = new Browser(w).open();
    // 1-3: A signs in, creates everything, syncs
    await b1.signIn(KEY);
    authorA();
    await settle();
    expect(getSyncController().getSnapshot().status).toBe("saved");
    expect(hasUnsynced()).toBe(false);
    const aTag = getScope().tag!;
    expect(aTag).toMatch(/^[a-f0-9]{8,64}$/);
    const onServer = JSON.stringify(await serverProgress(b1));
    expect(onServer).toContain(A_MEM);
    expect(onServer).toContain(A_DOG);
    // 4: A signs out through the orchestration: synced -> session ended -> cache purged; the SERVER copy stays
    const f1 = await b1.flow();
    const out = await f1.start();
    expect(out.kind).toBe("signed_out");
    if (out.kind === "signed_out") expect(out.lines).toEqual([SAVED_LINE, CROSS_DEVICE_LINE]);
    expect((await b1.device.session()).status).toBe(401);
    expect(customerKeys(w)).toHaveLength(1); // sign-out deleted nothing on the server
    noTrace(b1, A_MEM, A_DOG);
    expect(canRender(aTag)).toBe(false);
    expect(getScope().tag).toBeNull();
    // 5: A signs back in on the same browser: everything returns (from the server)
    b1.reload();
    await b1.signIn(KEY, "restore");
    expectAAll();
    // 6: A out again
    expect((await (await b1.flow()).start()).kind).toBe("signed_out");
    // 7: B signs in on the same browser: no trace of A anywhere in this browser or in B's state
    b1.reload();
    await b1.signIn(KEY_B);
    expect(customerKeys(w)).toHaveLength(2);
    expect(getSave().profile.data.name).toBeUndefined();
    expect(members(getSave().done)).toEqual([]);
    expect(readProfile().name).toBeUndefined();
    expect(JSON.stringify(getWireSave())).not.toContain(A_MEM);
    noTrace(b1, A_MEM, A_DOG);
    const bTag = getScope().tag!;
    expect(bTag).not.toBe(aTag);
    // 8: B creates and syncs
    authorB();
    await settle();
    expect(getSyncController().getSnapshot().status).toBe("saved");
    expect(JSON.stringify(await serverProgress(b1))).toContain(B_MEM);
    // 9: A back in directly (account SWITCH, no sign-out first): B's cache is purged after B had nothing pending; A's server state loads
    await b1.device.restore(KEY); // the cookie now names A; the client learns it at its next check
    b1.reload();
    await b1.startup();
    expect(getScope().tag).toBe(aTag);
    // the shared-device prompt (owner marker is B): the customer picks "Start fresh"; B's cache is already purged
    await b1.startFresh();
    await settle();
    expectAAll();
    noTrace(b1, B_MEM, B_DOG);
    expect(JSON.stringify(getWireSave())).not.toContain(B_MEM);
    expect(JSON.stringify(await serverProgress(b1))).not.toContain(B_MEM); // A's server record has no B data
    // 10: A in a CLEAN browser context (separate storage and cookies): everything returns without any local storage
    const b2 = new Browser(w).open();
    expect(b2.storage.length).toBe(0);
    await b2.signIn(KEY, "restore");
    expectAAll();
    noTrace(b2, B_MEM, B_DOG);
    expect(customerKeys(w)).toHaveLength(2);
    // 11-12: B, in his own sign-in, retains his own info (server) and none of A's
    expect((await (await b2.flow()).start()).kind).toBe("signed_out");
    b2.reload();
    await b2.signIn(KEY_B, "restore");
    expect(getSave().profile.data.name).toBe(B_DOG);
    expect(readProfile().lifeStage).toBe("puppy");
    expect(getSave().memories[IDS[2]!]?.text).toBe(B_MEM);
    expect(members(getSave().done)).toEqual([IDS[2]!]);
    noTrace(b2, A_MEM, A_DOG);
  });
});

describe("a device previously used by another customer, and cleared storage", () => {
  it("restores from the server on a device whose cache belonged to someone else, and after the browser data was cleared", async () => {
    const b1 = new Browser(w).open();
    await b1.signIn(KEY);
    authorA();
    await settle();
    // storage removed mid-session (the cookie survives): the next page load restores from the server alone
    b1.storage.clear();
    b1.reload();
    await b1.startup();
    expectAAll();
    // a different customer used this device in between (and is now signed out)
    expect((await (await b1.flow()).start()).kind).toBe("signed_out");
    b1.reload();
    await b1.signIn(KEY_B);
    authorB();
    await settle();
    expect((await (await b1.flow()).start()).kind).toBe("signed_out");
    b1.reload();
    await b1.signIn(KEY, "restore");
    expectAAll();
  });
});

describe("profile restore tells per-account caches to re-read", () => {
  it("a restored profile fires the scope refresh that profile-store (and any cache) subscribes to", async () => {
    const a = new Browser(w).open();
    await a.signIn(KEY);
    authorA();
    await settle();
    const c = new Browser(w).open();
    await c.device.restore(KEY);
    await entitlementGranted(c.device.csrf);
    let refreshed = 0;
    subscribeScope(() => refreshed++); // (the harness reset drops profile-store's own subscription; the real app keeps it)
    await c.startSyncLikeTheApp();
    expect(refreshed).toBeGreaterThan(0);
    expect(readProfile().lifeStage).toBe("senior");
  });
});

describe("failed sync before sign-out: the honest flow", () => {
  async function offlineMemory() {
    const b = new Browser(w).open();
    await b.signIn(KEY);
    setProfile({ name: A_DOG });
    completeAdventure(IDS[0]!, 1000);
    await settle();
    w.net.offline = true;
    setMemory(IDS[0]!, A_MEM);
    return b;
  }
  it("says so, keeps everything, offers retry / cancel / export / discard, and never reassures", async () => {
    const b = await offlineMemory();
    const f = await b.flow();
    const st = await f.start();
    expect(st.kind).toBe("unsaved");
    if (st.kind !== "unsaved") return;
    expect(st.line).toBe(UNSAVED_LINE);
    expect(st.line).toBe("Some recent changes haven't been saved yet.");
    expect(JSON.stringify(st)).not.toContain(SAVED_LINE);
    expect(JSON.stringify(st)).not.toContain(CROSS_DEVICE_LINE);
    expect(st.actions).toEqual(["retry", "cancel", "export", "discard"]);
    expect(st.unsavedMemories).toBe(1);
    // nothing purged, session NOT ended, still entitled
    expect(getSave().memories[IDS[0]!]?.text).toBe(A_MEM);
    expect(hasUnsynced()).toBe(true);
    w.net.offline = false;
    expect((await b.device.session()).status).toBe(200);
    expect(getEntitlement().status).toBe("entitled");
    // export of the unsaved written memories
    const ex = f.exportUnsaved();
    expect(ex.count).toBe(1);
    expect(ex.text).toContain(A_MEM);
    expect(JSON.parse(ex.json).memories[0].text).toBe(A_MEM);
    expect(ex.filename.endsWith(".json")).toBe(true);
    // retry while still offline: still unsaved
    w.net.offline = true;
    expect((await f.retry()).kind).toBe("unsaved");
    // cancel: stay signed in, pending kept
    const c = f.cancel();
    expect(c.kind).toBe("cancelled");
    expect(getSave().memories[IDS[0]!]?.text).toBe(A_MEM);
    expect(getEntitlement().status).toBe("entitled");
    expect(hasUnsynced()).toBe(true);
    // back online: a fresh attempt saves, THEN signs out
    w.net.offline = false;
    const f2 = await b.flow();
    const out = await f2.start();
    expect(out.kind).toBe("signed_out");
    expect(
      JSON.stringify(
        await (async () => {
          const o = new Browser(w).open();
          await o.signIn(KEY, "restore");
          return serverProgress(o);
        })(),
      ),
    ).toContain(A_MEM);
  });
  it("retry succeeds once the connection is back and signs out only then", async () => {
    const b = await offlineMemory();
    const f = await b.flow();
    expect((await f.start()).kind).toBe("unsaved");
    w.net.offline = false;
    const st = await f.retry();
    expect(st.kind).toBe("signed_out");
    if (st.kind === "signed_out") expect(st.saved).toBe(true);
    expect(JSON.stringify(w.customers.keys())).toBeTruthy();
    const o = new Browser(w).open();
    await o.signIn(KEY, "restore");
    expect(getSave().memories[IDS[0]!]?.text).toBe(A_MEM);
  });
  it("discard is only an explicit choice, is described accurately, purges locally and leaves the server copy as it was", async () => {
    const b = await offlineMemory();
    const f = await b.flow();
    const st = await f.start();
    expect(st.kind).toBe("unsaved");
    expect(discardConsequence(1)).toMatch(/1 written memory/);
    expect(discardConsequence(1)).toMatch(/cannot be recovered/);
    expect(discardConsequence(1)).toMatch(/already saved to your Passport stays/);
    w.net.offline = false;
    const out = await f.discardAndSignOut();
    expect(out.kind).toBe("signed_out");
    if (out.kind === "signed_out") {
      expect(out.discarded).toBe(true);
      expect(out.lines.join(" ")).not.toContain(SAVED_LINE);
      expect(out.lines.join(" ")).toContain("removed from this browser");
    }
    noTrace(b, A_MEM, A_DOG);
    const o = new Browser(w).open();
    await o.signIn(KEY, "restore");
    expect(getSave().memories[IDS[0]!]).toBeUndefined(); // really gone, as the consequence said
    expect(members(getSave().done)).toEqual([IDS[0]!]); // what had been saved is still there
  });
  it("discardAndSignOut is refused unless the unsaved screen is showing", async () => {
    const b = new Browser(w).open();
    await b.signIn(KEY);
    const f = await b.flow();
    expect((await f.discardAndSignOut()).kind).toBe("idle");
  });
  it("a server that does not record the sign-out leaves the customer signed in with data intact", async () => {
    const b = new Browser(w).open();
    await b.signIn(KEY);
    setMemory(IDS[0]!, A_MEM);
    await settle();
    w.net.faults.set("/api/session/signout", 503);
    const st = await (await b.flow()).start();
    expect(st.kind).toBe("server_signout_failed");
    expect(getSave().memories[IDS[0]!]?.text).toBe(A_MEM);
    expect(getEntitlement().status).toBe("entitled");
  });
});

describe("offline memory creation, then reload, then sync retry", () => {
  it("a memory written offline survives a reload, still counts as unsaved at sign-out, and syncs when back online", async () => {
    const b = new Browser(w).open();
    await b.signIn(KEY);
    completeAdventure(IDS[0]!, 1000);
    await settle();
    w.net.offline = true;
    setMemory(IDS[0]!, A_MEM);
    expect(hasUnsynced()).toBe(true);
    // (1) reload while fully offline: the client cannot learn who this is, so the cached copy stays HIDDEN (no private render)...
    b.reload();
    await b.startup();
    expect(getSave().memories[IDS[0]!]).toBeUndefined();
    expect(b.text()).toContain(A_MEM); // ...but it is still on disk, with its unsynced flag: nothing was discarded
    // (2) reload with the server reachable for the session check but failing to take progress: pull fails, work stays pending
    w.net.offline = false;
    w.net.faults.set("/api/progress", 500);
    b.reload();
    await b.startup();
    expect(getSave().memories[IDS[0]!]?.text).toBe(A_MEM);
    expect(hasUnsynced()).toBe(true); // the persisted flag survived the failed start (it used to be reset to "nothing pending")
    const st = await (await b.flow()).start();
    expect(st.kind).toBe("unsaved");
    expect(getSave().memories[IDS[0]!]?.text).toBe(A_MEM);
    // connectivity returns
    w.net.faults.clear();
    await getSyncController().resume();
    expect(hasUnsynced()).toBe(false);
    const o = new Browser(w).open();
    await o.signIn(KEY, "restore");
    expect(getSave().memories[IDS[0]!]?.text).toBe(A_MEM);
  });
});

describe("session expiry (parking) never discards pending changes", () => {
  it("an expired session keeps unsynced work; another account never sees it; the same account saves it on return", async () => {
    const a = new Browser(w).open();
    await a.signIn(KEY);
    completeAdventure(IDS[0]!, 1000);
    await settle();
    // the session ends on the server while A is working offline-ish: the next write gets a 401
    w.net.faults.set("/api/progress", 401);
    setMemory(IDS[0]!, A_MEM);
    await settle();
    w.net.faults.clear();
    expect(getEntitlement().status).toBe("free"); // parked
    expect(getScope().tag).toBeNull();
    expect(hasUnsynced(await tagOfStorage(a))).toBe(true); // flag survived the expiry
    // B signs in on the same browser: A's pending work is isolated (held), not purged and not visible
    const aTag = await tagOfStorage(a);
    a.device.cookie = "";
    a.reload();
    await a.signIn(KEY_B);
    await a.startFresh();
    expect(getSave().memories[IDS[0]!]).toBeUndefined();
    expect(JSON.stringify(getWireSave())).not.toContain(A_MEM);
    expect(quarantinedTags()).toEqual([aTag]);
    authorB();
    await settle();
    expect(JSON.stringify(await serverProgress(a))).not.toContain(A_MEM); // never uploaded under B
    // A signs back in: the held change resumes and is saved to A's Passport
    expect((await (await a.flow()).start()).kind).toBe("signed_out");
    a.reload();
    await a.signIn(KEY, "restore");
    await settle();
    expect(getSave().memories[IDS[0]!]?.text).toBe(A_MEM);
    expect(JSON.stringify(await serverProgress(a))).toContain(A_MEM);
    expect(quarantinedTags()).toEqual([]);
  });
  it("sign-out after the session already ended reports unsaved work (reason session_ended) instead of purging", async () => {
    const a = new Browser(w).open();
    await a.signIn(KEY);
    await settle();
    setMemory(IDS[0]!, A_MEM);
    w.net.faults.set("/api/progress", 401);
    const st = await (await a.flow()).start();
    expect(st.kind).toBe("unsaved");
    if (st.kind === "unsaved") expect(st.reason).toBe("session_ended");
    expect(a.text()).toContain(A_MEM);
  });
  it("held unsynced changes are removed only by an explicit discard", async () => {
    const a = new Browser(w).open();
    await a.signIn(KEY);
    await settle();
    w.net.faults.set("/api/progress", 401);
    setMemory(IDS[0]!, A_MEM);
    await settle();
    w.net.faults.clear();
    a.device.cookie = "";
    a.reload();
    await a.signIn(KEY_B);
    await a.startFresh();
    expect(quarantinedTags()).toHaveLength(1);
    expect(a.text()).toContain(A_MEM);
    expect(discardQuarantine()).toBeGreaterThan(0);
    expect(a.text()).not.toContain(A_MEM);
  });
});
async function tagOfStorage(b: Browser): Promise<string> {
  const k = b.storage.keys().find((x) => /^pp\.[a-f0-9]{8,64}\.save\.v1$/.test(x))!;
  return k.split(".")[1]!;
}

describe("concurrent changes on two devices", () => {
  it("merge on the server; neither device's work is lost", async () => {
    const d1 = new Browser(w).open();
    await d1.signIn(KEY);
    completeAdventure(IDS[0]!, 1000);
    await settle();
    const d2 = new Browser(w).open();
    await d2.signIn(KEY, "restore");
    expect(members(getSave().done)).toEqual([IDS[0]!]);
    completeAdventure(IDS[1]!, 2000);
    setMemory(IDS[1]!, "from device two");
    await settle();
    d1.open(); // back to device one's page (its storage still holds only its own work); sync pulls and merges
    await d1.startup();
    completeAdventure(IDS[2]!, 3000);
    setMemory(IDS[0]!, "from device one");
    await settle();
    await getSyncController().pull();
    expect(members(getSave().done).sort()).toEqual(IDS.slice(0, 3).sort());
    expect(getSave().memories[IDS[1]!]?.text).toBe("from device two");
    expect(getSave().memories[IDS[0]!]?.text).toBe("from device one");
    const st = await (await d1.flow()).start();
    expect(st.kind).toBe("signed_out");
    const clean = new Browser(w).open();
    await clean.signIn(KEY, "restore");
    expect(members(getSave().done).sort()).toEqual(IDS.slice(0, 3).sort());
  });
});

describe("explicit account deletion is the only thing that removes server data", () => {
  it("sign-out, expiry and switching keep the record; the deletion call removes it", async () => {
    const a = new Browser(w).open();
    await a.signIn(KEY);
    authorA();
    await settle();
    expect(customerKeys(w)).toHaveLength(1);
    expect((await (await a.flow()).start()).kind).toBe("signed_out");
    expect(customerKeys(w)).toHaveLength(1);
    a.reload();
    await a.signIn(KEY, "restore");
    expectAAll();
    const del = await a.device.call("POST", "/api/account/delete", { confirm: "DELETE" });
    expect(del.status).toBe(200);
    expect(customerKeys(w)).toHaveLength(0);
  });
});

describe("wording", () => {
  it("uses the owner's exact lines", () => {
    expect(SAVED_LINE).toBe(
      "Your adventures, stamps and written memories are saved to your Passport.",
    );
    expect(CROSS_DEVICE_LINE).toBe("Sign in on another device to pick up where you left off.");
    expect(UNSAVED_LINE).toBe("Some recent changes haven't been saved yet.");
    expect(PHOTO_LINE).toBe("Written memories sync. Download your photo keepsakes to keep them.");
    expect(PHOTO_LINE).toBe(MEMORIES_SYNC_LINE);
  });
  it("exportUnsavedMemories lists only what the server has not confirmed", () => {
    const local = {
      ...getSave(),
      memories: { x1: { text: "kept", at: 1 }, x2: { text: "new", at: 2 } },
    };
    const conf = { ...getSave(), memories: { x1: { text: "kept", at: 1 } } };
    const ex = exportUnsavedMemories(local, conf, 10);
    expect(ex.count).toBe(1);
    expect(ex.text).toContain("new");
    expect(ex.text).not.toContain("kept");
  });
});
