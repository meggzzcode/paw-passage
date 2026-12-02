import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adv, renderUi } from "./collections-fixtures";
import {
  AccessForm,
  AccountPanel,
  CLEARED_TEXT,
  SharedDeviceChoice,
} from "@/components/passport/AccessForms";
import { PassportRuntime, _resetSyncForTests } from "@/passport/useSync";
import { ACCOUNT_FLAG, _resetEntitlementForTests, getEntitlement } from "@/passport/premium-client";
import { _resetForTests, completeAdventure, getSave, setProfile } from "@/passport/local-store";
import {
  ANONYMOUS_PREFERENCE_KEYS,
  ANONYMOUS_SESSION_KEYS,
  CUSTOMER_LOCAL_KEYS,
  CUSTOMER_SESSION_KEYS,
  OWNER_KEY,
  _resetOwnerForTests,
} from "@/passport/device-owner";
import { has } from "@/passport/progress";
import { _resetPlansForTests } from "@/lib/plans";
import { ownerTagFor } from "@/server/passport/session";

vi.mock("@/passport/content", async () => (await import("./collections-fixtures")).contentMock);
vi.mock("@/components/passport/Keepsake", () => ({ Keepsake: () => null }));
vi.mock("@/components/site/InstallPrompt", () => ({ InstallPrompt: () => null }));

const OWNER_A = "a1a1a1a1a1a1a1a1a1a1a1a1";
const OWNER_B = "b2b2b2b2b2b2b2b2b2b2b2b2";
const PREMIUM = adv("adv-ppp111", "Lighthouse Secret Walk", {
  access: "premium",
  collections: ["road-trip-adventures"],
});

function server(owner: string) {
  const s = {
    calls: [] as { method: string; url: string; body: unknown }[],
    signedOut: false,
    owner,
  };
  const fn = vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = (init.method ?? "GET").toUpperCase();
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    s.calls.push({ method, url, body });
    const r = (st: number, b: unknown) => new Response(JSON.stringify(b), { status: st });
    switch (`${method} ${url}`) {
      case "GET /api/session":
        return r(200, {
          ok: true,
          authenticated: true,
          entitled: true,
          status: "active",
          csrf: "c1",
          owner: s.owner,
        });
      case "GET /api/premium/adventures":
        return r(200, { ok: true, adventures: [PREMIUM] });
      case "GET /api/progress":
      case "PUT /api/progress":
        return r(200, { ok: true, save: { v: 2, rev: 1 }, rev: 1, changed: false, stale: false });
      case "DELETE /api/push/subscribe":
        return r(200, { ok: true });
      case "POST /api/session/signout":
        s.signedOut = true;
        return r(200, { ok: true });
      case "POST /api/access/activate":
        return r(200, {
          ok: true,
          reason: "activated",
          entitled: true,
          csrf: "c1",
          owner: s.owner,
          save: null,
          rev: 1,
        });
      default:
        return r(404, { ok: false });
    }
  });
  vi.stubGlobal("fetch", fn);
  return s;
}
const syncCalls = (s: ReturnType<typeof server>) =>
  s.calls.filter((c) => c.url === "/api/progress");
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 30))));

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  _resetForTests();
  _resetEntitlementForTests();
  _resetSyncForTests();
  _resetOwnerForTests();
  _resetPlansForTests();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function seedFirstCustomer() {
  window.localStorage.setItem(OWNER_KEY, OWNER_A);
  setProfile({ name: "Biscuit" } as never, 1000);
  completeAdventure("adv-aaa111", 1000);
  window.localStorage.setItem(ACCOUNT_FLAG, "1");
}

describe("a second customer on the same device", () => {
  it("does not sync or merge the first customer's local records, and offers to start fresh", async () => {
    seedFirstCustomer();
    const s = server(OWNER_B);
    await renderUi(
      <>
        <PassportRuntime />
        <SharedDeviceChoice />
      </>,
    );
    await waitFor(() => expect(getEntitlement().status).toBe("entitled"));
    await settle();
    expect(syncCalls(s)).toEqual([]); // nothing uploaded, nothing pulled and merged
    expect(screen.getByText(/someone else's progress/)).toBeInTheDocument();
    // UPDATED in the Phase 6 integration (shared-device isolation): B never READS A's records, even before choosing. A's Save sits in
    // the legacy key untouched (kept local only) and is not in B's account namespace.
    expect(has(getSave().done, "adv-aaa111")).toBe(false);
    expect(window.localStorage.getItem("pp.save.v1")).toContain("adv-aaa111");
    // "Start fresh" is the primary choice
    fireEvent.click(screen.getByRole("button", { name: "Start fresh on this device" }));
    await waitFor(() => expect(syncCalls(s).length).toBeGreaterThan(0));
    expect(has(getSave().done, "adv-aaa111")).toBe(false);
    expect(JSON.stringify({ ...window.localStorage })).not.toContain("Biscuit");
    expect(window.localStorage.getItem(OWNER_KEY)).toBe(OWNER_B);
    const puts = s.calls.filter((c) => c.method === "PUT");
    expect(JSON.stringify(puts)).not.toContain("Biscuit");
  });

  it("'Keep it on this device only' keeps sync paused and never uploads the earlier records", async () => {
    seedFirstCustomer();
    const s = server(OWNER_B);
    await renderUi(
      <>
        <PassportRuntime />
        <SharedDeviceChoice />
      </>,
    );
    await waitFor(() => expect(screen.getByText(/someone else's progress/)).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Keep it on this device only" }));
    act(() => completeAdventure("adv-aaa222", 2000));
    await settle();
    expect(syncCalls(s)).toEqual([]);
    expect(screen.getByText(/staying on this device only/)).toBeInTheDocument();
    expect(window.localStorage.getItem(OWNER_KEY)).toBe(OWNER_A);
  });

  it("activation never offers a tagged local save to the server and does not merge into the new account", async () => {
    seedFirstCustomer();
    window.localStorage.removeItem(ACCOUNT_FLAG);
    const s = server(OWNER_B);
    await renderUi(<AccessForm kind="activate" />);
    fireEvent.change(screen.getByLabelText("Purchase code"), {
      target: { value: "TESTCODE-12345678" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await screen.findByText(/nothing has been merged yet/);
    const call = s.calls.find((c) => c.url === "/api/access/activate")!;
    expect(JSON.stringify(call.body)).not.toContain("localSave");
    expect(JSON.stringify(call.body)).not.toContain("Biscuit");
    expect(screen.getByRole("button", { name: "Start fresh on this device" })).toBeInTheDocument();
  });
});

// The REAL tag format, produced by the real server function (not a hand-written hex string). A mismatch between the server's
// tag and the browser's accepted format once silently disabled this whole feature, because the tests seeded their own tags.
const REAL_A = ownerTagFor("s".repeat(48), "cus_firstcustomer0000000000000000001");
const REAL_B = ownerTagFor("s".repeat(48), "cus_secondcustomer000000000000000002");

describe("the real server tag and the browser agree", () => {
  it("the server tag is the format the browser accepts, stable per customer and different between customers", () => {
    expect(REAL_A).toMatch(/^[a-f0-9]{8,64}$/);
    expect(REAL_B).toMatch(/^[a-f0-9]{8,64}$/);
    expect(REAL_A).not.toBe(REAL_B);
    expect(ownerTagFor("s".repeat(48), "cus_firstcustomer0000000000000000001")).toBe(REAL_A);
  });
});

describe("customer A signs out, customer B activates on the same device (real tags, full sequence)", () => {
  async function activateWith(code: string) {
    fireEvent.change(screen.getByLabelText("Purchase code"), { target: { value: code } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  }

  it("tags A at activation (no sync needed), A signs out, B is offered the choice and A's records are never uploaded", async () => {
    // A: anonymous intro progress exists first; it MAY merge into the first paying customer.
    completeAdventure("adv-aaa111", 1000);
    setProfile({ name: "Biscuit" } as never, 1000);
    const s = server(REAL_A);
    // no PassportRuntime: sync never runs for A, so the only thing that can tag the save is the activation itself
    await renderUi(<AccessForm kind="activate" />);
    await activateWith("TESTCODE-AAAAAAAA");
    await screen.findByText(/Your purchase is confirmed/);
    const first = s.calls.find((c) => c.url === "/api/access/activate")!;
    expect(JSON.stringify(first.body)).toContain("Biscuit"); // anonymous progress is offered to the FIRST customer
    expect(window.localStorage.getItem(OWNER_KEY)).toBe(REAL_A);
    expect(screen.queryByText(/someone else's progress/)).toBeNull();

    cleanup(); // A goes to My Passport (account panel) and signs out; the page for B then opens /unlock again
    await renderUi(<AccountPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Sign out of this device" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, sign out of this device" }));
    await waitFor(() => expect(s.signedOut).toBe(true));
    await settle();
    cleanup();
    await renderUi(<AccessForm kind="activate" />);
    expect(window.localStorage.getItem(OWNER_KEY)).toBe(REAL_A); // A's progress and tag stay on the device after sign-out
    // UPDATED in the Phase 6 integration: after sign-out A's progress is PARKED (kept on the device in A's own namespace, hidden from
    // the signed-out view, resumed on A's next sign-in, purged if anyone else signs in): it is no longer readable by whoever is next.
    expect(has(getSave().done, "adv-aaa111")).toBe(false);
    expect(window.localStorage.getItem(`pp.${REAL_A}.save.v1`)).toContain("adv-aaa111");

    // B activates on the same device
    s.owner = REAL_B;
    s.calls.length = 0;
    await activateWith("TESTCODE-BBBBBBBB");
    await screen.findByText(/nothing has been merged yet/);
    const second = s.calls.find((c) => c.url === "/api/access/activate")!;
    expect(JSON.stringify(second.body)).not.toContain("Biscuit");
    expect(JSON.stringify(second.body)).not.toContain("localSave");
    expect(screen.getByText(/someone else's progress/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start fresh on this device" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Keep it on this device only" })).toBeInTheDocument();
    // UPDATED in the Phase 6 integration: the isolation rule is "any other sign-in purges the parked account BEFORE the new one
    // renders", so by the time B sees the choice A's namespace is already gone and B never reads it.
    expect(has(getSave().done, "adv-aaa111")).toBe(false);
    expect(window.localStorage.getItem(`pp.${REAL_A}.save.v1`)).toBeNull();
    expect(s.calls.filter((c) => c.method === "PUT")).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: "Start fresh on this device" }));
    await waitFor(() => expect(window.localStorage.getItem(OWNER_KEY)).toBe(REAL_B));
    expect(has(getSave().done, "adv-aaa111")).toBe(false);
    expect(window.localStorage.getItem(ACCOUNT_FLAG)).toBe("1"); // B is still signed in: a reload must not look free
    expect(JSON.stringify({ ...window.localStorage })).not.toContain("Biscuit");
  });

  it("the choice is also shown after a reload (session check) for a different customer, with sync paused", async () => {
    window.localStorage.setItem(OWNER_KEY, REAL_A);
    completeAdventure("adv-aaa111", 1000);
    window.localStorage.setItem(ACCOUNT_FLAG, "1");
    const s = server(REAL_B);
    await renderUi(
      <>
        <PassportRuntime />
        <SharedDeviceChoice />
      </>,
    );
    await screen.findByText(/someone else's progress/);
    await settle();
    expect(syncCalls(s)).toEqual([]);
  });
});

describe("where the choice appears on My Passport", () => {
  it("is shown up front on the page, not inside the collapsed Account and privacy section", () => {
    const page = readFileSync("src/routes/passport.tsx", "utf8");
    const choice = page.indexOf("<SharedDeviceChoice />");
    expect(choice).toBeGreaterThan(-1);
    expect(choice).toBeLessThan(page.indexOf("<PassportCover"));
    expect(choice).toBeLessThan(page.indexOf("<AccountPanel"));
    // one copy only: the account panel does not render a second, hidden one
    const forms = readFileSync("src/components/passport/AccessForms.tsx", "utf8");
    const panel = forms.slice(
      forms.indexOf("export function AccountPanel"),
      forms.indexOf("export function SharedDeviceChoice"),
    );
    expect(panel).not.toContain("<SharedDeviceChoice />");
  });
});

describe("the same customer returning", () => {
  it("syncs normally with no prompt", async () => {
    seedFirstCustomer();
    const s = server(OWNER_A);
    await renderUi(
      <>
        <PassportRuntime />
        <SharedDeviceChoice />
      </>,
    );
    await waitFor(() => expect(syncCalls(s).length).toBeGreaterThan(0));
    expect(screen.queryByText(/someone else's progress/)).toBeNull();
    expect(has(getSave().done, "adv-aaa111")).toBe(true);
  });

  it("local records with no owner (free progress) still merge on first sign-in and are then tagged", async () => {
    completeAdventure("adv-aaa111", 1000);
    window.localStorage.setItem(ACCOUNT_FLAG, "1");
    const s = server(OWNER_B);
    await renderUi(<PassportRuntime />);
    await waitFor(() => expect(syncCalls(s).length).toBeGreaterThan(0));
    expect(window.localStorage.getItem(OWNER_KEY)).toBe(OWNER_B);
  });
});

describe("sign-out", () => {
  it("leaves no premium text readable in memory or any browser store, and stops sync", async () => {
    seedFirstCustomer();
    const s = server(OWNER_A);
    await renderUi(
      <>
        <PassportRuntime />
        <AccountPanel />
      </>,
    );
    await waitFor(() => expect(getEntitlement().premium.length).toBe(1));
    fireEvent.click(screen.getByRole("button", { name: "Sign out of this device" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, sign out of this device" }));
    await waitFor(() => expect(s.signedOut).toBe(true));
    await settle();
    expect(getEntitlement()).toMatchObject({
      status: "free",
      premium: [],
      csrf: "",
      signedIn: false,
    });
    const all =
      JSON.stringify({ ...window.localStorage }) +
      JSON.stringify({ ...window.sessionStorage }) +
      document.body.textContent;
    for (const t of ["Lighthouse", "Secret Walk", "adv-ppp111"]) expect(all).not.toContain(t);
    expect(window.localStorage.getItem(ACCOUNT_FLAG)).toBeNull();
  });
});

describe("Sign out and clear this device", () => {
  it("asks first, then removes every customer-specific key and keeps anonymous preferences", async () => {
    seedFirstCustomer();
    for (const k of CUSTOMER_LOCAL_KEYS)
      if (k !== "pp.acct.signout-pending.v1" && !window.localStorage.getItem(k))
        // the pending flag would (rightly) block sign-in
        window.localStorage.setItem(k, k === OWNER_KEY ? OWNER_A : "x");
    for (const k of CUSTOMER_SESSION_KEYS) window.sessionStorage.setItem(k, '["adv-aaa111"]');
    for (const k of ANONYMOUS_PREFERENCE_KEYS) window.localStorage.setItem(k, "keep");
    window.localStorage.setItem("pp.push.device", "dev-1");
    const s = server(OWNER_A);
    await renderUi(<AccountPanel />);
    await waitFor(() => expect(getEntitlement().status).toBe("entitled"));
    fireEvent.click(screen.getByRole("button", { name: "Sign out and clear this device" }));
    expect(s.signedOut).toBe(false); // needs the explicit confirmation
    expect(screen.getByText(/dog's names and profile/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Yes, sign out and clear this device" }));
    await screen.findByText(/Signed out and cleared this device/);
    expect(s.signedOut).toBe(true);
    expect(s.calls.some((c) => c.method === "DELETE" && c.url === "/api/push/subscribe")).toBe(
      true,
    );
    for (const k of CUSTOMER_LOCAL_KEYS) expect(window.localStorage.getItem(k), k).toBeNull();
    for (const k of CUSTOMER_SESSION_KEYS) expect(window.sessionStorage.getItem(k), k).toBeNull();
    for (const k of ANONYMOUS_PREFERENCE_KEYS)
      expect(window.localStorage.getItem(k), k).toBe("keep");
    expect(has(getSave().done, "adv-aaa111")).toBe(false);
    expect(JSON.stringify(getSave())).not.toContain("Biscuit");
    expect(getEntitlement().premium).toEqual([]);
  });

  it("still clears this device when the site cannot be reached, and says so", async () => {
    seedFirstCustomer();
    const s = server(OWNER_A);
    await renderUi(<AccountPanel />);
    await waitFor(() => expect(getEntitlement().status).toBe("entitled"));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("offline"))),
    );
    fireEvent.click(screen.getByRole("button", { name: "Sign out and clear this device" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, sign out and clear this device" }));
    expect(
      await screen.findByText("We couldn't fully sign you out on the server. Try again."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    // Local data is wiped, and the customer is told the server session is still active (its cookie was kept for Retry).
    expect(screen.getByText(/we couldn't finish signing you out online/)).toBeInTheDocument();
    expect(window.localStorage.getItem("pp.save.v1")).toBeNull();
    expect(screen.queryByText(CLEARED_TEXT)).toBeNull();
    // Retry succeeds once the site answers: only then does it confirm.
    vi.stubGlobal(
      "fetch",
      vi.fn(async (u: string) =>
        u === "/api/session"
          ? new Response(JSON.stringify({ ok: true, authenticated: true, csrf: "c2" }), {
              status: 200,
            })
          : new Response(JSON.stringify({ ok: true }), { status: 200 }),
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText(CLEARED_TEXT)).toBeInTheDocument();
    expect(screen.getByTestId("signout-retry-ok").textContent).toBe(
      "This device is signed out and cleared.",
    );
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    void s;
  });
});

describe("every browser storage key in src is classified for shared devices (static scan)", () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) return f === "test" ? [] : walk(p);
      return /\.(ts|tsx)$/.test(f) ? [p] : [];
    });
  const found = new Set<string>();
  for (const f of walk("src")) {
    const text = readFileSync(f, "utf8");
    for (const m of text.matchAll(/["'`](pp[._][a-zA-Z0-9._-]*[a-zA-Z0-9])["'`]/g))
      found.add(m[1]!);
  }
  const classified = new Set<string>([
    ...CUSTOMER_LOCAL_KEYS,
    ...CUSTOMER_SESSION_KEYS,
    ...ANONYMOUS_PREFERENCE_KEYS,
    ...ANONYMOUS_SESSION_KEYS,
  ]);

  it("finds the known keys (the scan itself works)", () => {
    expect(found.has("pp.save.v1")).toBe(true);
    expect(found.size).toBeGreaterThan(10);
  });

  it("has no pp.* / pp_* storage key that is missing from device-owner.ts (add new keys to the right list)", () => {
    // pp_session is the HttpOnly server sign-in cookie (not a storage key; removed by the sign-out call).
    const missing = [...found].filter((k) => !classified.has(k) && k !== "pp_session");
    expect(missing).toEqual([]);
  });

  it("classifies each key once: a key is never both customer-specific and anonymous", () => {
    const all = [
      ...CUSTOMER_LOCAL_KEYS,
      ...CUSTOMER_SESSION_KEYS,
      ...ANONYMOUS_PREFERENCE_KEYS,
      ...ANONYMOUS_SESSION_KEYS,
    ];
    expect(new Set(all).size).toBe(all.length);
  });

  it("no other storage mechanism (IndexedDB, Cache API writes, cookie writes) exists in src (consent.ts only deletes _ga cookies)", () => {
    const offenders: string[] = [];
    for (const f of walk("src")) {
      const text = readFileSync(f, "utf8");
      if (f.endsWith("consent.ts")) continue; // deletes the _ga cookies when analytics is declined; sets none
      if (/indexedDB\s*\.\s*open|caches\s*\.\s*open|document\.cookie\s*=/.test(text))
        offenders.push(f);
    }
    expect(offenders).toEqual([]);
  });
});
