import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { EarlyTesters, RatingSummary } from "@/components/site/EarlyTesters";
import {
  TESTIMONIALS,
  RATING_SUMMARY_MIN,
  parseTestimonials,
  pickByTopic,
  publishable,
  ratingSummary,
  type Testimonial,
} from "@/config/testimonials";
import { BRAND } from "@/config/brand";

afterEach(cleanup);

// Clearly marked test fixtures: they are only passed in as props and are never part of the shipped content.
const FIXTURE = (i: number, over: Partial<Testimonial> = {}): Testimonial => ({
  id: `fixture-${i}`,
  text: `FIXTURE words ${i}`,
  displayName: `FIXTURE NAME ${i}`,
  approved: true,
  rating: 5,
  topic: i === 1 ? "value" : "other",
  ...over,
});
const many = (n: number) => Array.from({ length: n }, (_, i) => FIXTURE(i + 1));

describe("testimonials content", () => {
  it("ships the ten owner-approved entries, text and rating intact, no label or relationship line", () => {
    expect(TESTIMONIALS).toHaveLength(10);
    for (const t of TESTIMONIALS) {
      expect(t.approved).toBe(true);
      expect(t.rating).toBe(5);
      expect(t.displayName.trim()).not.toBe("");
      expect(t.label).toBeUndefined();
      expect(t.disclosure).toBeUndefined();
    }
    expect(TESTIMONIALS[4]!.text).toBe(
      "The photo keepsakes are probably my favorite part. Such a cute way to remember our adventures together!",
    );
  });
  it("keeps an entry hidden unless approved AND it has words AND a display name", () => {
    const base = FIXTURE(1);
    expect(publishable([{ ...base, approved: false }])).toEqual([]);
    expect(publishable([{ ...base, displayName: " " }])).toEqual([]);
    expect(publishable([{ ...base, text: "" }])).toEqual([]);
    expect(publishable([base])).toHaveLength(1);
  });
  it("parses the CMS file defensively", () => {
    expect(parseTestimonials("not: [valid")).toEqual([]);
    expect(parseTestimonials("reviews: 3")).toEqual([]);
    const [a] = parseTestimonials(
      "reviews:\n  - {id: x, displayName: A, text: Hi, rating: 9, approved: 'true'}\n",
    );
    expect(a!.approved).toBe(false);
    expect(a!.rating).toBeUndefined();
  });
});

describe("rendering", () => {
  it("renders nothing at all with zero approved entries", () => {
    for (const entries of [[], many(3).map((e) => ({ ...e, approved: false }))]) {
      expect(render(<EarlyTesters entries={entries} framed summary />).container.innerHTML).toBe(
        "",
      );
      expect(render(<EarlyTesters entries={entries} compact summary />).container.innerHTML).toBe(
        "",
      );
      expect(render(<RatingSummary entries={entries} />).container.innerHTML).toBe("");
      cleanup();
    }
  });
  it("shows words, display name and stars; no label, 'verified' or privacy note unless supplied", () => {
    render(<EarlyTesters entries={[FIXTURE(1)]} />);
    expect(screen.getByRole("heading", { name: BRAND.testersHeading })).toBeTruthy();
    expect(document.body.textContent).toContain("FIXTURE NAME 1");
    expect(document.body.textContent).not.toMatch(/verified|early tester|names changed/i);
    expect(screen.getByRole("img", { name: "5 out of 5 stars" })).toBeTruthy();
  });
  it("shows an optional label and relationship only when the entry has them", () => {
    render(<EarlyTesters entries={[FIXTURE(1, { label: "LABEL X", disclosure: "REL Y" })]} />);
    expect(document.body.textContent).toContain("FIXTURE NAME 1, LABEL X (REL Y)");
  });
  it("the purchase selection is two to three cards, preferring its topics", () => {
    const { container } = render(<EarlyTesters entries={many(10)} compact />);
    const n = container.querySelectorAll("li").length;
    expect(n).toBeGreaterThanOrEqual(2);
    expect(n).toBeLessThanOrEqual(3);
    expect(pickByTopic(many(10))[0]!.topic).toBe("value");
  });
});

describe("rating summary threshold", () => {
  it("appears only from the threshold, neutral wording", () => {
    expect(RATING_SUMMARY_MIN).toBe(10);
    expect(ratingSummary(many(9))).toBeNull();
    expect(ratingSummary(many(10))).toEqual({ average: 5, count: 10 });
    expect(render(<RatingSummary entries={many(9)} />).container.innerHTML).toBe("");
    cleanup();
    render(<RatingSummary entries={many(10)} />);
    expect(screen.getByTestId("rating-summary").textContent).toContain(
      "5.0 out of 5 from 10 early testers",
    );
    expect(document.body.textContent).not.toMatch(/verified|purchaser/i);
  });
  it("does not count unapproved or unrated entries", () => {
    const e = [
      ...many(9),
      FIXTURE(10, { approved: false }),
      { id: "f11", text: "FIXTURE words 11", displayName: "FIXTURE NAME 11", approved: true },
    ];
    expect(ratingSummary(e)).toBeNull();
  });
});

describe("show more", () => {
  const visible = (c: HTMLElement) =>
    Array.from(c.querySelectorAll("li")).filter((l) => !l.classList.contains("tm-extra"));
  it("renders all 10 in the DOM, shows 6, and an arrow button reveals the rest", () => {
    const { container } = render(<EarlyTesters entries={many(10)} framed summary />);
    expect(container.querySelectorAll("li")).toHaveLength(10);
    expect(visible(container)).toHaveLength(6);
    const btn = screen.getByRole("button", { name: "See 4 more" });
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    expect(btn.getAttribute("aria-controls")).toBe("testers-list");
    expect(btn.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    fireEvent.click(btn);
    expect(visible(container)).toHaveLength(10);
    const back = screen.getByRole("button", { name: "Show fewer" });
    expect(back.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(back);
    expect(visible(container)).toHaveLength(6);
  });
  it("has no button at 6 or fewer, none on the compact selection, and nothing for zero", () => {
    render(<EarlyTesters entries={many(6)} />);
    expect(screen.queryByRole("button")).toBeNull();
    cleanup();
    render(<EarlyTesters entries={many(10)} compact />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(document.querySelectorAll("li")).toHaveLength(3);
    cleanup();
    expect(render(<EarlyTesters entries={[]} framed summary />).container.innerHTML).toBe("");
  });
  it("ships all ten real entries on the home page with the control", () => {
    const { container } = render(<EarlyTesters framed summary />);
    expect(container.querySelectorAll("li")).toHaveLength(10);
    expect(screen.getByRole("button", { name: "See 4 more" })).toBeTruthy();
  });
  it("styles the control with a 44px target and a visible focus ring", () => {
    const css = readFileSync("src/design/home-v9.css", "utf8");
    expect(css).toMatch(/\.tm-more\s*{[^}]*min-height: 44px/);
    expect(css).toMatch(/\.tm-more:focus-visible/);
  });
});

describe("mounting", () => {
  it("is on the home page and /unlock, with no placeholder text or privacy note in the source", () => {
    expect(readFileSync("src/routes/index.tsx", "utf8")).toContain("<EarlyTesters");
    expect(readFileSync("src/routes/unlock.tsx", "utf8")).toContain("<EarlyTesters");
    for (const f of [
      "src/components/site/EarlyTesters.tsx",
      "src/config/testimonials.ts",
      "content/testimonials.yml",
    ]) {
      const t = readFileSync(f, "utf8");
      expect(t).not.toMatch(/lorem|placeholder|coming soon|TODO/i);
      expect(t).not.toMatch(/names changed for privacy/i);
    }
  });
});
