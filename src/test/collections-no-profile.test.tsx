// A paid account with no dog profile yet: every adventure that needs a fact we do not have is "to confirm", which must
// never read as "0 suit your dog". Wording and filtering by suitability start only once a profile exists, and a
// profiled dog is still filtered exactly as before.
import { act, cleanup, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adv, contentMock, renderUi } from "./collections-fixtures";
import { CuratedDetail } from "@/components/passport/CollectionsCurated";
import { CollectionsLanding } from "@/components/collections/CollectionsLanding";
import { _resetForTests, setProfile } from "@/passport/local-store";

vi.mock("@/passport/content", async () => {
  const m = await import("./collections-fixtures");
  const road = (id: string, title: string) =>
    m.adv(id, title, { collections: ["road-trip-adventures"], transport: "car" });
  const library = [
    ...m.LIBRARY,
    road("adv-rrr111", "Lakeside Picnic Drive"),
    road("adv-rrr222", "Rest Stop Sniff"),
  ];
  return { ...m.contentMock, adventures: library, freeLibrary: () => library };
});

vi.mock("@/passport/useEntitlement", () => ({
  useEntitlement: () => ({
    status: "entitled",
    premium: [],
    signedIn: true,
    csrf: "",
    message: null,
  }),
}));

const road = () => contentMock.collections.find((c) => c.slug === "road-trip-adventures")!;

beforeEach(() => {
  window.localStorage.clear();
  _resetForTests();
});
afterEach(cleanup);

describe("collection with no dog profile", () => {
  it("shows the total and lists every adventure, with no suit wording and no zero", async () => {
    await renderUi(<CuratedDetail c={road()} />);
    expect(screen.getByText(/2 adventures in this collection\./)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\d+ suit /);
    expect(document.body.textContent).not.toMatch(/None of the/);
    expect(screen.getAllByText("Lakeside Picnic Drive")[0]).toBeInTheDocument();
    expect(screen.getAllByText("Rest Stop Sniff")[0]).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Answer a few questions" })).toBeInTheDocument();
  });

  it("landing rows show the total only", async () => {
    await renderUi(<CollectionsLanding />);
    expect(document.body.textContent).not.toMatch(/\d+ suit /);
  });
});

describe("collection with a dog profile", () => {
  it("still filters by suitability: a dog that does not ride in cars sees none, and the line stays honest", async () => {
    act(() => setProfile({ lifeStage: "adult", carTravel: "no" }));
    await renderUi(<CuratedDetail c={road()} />);
    expect(screen.queryByText("Lakeside Picnic Drive")).toBeNull();
    expect(screen.getByText(/2 adventures in this collection\./)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\b0 suit\b/);
    expect(
      screen.getByText(/None of the 2 adventures in this collection suit what we know/),
    ).toBeInTheDocument();
  });

  it("an adventure still to confirm (car unknown) stays out of the list", async () => {
    act(() => setProfile({ lifeStage: "adult" }));
    await renderUi(<CuratedDetail c={road()} />);
    expect(screen.queryByText("Lakeside Picnic Drive")).toBeNull();
    expect(document.body.textContent).not.toMatch(/\b0 suit\b/);
  });
});
