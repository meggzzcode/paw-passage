import { cleanup, screen } from "@testing-library/react";
import { fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "./collections-fixtures";
import {
  CONFLICT_NOTICE,
  EXPIRED_NOTICE,
  EXPIRED_NOTICE_EMPTY,
  SessionNotices,
} from "@/components/shell/SessionNotices";
import {
  LAPSED_FLAG,
  RETRY_CLEARED_TEXT,
  RETRY_SIGNED_OUT_TEXT,
  clearEntitlement,
  setSignOutPending,
} from "@/passport/premium-client";
import { act, waitFor } from "@testing-library/react";
import { completeAdventure, _resetForTests } from "@/passport/local-store";
import { getSyncController } from "@/passport/useSync";

const st = vi.hoisted(() => ({ status: "free" as string, conflict: "none" as string }));
vi.mock("@/passport/useEntitlement", () => ({
  useEntitlement: () => ({
    status: st.status,
    premium: [],
    signedIn: st.status === "entitled",
    csrf: "",
    message: null,
  }),
}));
vi.mock("@/passport/useSync", async (orig) => ({
  ...(await orig<typeof import("@/passport/useSync")>()),
  useOwnerConflict: () => st.conflict,
}));

beforeEach(() => {
  st.status = "free";
  st.conflict = "none";
  window.localStorage.clear();
  _resetForTests();
});
afterEach(cleanup);

describe("session notices", () => {
  it("an expired sign-in on this device says so calmly and offers Restore access", async () => {
    window.localStorage.setItem(LAPSED_FLAG, "1");
    completeAdventure("adv-aaa111", 1000); // there is saved progress on this device
    await renderUi(<SessionNotices />);
    expect(screen.getByText(EXPIRED_NOTICE)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/restore-access",
    );
  });

  it("never says progress is safe on this device when nothing is saved here", async () => {
    window.localStorage.setItem(LAPSED_FLAG, "1");
    await renderUi(<SessionNotices />);
    expect(screen.queryByText(EXPIRED_NOTICE)).toBeNull();
    expect(screen.getByText(EXPIRED_NOTICE_EMPTY)).toBeInTheDocument();
    expect(EXPIRED_NOTICE_EMPTY).not.toMatch(/safe on this device|buy|purchase again/i);
    expect(screen.getByRole("link", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Not now" })).toBeInTheDocument();
  });

  it("'Not now' dismisses the expired notice and clears the flag", async () => {
    window.localStorage.setItem(LAPSED_FLAG, "1");
    completeAdventure("adv-aaa111", 1000);
    await renderUi(<SessionNotices />);
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(screen.queryByText(EXPIRED_NOTICE)).toBeNull();
    expect(window.localStorage.getItem(LAPSED_FLAG)).toBeNull();
  });

  it("a deliberate sign-out never sets the expired flag; an expiry does", () => {
    window.localStorage.setItem("pp.acct.v1", "1");
    clearEntitlement();
    expect(window.localStorage.getItem(LAPSED_FLAG)).toBeNull();
    window.localStorage.setItem("pp.acct.v1", "1");
    clearEntitlement({ expired: true });
    expect(window.localStorage.getItem(LAPSED_FLAG)).toBe("1");
  });

  it("a 401 from sync (through the real controller) marks the sign-in as expired", async () => {
    window.localStorage.setItem("pp.acct.v1", "1");
    const fetchMock = vi.fn(async () => new Response("{}", { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);
    const c = getSyncController();
    await c.start();
    await c.flush();
    vi.unstubAllGlobals();
    expect(window.localStorage.getItem(LAPSED_FLAG)).toBe("1");
  });

  it("a device that never signed in sees no notice", async () => {
    await renderUi(<SessionNotices />);
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("paused sync from a shared-device conflict links to the choice on every paid page", async () => {
    st.status = "entitled";
    st.conflict = "ask";
    await renderUi(<SessionNotices />);
    expect(screen.getByText(CONFLICT_NOTICE)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Choose what to do" }).getAttribute("href")).toBe(
      "/passport#shared-h",
    );
  });

  it.each([
    ["signout", RETRY_SIGNED_OUT_TEXT],
    ["clear", RETRY_CLEARED_TEXT],
  ] as const)(
    "a Retry that finally works confirms briefly as a status (%s), then goes quiet after 6s",
    async (kind, text) => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        vi.stubGlobal(
          "fetch",
          vi.fn(async () => new Response(JSON.stringify({ ok: true, authenticated: false }))),
        );
        setSignOutPending(kind);
        await renderUi(<SessionNotices />);
        fireEvent.click(screen.getByRole("button", { name: "Retry" }));
        const ok = await screen.findByTestId("signout-retry-ok");
        expect(ok).toHaveAttribute("role", "status");
        expect(ok.textContent).toBe(text);
        expect(screen.queryByRole("button")).toBeNull(); // no extra controls
        await act(async () => {
          await vi.advanceTimersByTimeAsync(6500);
        });
        await waitFor(() => expect(screen.queryByTestId("signout-retry-ok")).toBeNull(), {
          timeout: 3000,
        });
      } finally {
        vi.useRealTimers();
        vi.unstubAllGlobals();
      }
    },
  );
});
