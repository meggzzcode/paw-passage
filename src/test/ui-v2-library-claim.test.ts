import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LIBRARY_CLAIM_FLOOR, LIBRARY_CLAIM_TEXT } from "@/design/library-claim";

const MANIFEST = ".private/library-v2/generated/manifest.json";
describe("library claim wording", () => {
  it("is a floor, never an exact total", () => {
    expect(LIBRARY_CLAIM_TEXT).toBe(`${LIBRARY_CLAIM_FLOOR}+`);
  });
  it.skipIf(!existsSync(MANIFEST))(
    "does not outrun the generated content manifest (local file)",
    () => {
      const m = JSON.parse(readFileSync(MANIFEST, "utf8")) as {
        counts: { availableCores: number };
      };
      expect(m.counts.availableCores).toBeGreaterThanOrEqual(LIBRARY_CLAIM_FLOOR);
    },
  );
});
