import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { Button } from "@/components/shell/Button";
import { Card } from "@/components/shell/Card";
import { Container } from "@/components/shell/Container";
import { renderUi } from "./collections-fixtures";
import { SiteHeader } from "@/components/shell/SiteHeader";

vi.mock("@/passport/content", async () => (await import("./collections-fixtures")).contentMock);
vi.mock("@/passport/useEntitlement", () => ({
  useEntitlement: () => ({
    status: "entitled",
    premium: [],
    signedIn: true,
    csrf: "",
    message: null,
  }),
}));

afterEach(cleanup);
const css = (f: string) => readFileSync(`src/design/${f}`, "utf8");

describe("shared shell components emit the one system", () => {
  it("Button emits the editorial classes for each variant and size", async () => {
    await renderUi(
      <>
        <Button to="/a">Primary</Button>
        <Button to="/b" variant="secondary">
          Secondary
        </Button>
        <Button to="/c" variant="ghost" size="sm">
          Quiet
        </Button>
      </>,
    );
    expect(screen.getByRole("link", { name: "Primary" }).className).toMatch(
      /\bed-btn\b.*\bed-btn-primary\b/,
    );
    expect(screen.getByRole("link", { name: "Secondary" }).className).toMatch(
      /\bed-btn-secondary\b/,
    );
    const quiet = screen.getByRole("link", { name: "Quiet" }).className;
    expect(quiet).toMatch(/\bed-btn-quiet\b/);
    expect(quiet).toMatch(/\bed-btn-sm\b/);
  });
  it("Container and Card keep their one class", () => {
    const { container } = render(
      <Container>
        <Card>x</Card>
      </Container>,
    );
    expect(container.querySelector(".pp-container .pp-card")).not.toBeNull();
  });
});

describe("header: one nav item class for anchors and buttons", () => {
  it("every nav item, the More trigger and the Account trigger are .pp-navlink", async () => {
    await renderUi(<SiteHeader />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    const items = [
      ...within(nav).getAllByRole("link"),
      within(nav).getByRole("button", { name: /More/ }),
      screen.getByRole("button", { name: /Account/ }),
    ];
    expect(items).toHaveLength(5);
    for (const el of items) expect(el.className).toMatch(/\bpp-navlink\b/);
  });
  it("More opens and closes with aria-expanded and Escape", async () => {
    await renderUi(<SiteHeader />);
    const more = screen.getByRole("button", { name: /More/ });
    fireEvent.click(more);
    expect(more).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(more).toHaveAttribute("aria-expanded", "false");
  });
  it("the phone sheet groups Account sign-out choices in a closed disclosure", async () => {
    await renderUi(<SiteHeader />);
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    const sheet = document.getElementById("mobile-nav")!;
    const acct = sheet.querySelector("details.pp-sheet-acct") as HTMLDetailsElement;
    expect(acct).not.toBeNull();
    expect(acct.open).toBe(false);
    expect(within(acct).getByRole("link", { name: /Sign out and clear this device/ })).toBeTruthy();
  });
});

describe("shell stylesheet contracts", () => {
  const shell = css("shell.css");
  it("has ONE desktop breakpoint (64rem) and no 900px switch anywhere in the shared files", () => {
    expect(shell).toMatch(/--hd-desk|min-width: 64rem/);
    // the header and nav switch at 64rem only; the footer's own two-column layout starts at 48rem
    const nav = shell.slice(0, shell.indexOf("/* ---- Footer"));
    expect([...nav.matchAll(/min-width:\s*([\d.]+(?:px|rem))/g)].map((m) => m[1])).toEqual([
      "64rem",
    ]);
    for (const f of ["passport.css", "collections.css", "collections-v8.css", "editorial.css"])
      expect(css(f)).not.toMatch(
        /\.pp-(nav|account|menu-btn|sheet|first-link|restore-link)[^{]*\{/,
      );
  });
  it("nav items share one font, height and no padding (so the box gap is the text gap), with a bar for hover and active", () => {
    const start = shell.indexOf(".pp-navlink,");
    const rule = shell.slice(start, shell.indexOf("}", start));
    expect(rule).toMatch(/min-height:\s*var\(--hd-item-h\)/);
    expect(rule).toMatch(/padding:\s*0;/);
    expect(rule).toMatch(/font:\s*var\(--w-medium\) var\(--t-nav\)/);
    expect(rule).not.toMatch(/border-bottom/);
    expect(shell).toMatch(/--hd-nav-gap:\s*1\.875rem/);
    expect(shell).toMatch(/--hd-chev-gap:\s*0\.375rem/);
    expect(shell).toMatch(/\.pp-navlink:hover::after[\s\S]*?var\(--ed-surface-3\)/);
    expect(shell).toMatch(/\.pp-navlink\.active::after[\s\S]*?var\(--pp-red\)/);
    expect(shell).toMatch(/\.pp-nav \{[^}]*gap:\s*var\(--hd-nav-gap\)/);
  });
  it("the More menu opens under its own trigger, 0.75rem below it, clear of the header rule; Account is right-aligned", () => {
    expect(shell).toMatch(/--hd-menu-offset:\s*0\.75rem/);
    const list = shell.slice(shell.indexOf(".pp-more-list {"));
    expect(list.slice(0, list.indexOf("}"))).toMatch(
      /inset-inline-start:\s*0[\s\S]*top:\s*calc\(100% \+ var\(--hd-menu-offset\)\)/,
    );
    const acct = shell.slice(shell.indexOf(".pp-account-list {"));
    expect(acct.slice(0, acct.indexOf("}"))).toMatch(/inset-inline-end:\s*0/);
  });
  it("the header is a logo | nav | actions grid with the same 30px gap before Sign in as between nav items", () => {
    expect(shell).toMatch(
      /minmax\(max-content, 1fr\) auto auto;\s*column-gap:\s*var\(--hd-nav-gap\)/,
    );
  });
  it("editorial.css loads after shell.css and is the last shared file", () => {
    const entry = readFileSync("src/styles.css", "utf8");
    expect(entry.indexOf("design/shell.css")).toBeLessThan(entry.indexOf("design/editorial.css"));
    const order = [...entry.matchAll(/@import "\.\/design\/([\w-]+)\.css"/g)].map((m) => m[1]);
    expect(order.indexOf("editorial")).toBeGreaterThan(order.indexOf("interactions"));
    expect(order.slice(order.indexOf("editorial") + 1)).toEqual([
      "quiz-v12",
      "pages-v12",
      "card-lift",
    ]);
  });
  it("defines the type, layout and control tokens once, in editorial.css", () => {
    const ed = css("editorial.css");
    for (const t of [
      "--t-hero",
      "--t-h1",
      "--t-h2",
      "--t-h3",
      "--t-body",
      "--t-support",
      "--page-max",
      "--ed-col",
      "--ed-form",
      "--ed-read",
      "--c-h-primary",
      "--r-pill",
    ])
      expect(ed).toMatch(new RegExp(`${t}:`));
    // the container is one rule for both spellings
    expect(ed).toMatch(/\.pp-container,\s*\.container-page \{/);
    expect(css("passport.css")).toMatch(/--pp-radius:\s*var\(--ed-r\)/);
    expect(readFileSync("src/styles.css", "utf8")).not.toMatch(/@utility container-page/);
  });
  it("buttons: primary is 48px, everything else 44px, one radius", () => {
    const ed = css("editorial.css");
    expect(ed).toMatch(
      /\.ed-btn-primary,\s*\.pp-btn-primary \{[^}]*min-height:\s*var\(--c-h-primary\)/,
    );
    expect(ed).toMatch(/--c-h:\s*2\.75rem/);
    expect(ed).toMatch(/--c-h-primary:\s*3rem/);
  });
});
