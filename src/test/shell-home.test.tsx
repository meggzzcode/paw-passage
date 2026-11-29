import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  exploreMore,
  freeNav,
  guidesLink,
  paidMore,
  paidNav,
  restoreLink,
  unlockCta,
} from "@/components/shell/nav-items";
import { homePromo } from "@/config/commercial";

describe("shell navigation", () => {
  it("free nav: browse, read, our story; the Passport is the one primary action", () => {
    expect(freeNav.map((n) => n.label)).toEqual([
      "Home",
      "Explore Adventures",
      "Journal",
      "Our Story",
    ]);
    expect(unlockCta).toEqual({ to: "/unlock", label: "Get your Adventure Passport" });
    expect(restoreLink).toEqual({ to: "/restore-access", label: "Sign in" });
  });
  it("paid nav: Discover, Collections, My Passport; the rest is secondary and has no upsell", () => {
    expect(paidNav.map((n) => n.label)).toEqual(["Discover", "Collections", "My Passport"]);
    expect(paidMore.map((n) => n.label)).toEqual([
      "Journal",
      "Our Story",
      "Settings and account",
      "Support",
    ]);
    for (const n of [...paidNav, ...paidMore]) expect(n.to).not.toBe("/unlock");
  });
  it("keeps Guides out of the primary nav but in the footer", () => {
    expect([...freeNav, ...paidNav].map((n) => n.label as string)).not.toContain("Guides");
    expect(readFileSync("src/components/shell/SiteFooter.tsx", "utf8")).toContain('"/guides"');
    expect(guidesLink.to).toBe("/guides");
    expect(exploreMore.map((n) => n.to)).toContain("/guides");
  });
  it("the footer links to the legal and about pages", () => {
    const src = readFileSync("src/components/shell/SiteFooter.tsx", "utf8");
    for (const p of ["/our-story", "/privacy", "/terms", "/affiliate-disclosure", "/contact"])
      expect(src).toContain(`"${p}"`);
    expect(src).toContain("Some links on this site are affiliate links");
  });
});

describe("homepage copy", () => {
  // The homepage copy lives in the one commercial config; the route reads it.
  const src =
    readFileSync("src/routes/index.tsx", "utf8") + readFileSync("src/config/commercial.ts", "utf8");
  it("leads with the adventure headline and one clear primary CTA", () => {
    expect(homePromo.eyebrow).toBe("Because every dog deserves a little adventure.");
    expect(`${homePromo.titleLead} ${homePromo.titleEm} ${homePromo.titleTail}`).toBe(
      "A passport full of little adventures for you and your dog.",
    );
    expect(homePromo.lede).toBe(
      "From cozy days at home to outdoor outings, discover activities tailored to your dog and turn everyday moments into memories worth keeping.",
    );
    expect(homePromo.ctaNote).toBe("No account or payment needed to try.");
    expect(homePromo.commercial).toBe("One payment of $19.99. Yours to keep.");
    expect(homePromo.primaryCta).toBe("Find your first adventure — free");
    expect(homePromo.collectionsCta).toBe("Explore adventures");
    expect(homePromo.secondaryCta).toBe("Get the full Passport — $19.99");
    expect(src).toContain("KEEP_LINE");
  });
  it("shows the price from the one offer constant, with no discount or unproven claim", () => {
    expect(src).toContain("offer.price");
    expect(src).toContain("offer.pricing");
    expect(readFileSync("src/routes/index.tsx", "utf8")).toContain("{price}");
    expect(src).not.toMatch(/\$\d|% off|\breviews?\b|customers|testimonial/i);
  });
  it("keeps the old slogan out of the hero", () => {
    expect(src).not.toMatch(/collect\s+adventures/i);
  });
});

import { WORLDS } from "@/passport/worlds";
import { collections } from "@/passport/content";

describe("collection worlds", () => {
  it("place every one of the collections in exactly one of six worlds", () => {
    expect(WORLDS).toHaveLength(6);
    const placed = WORLDS.flatMap((w) => [...w.slugs]);
    expect(new Set(placed).size).toBe(placed.length);
    expect(placed.sort()).toEqual(collections.map((c) => c.slug).sort());
    expect(placed).toHaveLength(25);
  });
});
