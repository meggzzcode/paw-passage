import { cleanup, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "./collections-fixtures";
import { CONFLICT_NOTICE, EXPIRED_NOTICE, SessionNotices } from "@/components/shell/SessionNotices";
import { LAPSED_FLAG } from "@/passport/premium-client";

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
vi.mock("@/passport/useSync", () => ({ useOwnerConflict: () => st.conflict }));

beforeEach(() => {
  st.status = "free";
  st.conflict = "none";
  window.localStorage.clear();
});
afterEach(cleanup);

describe("session notices", () => {
  it("an expired sign-in on this device says so calmly and offers Restore access", async () => {
    window.localStorage.setItem(LAPSED_FLAG, "1");
    await renderUi(<SessionNotices />);
    expect(screen.getByText(EXPIRED_NOTICE)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Restore access" })).toHaveAttribute(
      "href",
      "/restore-access",
    );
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
});
