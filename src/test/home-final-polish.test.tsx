import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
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
import { BRAND } from "@/config/brand";

afterEach(cleanup);
const Home = Route.options.component as () => ReactNode;

describe("anonymous home page, final structure", () => {
  it("has the approved sections in order, one h1, free-first primary CTA and the paid option as secondary", () => {
    const { container } = render(<Home />);
    const ids = [...container.querySelectorAll("section[aria-labelledby]")].map((s) =>
      s.getAttribute("aria-labelledby"),
    );
    expect(ids).toEqual([
      "home-h1",
      "steps-h",
      "variety-h",
      "keepsake-h",
      "testers-h",
      "invite-h",
      "faq-h",
    ]);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    const primary = screen.getAllByRole("link", { name: BRAND.hero.primaryCtaFree });
    expect(primary[0]!.getAttribute("href")).toBe("/discover");
    expect(container.textContent).toContain("No account or payment needed to try.");
    expect(container.textContent).toContain("costs $19.99 once, with no recurring payments");
    const paid = screen.getAllByRole("link", { name: "Get the full Passport — $19.99" });
    expect(paid[0]!.getAttribute("href")).toBe("/unlock");
    expect(paid[0]!.className).toContain("ed-btn-quiet");
    expect(primary[0]!.className).toContain("ed-btn-primary");
  });
  it("shows the approved testimonials with a neutral rating summary, nothing labelled verified", () => {
    render(<Home />);
    expect(screen.getByTestId("early-testers")).toBeTruthy();
    expect(screen.getByTestId("rating-summary").textContent).toContain(
      "5.0 out of 5 from 10 early testers",
    );
    expect(document.body.textContent).not.toMatch(/verified|names changed/i);
  });
  it("uses none of the retired plan language", () => {
    render(<Home />);
    expect(document.body.textContent).not.toMatch(
      /free plan|premium plan|membership|\btier\b|monthly access|subscribe/i,
    );
  });
});

describe("final copy pass (V9)", () => {
  const home = readFileSync("src/routes/index.tsx", "utf8");
  it("states what the Passport is, uses the three steps and the everyday situations", () => {
    expect(home).toContain("Discover");
    expect(home).toContain("Experience");
    expect(home).toContain("Collect");
    expect(home).toContain("HOME_EXPLAIN");
    const cfg = readFileSync("src/config/commercial.ts", "utf8");
    expect(cfg).toContain("personal digital adventure journal");
    expect(cfg).toMatch(
      /Rainy afternoons, spontaneous outings, playful moments or quiet days at home/,
    );
  });
  it("the paid option is clearly available as a secondary action", () => {
    expect(home).toContain("homePromo.secondaryCta");
  });
});
