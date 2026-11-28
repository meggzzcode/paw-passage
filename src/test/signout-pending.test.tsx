// A sign-out the server could not record must survive a reload: no entitlement, no sync or restore, a Retry notice,
// and no server request on ordinary page loads. Real request handler (premium-e2e-harness) behind a fetch bridge.
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "./collections-fixtures";
import { AccountPanel } from "@/components/passport/AccessForms";
import { SessionNotices } from "@/components/shell/SessionNotices";
import {
  SIGNOUT_FAILED_TEXT,
  SIGNOUT_PENDING_FLAG,
  _resetEntitlementForTests,
  entitlementGranted,
  getEntitlement,
  refreshEntitlement,
  signOutPending,
  startEntitlement,
} from "@/passport/premium-client";
import { CUSTOMER_LOCAL_KEYS } from "@/passport/device-owner";
import { _resetForTests, completeAdventure, getSave } from "@/passport/local-store";
import { has } from "@/passport/progress";
import { Device, world, type World } from "./premium-e2e-harness";

let w: World;
let dev: Device;
let calls: string[];
beforeEach(() => {
  window.localStorage.clear();
  _resetForTests();
  _resetEntitlementForTests();
  w = world();
  dev = new Device(w);
  calls = [];
  vi.stubGlobal("fetch", (u: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? "GET"} ${u}`);
    return dev.fetch(u, init);
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function signedInPanel() {
  await dev.activate();
  window.localStorage.setItem("pp.acct.v1", "1");
  await entitlementGranted(dev.csrf);
  await waitFor(() => expect(getEntitlement().status).toBe("entitled"));
  completeAdventure("adv-aaa111", 1000);
  await renderUi(<AccountPanel />); // on /passport the notice is hidden: the panel carries the Retry
}

describe("a failed sign-out survives a reload", () => {
  it("is a classified customer key", () => {
    expect(CUSTOMER_LOCAL_KEYS).toContain(SIGNOUT_PENDING_FLAG);
  });

  it("failed clear: flag set; reload applies no entitlement and makes no request; Retry completes it and clears the flag", async () => {
    await signedInPanel();
    w.net.faults.set("/api/session/signout", 503);
    fireEvent.click(screen.getByRole("button", { name: "Sign out and clear this device" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, sign out and clear this device" }));
    expect(await screen.findByText(SIGNOUT_FAILED_TEXT)).toBeInTheDocument();
    expect(signOutPending()).toBe("clear");
    expect(window.localStorage.getItem("pp.save.v1")).toBeNull(); // the device was cleared
    cleanup();

    // ---- reload: fresh module state, same storage, the cookie is still valid on the server
    _resetEntitlementForTests();
    _resetForTests();
    calls.length = 0;
    window.localStorage.setItem("pp.acct.v1", "1"); // even if some stale account flag were left behind
    startEntitlement();
    await refreshEntitlement({ force: true });
    expect(calls).toEqual([]); // no probe
    expect(getEntitlement()).toMatchObject({ status: "free", premium: [], signedIn: false });
    expect(has(getSave().done, "adv-aaa111")).toBe(false); // nothing restored

    await renderUi(<SessionNotices />);
    expect(screen.getByText(SIGNOUT_FAILED_TEXT)).toBeInTheDocument();
    w.net.faults.delete("/api/session/signout");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(signOutPending()).toBeNull());
    expect(window.localStorage.getItem(SIGNOUT_PENDING_FLAG)).toBeNull();
    expect(screen.queryByText(SIGNOUT_FAILED_TEXT)).toBeNull();
    expect(calls).toEqual(["GET /api/session", "POST /api/session/signout"]);
    expect((await dev.premium()).status).toBe(401); // the old cookie is now dead on the server too
    expect(getEntitlement().status).toBe("free");
  });

  it("failed plain sign-out: reload is not entitled either, and a later Retry works", async () => {
    await signedInPanel();
    w.net.faults.set("/api/session/signout", 503);
    fireEvent.click(screen.getByRole("button", { name: "Sign out of this device" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, sign out of this device" }));
    expect(await screen.findByText(SIGNOUT_FAILED_TEXT)).toBeInTheDocument();
    expect(signOutPending()).toBe("signout");
    cleanup();
    _resetEntitlementForTests();
    calls.length = 0;
    startEntitlement();
    await refreshEntitlement();
    expect(calls).toEqual([]);
    expect(getEntitlement().status).toBe("free");
    w.net.faults.delete("/api/session/signout");
    await renderUi(<SessionNotices />);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(signOutPending()).toBeNull());
    expect((await dev.session()).status).toBe(401);
  });

  it("Retry that fails again keeps the flag and the notice", async () => {
    window.localStorage.setItem(SIGNOUT_PENDING_FLAG, "clear");
    await dev.activate();
    w.net.faults.set("/api/session/signout", 503);
    await renderUi(<SessionNotices />);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Retry" })).not.toBeDisabled());
    expect(signOutPending()).toBe("clear");
    expect(screen.getByText(SIGNOUT_FAILED_TEXT)).toBeInTheDocument();
  });

  it("after a reload My Passport shows the same notice with Retry, and Retry finishes the sign-out", async () => {
    await dev.activate();
    window.localStorage.setItem(SIGNOUT_PENDING_FLAG, "signout");
    await renderUi(<AccountPanel />);
    expect(screen.getByText(SIGNOUT_FAILED_TEXT)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText(/Signed out of this device/)).toBeInTheDocument();
    expect(signOutPending()).toBeNull();
    expect((await dev.session()).status).toBe(401);
  });

  it("a fresh sign-in with the purchase code replaces the cookie and clears the flag", async () => {
    window.localStorage.setItem(SIGNOUT_PENDING_FLAG, "signout");
    await dev.activate();
    await entitlementGranted(dev.csrf);
    expect(signOutPending()).toBeNull();
    await waitFor(() => expect(getEntitlement().status).toBe("entitled"));
  });

  it("ordinary loads make no request: a free visitor, and a signed-out device with no flag", async () => {
    startEntitlement();
    await refreshEntitlement();
    expect(calls).toEqual([]);
    expect(signOutPending()).toBeNull();
    await renderUi(<SessionNotices />);
    expect(screen.queryByText(SIGNOUT_FAILED_TEXT)).toBeNull();
    expect(calls).toEqual([]);
  });
});
