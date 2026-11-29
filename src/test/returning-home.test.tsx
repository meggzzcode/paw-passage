import type React from "react";
import { cleanup, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "./collections-fixtures";
import { _resetForTests } from "@/passport/local-store";
import { ACCOUNT_FLAG } from "@/passport/premium-client";
import { Route } from "@/routes/index";
import { LapsedHome } from "@/components/site/ReturningHome";

vi.mock("@/passport/content", async () => (await import("./collections-fixtures")).contentMock);

const ent = vi.hoisted(() => ({ status: "free" as string }));
vi.mock("@/passport/useEntitlement", () => ({
  useEntitlement: () => ({
    status: ent.status,
    premium: [],
    signedIn: ent.status === "entitled",
    csrf: "",
    message: null,
  }),
}));

const Home = Route.options.component as () => React.ReactNode;

beforeEach(() => {
  ent.status = "free";
  window.localStorage.clear();
  _resetForTests();
});
afterEach(cleanup);

const priceOrPitch = /\$\d|Get the (full )?Passport|Restore access|first adventure|free adventure/i;

describe("home page by access state", () => {
  it("anonymous: the sales page (hero, price, purchase link, restore access is in the header)", async () => {
    await renderUi(<Home />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/little adventures/i);
    expect(
      screen.getAllByRole("link", { name: /Find your first adventure/ }).length,
    ).toBeGreaterThan(0);
    expect(document.body.textContent).toMatch(/\$19\.99/);
    expect(
      screen.getAllByRole("link", { name: /Get the (full )?(Adventure )?Passport/ }).length,
    ).toBeGreaterThan(0);
  });

  it("entitled: the product title, one calm line, the Discover controls, and no price, marketing, free pitch or restore", async () => {
    window.localStorage.setItem(ACCOUNT_FLAG, "1");
    ent.status = "entitled";
    await renderUi(<Home />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("What shall we do today?");
    expect(
      screen.getByText("Find something fun to do together, whatever your day looks like."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Find our adventure" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Browse all adventures" })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Welcome back|Illustrative images/i);
    expect(document.body.textContent).not.toMatch(priceOrPitch);
    expect(screen.queryByRole("link", { name: /unlock|restore/i })).toBeNull();
    expect(document.querySelector('a[href="/unlock"]')).toBeNull();
  });

  it("loading (flag set, answer pending): neutral skeleton, neither page", async () => {
    window.localStorage.setItem(ACCOUNT_FLAG, "1");
    ent.status = "checking";
    await renderUi(<Home />);
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(document.body.textContent).not.toMatch(/\$\d|Get your Adventure Passport/);
  });

  it("verification failed (offline or API error with the flag): a calm retry state, never the confirmed welcome", async () => {
    window.localStorage.setItem(ACCOUNT_FLAG, "1");
    ent.status = "offline";
    await renderUi(<Home />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(
      /We couldn't open your Passport/,
    );
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Contact support" })).toHaveAttribute(
      "href",
      "/contact",
    );
    expect(document.body.textContent).not.toMatch(/Welcome back|What shall we do/i);
    expect(document.body.textContent).not.toMatch(priceOrPitch);
    expect(document.querySelector('a[href="/unlock"], a[href="/restore-access"]')).toBeNull();
  });

  it("states the product in one line and the steps say the first stamp is free, keepsakes are in the full Passport", async () => {
    await renderUi(<Home />);
    expect(document.body.textContent).toMatch(/personal digital adventure journal/);
    expect(document.body.textContent).toMatch(/No account or payment needed to try/);
    expect(document.body.textContent).toMatch(/personalized postcards, magazine covers/);
  });

  it("hides the visitor page from the first frame for a returning browser (data-acct) and leaves it alone otherwise", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync("src/design/collections-v8.css", "utf8");
    expect(css).toMatch(/html\[data-acct\] \.pp-home-visitor\s*\{\s*visibility: hidden/);
  });

  it("expired sign-in: no second Sign in button (the notice carries it) and none of the free-funnel strings", async () => {
    await renderUi(<LapsedHome />);
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
    expect(screen.getByText(/Sign in with your purchase code/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/first adventure is free|No account needed/i);
  });
});
