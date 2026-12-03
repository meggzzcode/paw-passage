import { describe, expect, it } from "vitest";
import imageMap from "@/passport/library/image-map.json";
import { adventureImage, IMAGE_GAPS_WITHOUT_FALLBACK } from "@/design/v2/adventure-images";
import { EXAMPLE_ADVENTURES } from "@/components/site/v2/home-content";

describe("image gaps stay explicit gaps (no inaccurate stand-in photo)", () => {
  const mapGaps = Object.entries(imageMap.entries)
    .filter(([, e]) => e.status === "gap")
    .map(([id]) => id)
    .sort();
  it("the image map has the nine named gaps", () => {
    expect(mapGaps).toEqual(
      [
        "lib-mystery-afternoon",
        "lib-park-play-day",
        "lib-play-style-menu",
        "lib-nosework-night",
        "lib-teach-me-something-new",
        "lib-living-room-campout",
        "lib-indoor-activity-arcade",
        "lib-seven-minutes-together",
        "lib-firsts-jar",
      ].sort(),
    );
  });
  it("every gap resolves to no image, and the UI list equals the map gaps", () => {
    expect([...IMAGE_GAPS_WITHOUT_FALLBACK].sort()).toEqual(mapGaps);
    for (const id of mapGaps) expect(adventureImage(id)).toBeNull();
  });
  it("home example cards for gap activities carry no picture; no stale ball alt text", () => {
    for (const e of EXAMPLE_ADVENTURES) {
      if (/park-play-day|nosework|living-room-campout/.test(e.id)) expect(e.image).toBeNull();
      expect(e.image?.alt ?? "").not.toMatch(/\bball\b/i);
    }
  });
});
