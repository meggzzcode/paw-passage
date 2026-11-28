import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "./collections-fixtures";
import { MyCollections } from "@/components/passport/CollectionsMine";
import { CollectionEditor } from "@/components/passport/CollectionEditor";
import { _resetForTests, getSave, newCollection, setProfile } from "@/passport/local-store";
import { listCollections } from "@/passport/progress";

vi.mock("@/passport/content", async () => (await import("./collections-fixtures")).contentMock);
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
});
afterEach(cleanup);

const rowTitles = () =>
  [...document.querySelectorAll(".co-row-title")].map((n) => n.textContent?.trim());

describe("auto-updating lists", () => {
  it("ideas are ready-made lists with a description and photo, filled with matching adventures", async () => {
    await renderUi(<MyCollections />);
    expect(screen.getByRole("heading", { name: "Start with an idea" })).toBeInTheDocument();
    for (const name of [
      "Rainy Days",
      "Adventures Under $10",
      "Gentle Golden Days",
      "Our Weekend Bucket List",
      "Five-Minute Adventures",
      "No-Car Adventures",
    ])
      expect(screen.getByRole("heading", { name })).toBeInTheDocument();
    expect(document.querySelectorAll(".lst-idea-img").length).toBe(6);
    expect(document.body.textContent).not.toMatch(/smart|hand-picked/i);
    fireEvent.click(screen.getByRole("button", { name: /Add & open Adventures Under \$10/ }));
    const [c] = listCollections(getSave());
    expect(c).toMatchObject({ kind: "handpicked", name: "Adventures Under $10" });
    // the ideas that already exist show "Open list" rather than a disabled dead end
    expect(screen.getAllByRole("link", { name: /Open list Adventures Under \$10/ }).length).toBe(2);
    expect(screen.queryByRole("button", { name: /Add & open Adventures Under \$10/ })).toBeNull();
  });

  it("an auto-updating list is a quiet extra with a plain explanation", async () => {
    await renderUi(<MyCollections />);
    const toggle = screen.getByRole("button", { name: /Want your list to fill itself\?/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/collects every adventure that fits the filters/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Auto-updating list name"), {
      target: { value: "Cheap and cheerful" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create an auto-updating list" }));
    expect(listCollections(getSave())[0]).toMatchObject({
      kind: "smart",
      name: "Cheap and cheerful",
      filters: {},
    });
  });

  it("uses the dog's name in the first idea", async () => {
    act(() => setProfile({ name: "Milo" }));
    await renderUi(<MyCollections />);
    expect(screen.getByRole("heading", { name: "Rainy Days with Milo" })).toBeInTheDocument();
  });

  it("members follow the saved filters and the dog's profile", async () => {
    newCollection({
      id: "col-smart001",
      kind: "smart",
      name: "Indoor",
      filters: { setting: "indoor" },
    });
    await renderUi(<CollectionEditor id="col-smart001" />);
    expect(screen.getAllByText(/This list fills itself/).length).toBeGreaterThan(0);
    expect(rowTitles().sort()).toEqual(["Blanket Fort Picnic", "Cozy Treasure Hunt"]);

    // the profile changes: Cozy Treasure Hunt is not for senior dogs, so it leaves the collection
    act(() => setProfile({ lifeStage: "senior" }));
    expect(rowTitles()).toEqual(["Blanket Fort Picnic"]);
    expect(screen.getByText("1 adventure · not done yet")).toBeInTheDocument();
  });

  it("editing the filters changes the members", async () => {
    newCollection({ id: "col-smart001", kind: "smart", name: "Anything", filters: {} });
    await renderUi(<CollectionEditor id="col-smart001" />);
    expect(rowTitles()).toHaveLength(4);
    fireEvent.change(screen.getByLabelText("Where"), { target: { value: "2" } }); // Outdoors
    fireEvent.click(screen.getByRole("button", { name: "Save filters" }));
    expect(listCollections(getSave())[0]).toMatchObject({ filters: { setting: "outdoor" } });
    expect(rowTitles().sort()).toEqual(["Backyard Safari", "Neighborhood Postcard Walk"]);
  });
});
