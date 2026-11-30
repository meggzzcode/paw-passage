import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "./collections-fixtures";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { _resetForTests, revealStarter, setStarter } from "@/passport/local-store";
import { act } from "@testing-library/react";
import { ACCOUNT_FLAG } from "@/passport/premium-client";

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

beforeEach(() => {
  ent.status = "free";
  window.localStorage.clear();
  _resetForTests();
});
afterEach(cleanup);

const nav = () => screen.getByRole("navigation", { name: "Main" });
const labels = () =>
  within(nav())
    .queryAllByRole("link")
    .map((l) => l.textContent);
const header = () => document.querySelector("header")!;

describe("navigation by access state", () => {
  it("free: Home, Explore Adventures, Journal, Our Story, with Get your Adventure Passport and a quiet Sign in", async () => {
    await renderUi(<SiteHeader />);
    expect(labels()).toEqual(["Home", "Explore Adventures", "Journal", "Our Story"]);
    expect(
      within(header()).getByRole("link", { name: "Get your Adventure Passport" }),
    ).toBeInTheDocument();
    expect(within(header()).getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/restore-access",
    );
  });

  it("free with an intro adventure started: adds My first adventure as one more shared nav item", async () => {
    act(() => {
      setStarter("adv-aaa222");
      revealStarter();
    });
    await renderUi(<SiteHeader />);
    expect(labels()).toEqual([
      "Home",
      "Explore Adventures",
      "Journal",
      "Our Story",
      "My first adventure",
    ]);
    const mine = within(nav()).getByRole("link", { name: "My first adventure" });
    expect(mine).toHaveAttribute("href", "/discover");
    expect(mine.className).toMatch(/\bpp-navlink\b/);
  });

  it("paid: Discover, Collections, My Passport; no purchase action anywhere in the header or footer", async () => {
    ent.status = "entitled";
    await renderUi(
      <>
        <SiteHeader />
        <SiteFooter />
      </>,
    );
    expect(labels()).toEqual(["Discover", "Collections", "My Passport"]);
    expect(screen.queryByRole("link", { name: "Get your Adventure Passport" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
    expect(screen.getByRole("button", { name: /More/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
  });

  it("paid: the Account menu explains restore access and both sign-out choices, with a chevron that flips", async () => {
    ent.status = "entitled";
    await renderUi(<SiteHeader />);
    const btn = screen.getByRole("button", { name: /Account/ });
    expect(btn).toHaveAttribute("aria-expanded", "false");
    expect(btn.querySelector("svg.lucide-chevron-down")).not.toBeNull();
    fireEvent.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "true");
    expect(btn.querySelector("svg.lucide-chevron-up")).not.toBeNull();
    const menu = document.getElementById("account-nav")!;
    for (const t of [
      "Sign in on another device",
      "Sign out of this device",
      "Sign out and clear this device",
    ])
      expect(within(menu).getByRole("link", { name: new RegExp(t) })).toBeInTheDocument();
    expect(menu.textContent).toMatch(/shared devices/);
  });

  it("loading (account flag, answer pending): a neutral skeleton, no free or paid links", async () => {
    window.localStorage.setItem(ACCOUNT_FLAG, "1");
    ent.status = "checking";
    await renderUi(<SiteHeader />);
    expect(nav()).toHaveAttribute("aria-busy", "true");
    expect(labels()).toEqual([]);
    expect(screen.queryByRole("link", { name: "Get your Adventure Passport" })).toBeNull();
  });

  it("error (flag set, could not reach the site): no purchase action, a retry", async () => {
    window.localStorage.setItem(ACCOUNT_FLAG, "1");
    ent.status = "offline";
    await renderUi(<SiteHeader />);
    expect(screen.queryByRole("link", { name: "Get your Adventure Passport" })).toBeNull();
    expect(screen.getByRole("button", { name: "Retry access check" })).toBeInTheDocument();
  });
});

describe("header spacing", () => {
  it("one 30px gap token spaces logo-side columns, nav items and header actions alike", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync("src/design/shell.css", "utf8");
    expect(css).toMatch(/--hd-nav-gap:\s*1\.875rem/);
    expect(css).toMatch(/\.pp-header-actions\s*\{[^}]*gap:\s*var\(--hd-nav-gap\)/);
    expect(css).toMatch(
      /grid-template-columns:\s*minmax\(max-content, 1fr\) auto auto;\s*column-gap:\s*var\(--hd-nav-gap\)/,
    );
  });
});
