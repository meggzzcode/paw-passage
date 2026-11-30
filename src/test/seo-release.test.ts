import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { breadcrumbLd, ORG_ID } from "@/lib/seo";
import { collections } from "@/passport/content";
import { sitemapEntries } from "@/lib/sitemap-entries";

describe("SEO release", () => {
  it("every BreadcrumbList starts with Home at position 1, once", () => {
    const ld = JSON.parse(breadcrumbLd([{ name: "FAQ", path: "/faq" }]).children);
    expect(ld.itemListElement[0]).toMatchObject({ position: 1, name: "Home" });
    expect(ld.itemListElement[1]).toMatchObject({ position: 2, name: "FAQ" });
    const again = JSON.parse(
      breadcrumbLd([
        { name: "Home", path: "/" },
        { name: "FAQ", path: "/faq" },
      ]).children,
    );
    expect(again.itemListElement).toHaveLength(2);
  });
  it("the Organization has a stable @id and no logo property (no owner-supplied logo file)", () => {
    expect(ORG_ID).toBe("https://www.pawsandpassage.com/#organization");
    expect(readFileSync("src/routes/__root.tsx", "utf8")).not.toMatch(/logo\s*:/);
  });
  it("robots.txt is exactly the approved text (technical handoff section 3)", () => {
    const t = readFileSync("public/robots.txt", "utf8");
    const groups = t.trim().split(/\n\n/);
    expect(groups).toHaveLength(13);
    for (const ua of ["OAI-SearchBot", "Claude-SearchBot", "PerplexityBot", "Applebot"])
      expect(t).toContain(`User-agent: ${ua}\nAllow: /\n`);
    for (const ua of ["GPTBot", "ClaudeBot", "Applebot-Extended"])
      expect(t).toContain(`User-agent: ${ua}\nDisallow: /\n`);
  });
  it("the collection /collections/our-story is named Life Together", () => {
    const c = collections.find((x) => x.slug === "our-story");
    expect(c?.title).toBe("Life Together");
    expect(c?.description).toBe(
      "Celebrate the little moments, favorite memories and special occasions that make your life together uniquely yours.",
    );
  });
  it("sitemap lastmod values are genuine dates only", () => {
    for (const e of sitemapEntries())
      if (e.lastmod) expect(e.lastmod).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
