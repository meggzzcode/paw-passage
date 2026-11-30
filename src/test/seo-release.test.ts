import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { breadcrumbLd, ORG_ID, ORG_LOGO_PATH } from "@/lib/seo";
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
  it("the Organization has a stable @id and the real brand icon as logo", () => {
    expect(ORG_ID).toMatch(/#organization$/);
    expect(readFileSync(`public${ORG_LOGO_PATH}`).length).toBeGreaterThan(1000);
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
