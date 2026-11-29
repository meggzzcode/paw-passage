import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";

vi.mock("@/components/shell/AppLink", () => ({
  AppLink: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@tanstack/react-router", async (orig) => ({
  ...(await orig<typeof import("@tanstack/react-router")>()),
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}));
vi.mock("@/components/shell/useNavMode", () => ({ useNavMode: () => ({ mode: "free" }) }));
vi.mock("@/lib/usePreviews", () => ({
  usePreviews: () => ({ status: "unavailable", data: null }),
}));
vi.mock("@/lib/premium-summary", async (orig) => ({
  ...(await orig<typeof import("@/lib/premium-summary")>()),
  usePremiumSummary: () => null,
}));

import { Route } from "@/routes/index";
import { LAPSED_FLAG } from "@/passport/premium-client";

const Home = Route.options.component as () => ReactNode;

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

describe("home route for a device whose purchase sign-in expired", () => {
  it("shows the way back in, not the visitor home", () => {
    window.localStorage.setItem(LAPSED_FLAG, "1");
    render(<Home />);
    expect(screen.getByTestId("lapsed-home")).toBeTruthy();
    // The one Sign in button is in the notice under the header, so the page body does not repeat it.
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
    expect(document.body.textContent).not.toMatch(/first adventure is free/i);
  });
  it("shows the visitor home when nothing is remembered", () => {
    render(<Home />);
    expect(screen.queryByTestId("lapsed-home")).toBeNull();
    expect(
      screen.getAllByRole("link", { name: "Find your first adventure" }).length,
    ).toBeGreaterThan(0);
  });
});
