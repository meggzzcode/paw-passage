import { describe, expect, it } from "vitest";
import { distinctCount, isFullLibrary } from "@/components/collections/stats";
import { LIBRARY_CLAIM_MIN } from "@/config/brand";

const make = (n: number, slug: string) =>
  Array.from({ length: n }, () => ({ collections: [slug] as readonly string[] }));

describe("collection and world adventure counts", () => {
  it("prints adventure counts only for a library at or above the public claim", () => {
    expect(isFullLibrary(LIBRARY_CLAIM_MIN - 1)).toBe(false);
    expect(isFullLibrary(LIBRARY_CLAIM_MIN)).toBe(true);
  });

  it("hides the world count for a partial library instead of printing a misleading number", () => {
    expect(distinctCount(make(25, "a"), ["a"])).toBeNull();
  });

  it("counts an adventure that sits in two collections of a world once", () => {
    const all = [
      ...make(LIBRARY_CLAIM_MIN - 2, "other"),
      { collections: ["a", "b"] as readonly string[] },
      { collections: ["a"] as readonly string[] },
    ];
    expect(distinctCount(all, ["a", "b"])).toBe(2);
  });
});
