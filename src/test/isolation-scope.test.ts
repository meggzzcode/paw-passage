// Shared-device isolation (jsdom). Mocked: nothing but timing and the second browser tab (simulated by injecting its bus message).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CUSTOMER_LOCAL_KEYS } from "../passport/device-owner";
import {
  BUS_KEY,
  Outbox,
  UNSCOPED_CUSTOMER_KEYS,
  _resetScopeForTests,
  adoptAnonymous,
  applyRemote,
  applyIfCurrent,
  beginRequest,
  canRender,
  enterAccount,
  getScope,
  hasUnsynced,
  installPageRestoreGuard,
  isCurrent,
  leaveAccount,
  parkAccount,
  registerPrivateStore,
  scopedKey,
  setUnsynced,
  startBus,
  trackObjectUrl,
  uploadAllowed,
} from "../passport/isolation";

const A = "a".repeat(16);
const B = "b".repeat(16);
const set = (k: string, v = "x") => window.localStorage.setItem(k, v);
const has = (k: string) => window.localStorage.getItem(k) !== null;

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  _resetScopeForTests();
});
afterEach(() => vi.restoreAllMocks());

describe("Customer A signs out, Customer B signs in", () => {
  it("purges A's scoped and unscoped private state, memory stores and object URLs; B sees none of it", () => {
    enterAccount(A);
    set(scopedKey("pp.save.v1"), "A-save");
    set("pp.save.v1", "A-unscoped");
    set("pp.owner.v1", A);
    window.sessionStorage.setItem("pp.quiz.draft.v1", "A-draft");
    let memory: string | null = "A-library";
    registerPrivateStore(() => (memory = null));
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    trackObjectUrl("blob:a-keepsake");
    expect(leaveAccount({ discardUnsynced: true })).toEqual({ ok: true });
    expect(memory).toBeNull();
    expect(revoke).toHaveBeenCalledWith("blob:a-keepsake");
    expect(has(`pp.${A}.save.v1`)).toBe(false);
    expect(has("pp.save.v1")).toBe(false);
    expect(window.sessionStorage.getItem("pp.quiz.draft.v1")).toBeNull();
    expect(enterAccount(B)).toBe("entered");
    expect(window.localStorage.length).toBe(0);
    expect(canRender(B)).toBe(true);
  });
  it("switching directly from A to B (no sign-out step) purges A before B renders", () => {
    enterAccount(A);
    set(scopedKey("pp.save.v1"), "A");
    expect(enterAccount(B)).toBe("switched");
    expect(has(`pp.${A}.save.v1`)).toBe(false);
    expect(canRender(A)).toBe(false);
    expect(canRender(B)).toBe(true);
  });
  it("a private view never renders until the server-confirmed owner equals the scoped account", () => {
    expect(canRender(A)).toBe(false);
    enterAccount(A);
    expect(canRender(B)).toBe(false);
    expect(canRender(undefined)).toBe(false);
    expect(canRender(A)).toBe(true);
  });
  it("works when storage is blocked", () => {
    enterAccount(A);
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(leaveAccount({ discardUnsynced: true })).toEqual({ ok: true });
  });
  it("cleared browser data leaves a consistent state", () => {
    enterAccount(A);
    setUnsynced(true);
    window.localStorage.clear();
    expect(hasUnsynced()).toBe(false);
    expect(leaveAccount({ discardUnsynced: false })).toEqual({ ok: true });
    expect(enterAccount(B)).toBe("entered");
  });
});

describe("stale asynchronous work", () => {
  it("a delayed response for A that arrives after B signed in is dropped", async () => {
    enterAccount(A);
    const tokenA = beginRequest();
    const applied: string[] = [];
    const late = new Promise<void>((resolve) =>
      setTimeout(() => {
        applyIfCurrent(tokenA, A, () => applied.push("A data"));
        resolve();
      }, 5),
    );
    leaveAccount({ discardUnsynced: true });
    enterAccount(B);
    await late;
    expect(applied).toEqual([]);
    expect(tokenA.signal.aborted).toBe(true);
  });
  it("a response that names a different owner is dropped even in the same epoch", () => {
    enterAccount(A);
    const t = beginRequest();
    expect(isCurrent(t, A)).toBe(true);
    expect(isCurrent(t, B)).toBe(false);
    expect(isCurrent(t, null)).toBe(false);
  });
  it("A's pending sync never uploads into B's session", () => {
    enterAccount(A);
    const tokenA = beginRequest();
    const outbox = new Outbox<string>();
    outbox.put(A, "A's unsynced progress");
    leaveAccount({ discardUnsynced: true });
    outbox.clear(A);
    enterAccount(B);
    expect(uploadAllowed(tokenA, B)).toBe(false);
    expect(outbox.take(B)).toBeNull();
    // even with A's outbox entry still present, only a session of the same account can take it
    outbox.put(A, "again");
    expect(outbox.take(B)).toBeNull();
    expect(uploadAllowed(beginRequest(), B)).toBe(true);
  });
  it("sign-out cancels in-flight and interrupted sync", () => {
    enterAccount(A);
    const t1 = beginRequest();
    const t2 = beginRequest();
    leaveAccount({ discardUnsynced: true });
    expect(t1.signal.aborted && t2.signal.aborted).toBe(true);
    expect(isCurrent(t1)).toBe(false);
  });
});

describe("unsynced changes are never transferred", () => {
  it("requires an explicit choice; discarding removes them and B starts clean", () => {
    enterAccount(A);
    set(scopedKey("pp.save.v1"), "A-unsynced-work");
    setUnsynced(true);
    expect(leaveAccount({ discardUnsynced: false })).toEqual({
      ok: false,
      reason: "unsynced_choice_required",
    });
    expect(getScope().tag).toBe(A); // nothing happened
    expect(has(`pp.${A}.save.v1`)).toBe(true);
    expect(leaveAccount({ discardUnsynced: true })).toEqual({ ok: true });
    enterAccount(B);
    expect(hasUnsynced(B)).toBe(false);
    expect(window.localStorage.length).toBe(0);
  });
  it("anonymous visitor data is adopted by the first account only", () => {
    set(scopedKey("pp.save.v1", null), "anon");
    expect(adoptAnonymous(A, ["pp.save.v1"])).toBe(true);
    expect(window.localStorage.getItem(`pp.${A}.save.v1`)).toBe("anon");
    set(scopedKey("pp.save.v1", null), "anon2");
    expect(adoptAnonymous(B, ["pp.save.v1"])).toBe(false);
    expect(has(`pp.${B}.save.v1`)).toBe(false);
  });
});

describe("expired session", () => {
  it("hides private content at once; the same account resumes, a different account purges first", () => {
    enterAccount(A);
    set(scopedKey("pp.save.v1"), "A");
    const t = beginRequest();
    parkAccount();
    expect(canRender(A)).toBe(false);
    expect(t.signal.aborted).toBe(true);
    expect(has(`pp.${A}.save.v1`)).toBe(true); // kept for the same account, not readable by the app meanwhile
    expect(enterAccount(A)).toBe("resumed");
    expect(has(`pp.${A}.save.v1`)).toBe(true);
    parkAccount();
    expect(enterAccount(B)).toBe("switched");
    expect(has(`pp.${A}.save.v1`)).toBe(false);
  });
});

describe("multiple tabs", () => {
  it("a sign-out in another tab signs this tab out and purges its private state", () => {
    enterAccount(A);
    set(scopedKey("pp.save.v1"), "A");
    const got: string[] = [];
    const stop = startBus((m) => {
      got.push(m.t);
      applyRemote(m);
    });
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: BUS_KEY,
        newValue: JSON.stringify({ t: "signout", tag: null, epoch: 9, from: "other-tab", n: 1 }),
      }),
    );
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: BUS_KEY,
        newValue: JSON.stringify({ t: "signout", tag: null, epoch: 9, from: "other-tab", n: 1 }),
      }),
    );
    expect(got).toEqual(["signout"]); // a duplicate delivery is ignored
    expect(getScope().tag).toBeNull();
    expect(has(`pp.${A}.save.v1`)).toBe(false);
    stop();
  });
  it("a switch in another tab purges this tab's account; messages from this tab itself are ignored", () => {
    enterAccount(A);
    const seen: string[] = [];
    const chans: Array<{ onmessage: ((e: { data: unknown }) => void) | null }> = [];
    const stop = startBus((m) => seen.push(`${m.t}:${m.tag}`), {
      channelFactory: () => {
        const c = {
          onmessage: null as ((e: { data: unknown }) => void) | null,
          postMessage() {},
          close() {},
        };
        chans.push(c);
        return c;
      },
    });
    chans[0]!.onmessage!({ data: { t: "switch", tag: B, epoch: 3, from: "other", n: 1 } });
    expect(seen).toEqual([`switch:${B}`]);
    expect(applyRemote({ t: "switch", tag: B })).toBe("switched");
    expect(getScope().tag).toBeNull();
    stop();
  });
  it("sign-out writes then removes the bus key so other tabs get a storage event", () => {
    enterAccount(A);
    const spy = vi.spyOn(Storage.prototype, "setItem");
    leaveAccount({ discardUnsynced: true });
    expect(spy.mock.calls.some(([k]) => k === BUS_KEY)).toBe(true);
    expect(window.localStorage.getItem(BUS_KEY)).toBeNull();
  });
});

describe("browser Back and page restoration", () => {
  it("a bfcache restore hides private content until identity is re-confirmed", async () => {
    enterAccount(A);
    const revalidate = vi.fn();
    const stop = installPageRestoreGuard({ revalidate });
    const ev = new Event("pageshow") as PageTransitionEvent;
    Object.defineProperty(ev, "persisted", { value: true });
    window.dispatchEvent(ev);
    expect(revalidate).toHaveBeenCalledTimes(1);
    expect(canRender(A)).toBe(false);
    enterAccount(A); // the identity check confirmed the same account
    expect(canRender(A)).toBe(true);
    const normal = new Event("pageshow") as PageTransitionEvent;
    Object.defineProperty(normal, "persisted", { value: false });
    window.dispatchEvent(normal);
    expect(revalidate).toHaveBeenCalledTimes(1);
    stop();
  });
});

describe("storage key inventory", () => {
  it("the purge list matches the app's CUSTOMER_LOCAL_KEYS", () => {
    expect([...UNSCOPED_CUSTOMER_KEYS].sort()).toEqual([...CUSTOMER_LOCAL_KEYS].sort());
  });
});
