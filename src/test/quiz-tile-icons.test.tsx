// Regression: quiz tiles render a real icon (svg), never the icon key as visible text.
import { cleanup, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { renderUi } from "./collections-fixtures";
import { FreeStarter } from "@/components/passport/FreeStarter";
import { APP_ICONS } from "@/components/ui/AppIcon";
import { TILE_ICON } from "@/components/passport/IntroQuiz";
import { PLACE_OPTIONS, PREF_OPTIONS } from "@/passport/context";
import { _resetForTests } from "@/passport/local-store";

describe("quiz tile icons", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    _resetForTests();
  });
  afterEach(cleanup);

  it("every icon key used by a tile or chip is a real icon (no silent paw fallback)", () => {
    const keys = [
      ...Object.values(TILE_ICON),
      ...PLACE_OPTIONS.map((o) => o.icon),
      ...PREF_OPTIONS.map((o) => o.icon),
    ];
    expect(keys.length).toBeGreaterThan(20);
    for (const k of keys) expect(Object.keys(APP_ICONS), k).toContain(k);
  });

  it("every tile with an icon slot holds an svg and no raw icon key text", async () => {
    await renderUi(<FreeStarter />);
    const slots = Array.from(document.querySelectorAll(".pa-chip-emoji"));
    expect(slots.length).toBeGreaterThan(0);
    for (const s of slots) {
      expect(s.querySelector("svg"), s.parentElement?.textContent ?? "").not.toBeNull();
      expect((s.textContent ?? "").trim()).toBe("");
    }
    const tiles = screen.getAllByRole("button").filter((b) => b.querySelector(".pa-chip-emoji"));
    for (const t of tiles) expect(t.textContent ?? "").not.toMatch(/^[a-z][a-z-]+[A-Z]?[A-Za-z]*$/);
  });
});
