// The public keepsake gallery: honest labels, fixed-ratio boxes, lazy images, credits on the editorial standards page, no screenshots.
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PhotoCredits } from "@/components/site/PhotoCredits";
import { PhotoFilterExamples } from "@/components/site/PhotoFilterExamples";
import { HOME_EXAMPLES, PURCHASE_EXAMPLES } from "@/components/site/keepsake-examples";

describe("keepsake gallery", () => {
  it("labels each pair 'Your photo' and 'Your keepsake' with lazy fixed-ratio images", () => {
    const { container } = render(<PhotoFilterExamples images={HOME_EXAMPLES} />);
    const items = container.querySelectorAll(".kx-item");
    expect(items).toHaveLength(HOME_EXAMPLES.length);
    for (const it of items) {
      expect(it.textContent).toContain("Your photo");
      expect(it.textContent).toContain("Your keepsake");
    }
    // the first four pairs (the first desktop rows) load eagerly, the rest lazily
    items.forEach((it, i) => {
      for (const img of it.querySelectorAll("img"))
        expect(img.getAttribute("loading")).toBe(i < 4 ? "eager" : "lazy");
    });
    for (const img of container.querySelectorAll("img")) {
      expect(img.getAttribute("alt")!.length).toBeGreaterThan(20);
      expect(Number(img.getAttribute("width"))).toBeGreaterThan(0);
      expect(Number(img.getAttribute("height"))).toBeGreaterThan(0);
    }
    for (const box of container.querySelectorAll<HTMLElement>(".kx-after .kx-box"))
      expect(box.style.aspectRatio).toMatch(/\d+ \/ \d+/);
  });

  it("shows no interface screenshot and keeps photographer credits off the gallery", () => {
    const { container } = render(<PhotoFilterExamples images={PURCHASE_EXAMPLES} compact />);
    expect(container.innerHTML).not.toMatch(/\/demo\//);
    expect(container.querySelector("details.kx-credits")).toBeNull();
    expect(container.textContent).not.toMatch(/Wikimedia/);
  });

  it("credits every photographer on the credits section", () => {
    const { container } = render(<PhotoCredits />);
    expect(container.textContent).toContain("CC0, via Wikimedia Commons");
    for (const e of PURCHASE_EXAMPLES) expect(container.textContent).toContain(e.credit!.author);
  });
});
