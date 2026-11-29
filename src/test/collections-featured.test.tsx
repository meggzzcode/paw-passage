import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { A1, A2, contentMock, renderUi } from "./collections-fixtures";
import { CuratedCollections } from "@/components/passport/CollectionsCurated";
import { _resetForTests } from "@/passport/local-store";

const base = contentMock.collections[0]!;
const mk = (slug: string, title: string) => ({ ...base, slug, title });
// The same two arrays are handed to the module and changed in place per test.
const data = vi.hoisted(() => ({ adventures: [] as unknown[], collections: [] as unknown[] }));
const setData = (adventures: unknown[], collections: unknown[]) => {
  data.adventures.splice(0, data.adventures.length, ...adventures);
  data.collections.splice(0, data.collections.length, ...collections);
};

vi.mock("@/passport/content", async () => {
  const f = await import("./collections-fixtures");
  return {
    ...f.contentMock,
    adventures: data.adventures,
    freeLibrary: () => data.adventures,
    collections: data.collections,
  };
});
vi.mock("@/passport/useEntitlement", () => ({
  useEntitlement: () => ({
    status: "entitled",
    premium: [],
    signedIn: false,
    csrf: "",
    message: null,
  }),
}));

beforeEach(() => {
  window.localStorage.clear();
  _resetForTests();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 0, 15)); // January: the evergreen "home-sweet-home" is the first choice
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const inRainy = { ...A1, collections: ["rainy-day-club"] };
const alsoRainy = { ...A2, collections: ["rainy-day-club"] };

describe("featured collection", () => {
  it("an empty feature gives way to another collection that has adventures", async () => {
    setData(
      [inRainy, alsoRainy],
      [mk("home-sweet-home", "Home Sweet Home"), mk("rainy-day-club", "Rainy Day Club")],
    );
    await renderUi(<CuratedCollections />);
    const feat = document.querySelector(".co-featured")!;
    expect(feat).not.toBeNull();
    expect(feat.textContent).toMatch(/Rainy Day Club/);
    expect(feat.textContent).not.toMatch(/Home Sweet Home/);
    // Two adventures is a partial library: its count is never printed (it would contradict the public claim).
    expect(feat.textContent).not.toMatch(/\d+ adventures?/);
  });

  it("a full library prints the true count on the feature", async () => {
    const many = Array.from({ length: 100 }, (_, i) => ({
      ...A1,
      id: `adv-bulk-${i}`,
      collections: ["rainy-day-club"],
    }));
    setData(many, [
      mk("home-sweet-home", "Home Sweet Home"),
      mk("rainy-day-club", "Rainy Day Club"),
    ]);
    await renderUi(<CuratedCollections />);
    const feat = document.querySelector(".co-featured")!;
    expect(feat.textContent).toMatch(/100 adventures/);
  });

  it("with no collection that has adventures, the feature is not shown", async () => {
    setData([], [mk("home-sweet-home", "Home Sweet Home"), mk("rainy-day-club", "Rainy Day Club")]);
    await renderUi(<CuratedCollections />);
    expect(document.querySelector(".co-featured")).toBeNull();
  });
});
