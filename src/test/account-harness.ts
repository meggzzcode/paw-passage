// Test harness for the two-account suites: a "browser" is its own storage object + its own cookie jar; opening it swaps
// window.localStorage, global fetch (-> the REAL request handler over in-memory KV, deterministic TestProvider) and resets every
// in-memory module, exactly like a fresh page load. MOCKED: storage (in-memory), KV (MemoryKV), provider (TestProvider), jsdom.
import { vi } from "vitest";
import { Device, type World } from "./premium-e2e-harness";
import { _resetForTests, subscribe as subscribeLocal } from "../passport/local-store";
import {
  _resetEntitlementForTests,
  entitlementGranted,
  getEntitlement,
} from "../passport/premium-client";
import { _resetSyncForTests, getSyncController } from "../passport/useSync";
import {
  _resetOwnerForTests,
  ownerConflictState,
  startFreshForNewCustomer,
} from "../passport/device-owner";
import { _resetScopeForTests } from "../passport/isolation";
import { _resetProfileStoreForTests } from "../passport/v2-ui/profile-store";
import { AccountSessionFlow, liveAccountSessionDeps } from "../passport/account-session";

export class MemStorage implements Storage {
  private m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  clear() {
    this.m.clear();
  }
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v));
  }
  keys() {
    return [...this.m.keys()];
  }
  dump() {
    return JSON.stringify([...this.m.entries()]);
  }
}

export class Browser {
  storage = new MemStorage();
  device: Device;
  constructor(public w: World) {
    this.device = new Device(w);
  }
  /** A page load in this browser context. */
  open() {
    Object.defineProperty(window, "localStorage", { configurable: true, get: () => this.storage });
    vi.stubGlobal("fetch", this.device.fetch);
    _resetScopeForTests();
    _resetForTests();
    _resetEntitlementForTests();
    _resetSyncForTests();
    _resetOwnerForTests();
    _resetProfileStoreForTests();
    return this;
  }
  /** Reload: same storage and cookies, all in-memory state gone. */
  reload() {
    return this.open();
  }
  /** Sign in with a purchase code (activate the first time; restore when the customer exists). */
  async signIn(code: string, how: "activate" | "restore" = "activate") {
    const r = await (how === "activate" ? this.device.activate(code) : this.device.restore(code));
    if (r.status !== 200) throw new Error(`sign-in ${r.status} ${r.text}`);
    await entitlementGranted(this.device.csrf);
    await this.startSyncLikeTheApp();
    return r;
  }
  /** useSync(): sync runs only while entitled and no owner-conflict prompt is open. */
  async startSyncLikeTheApp() {
    if (getEntitlement().status === "entitled" && ownerConflictState() === "none") {
      const c = getSyncController();
      subscribeLocal(() => c.notifyLocalChange()); // useSync wires local edits to the controller
      await c.start();
    }
  }
  /** The customer picks "Start fresh" on the shared-device prompt (the existing choice), then sync starts. */
  async startFresh() {
    startFreshForNewCustomer();
    await this.startSyncLikeTheApp();
  }
  async flow() {
    return new AccountSessionFlow(await liveAccountSessionDeps());
  }
  /** Page-load session check as the app does at startup (cookie present, storage may be empty). */
  async startup() {
    await entitlementGranted(this.device.csrf); // refreshEntitlement(force): asks the server who this is
    await this.startSyncLikeTheApp();
  }
  /** Concatenated storage text, for "no trace of X" assertions. */
  text() {
    return this.storage.dump();
  }
}
