// The My lists journey end to end through a real (memory) router: create, ready-made idea, immediate open with a
// confirmation inside the list screen, add/remove/rename/delete, and the saved/list data being the same data.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { A1, A2, A3 } from "./collections-fixtures";
import { MyCollections } from "@/components/passport/CollectionsMine";
import { CollectionEditor } from "@/components/passport/CollectionEditor";
import { AddToCollection } from "@/components/passport/AddToCollection";
import { listStatusText } from "@/components/passport/collections-shared";
import { _resetForTests, getSave, newCollection, saveForLater } from "@/passport/local-store";
import { listCollections, members } from "@/passport/progress";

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

function Editor() {
  const { id } = detail.useParams();
  return <CollectionEditor id={id} />;
}
const root = createRootRoute();
const index = createRoute({ getParentRoute: () => root, path: "/", component: MyCollections });
const detail = createRoute({
  getParentRoute: () => root,
  path: "/collections/mine/$id",
  component: Editor,
});
async function open(path = "/") {
  const router = createRouter({
    routeTree: root.addChildren([index, detail]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await act(async () => {
    render(<RouterProvider router={router} />);
  });
  return router;
}

beforeEach(() => {
  window.localStorage.clear();
  _resetForTests();
});
afterEach(cleanup);

describe("plain-language list status", () => {
  it("never says '0 of 10 done'", () => {
    expect(listStatusText(10, 0)).toBe("10 adventures · none done yet");
    expect(listStatusText(10, 3)).toBe("10 adventures · 3 done");
    expect(listStatusText(10, 10)).toBe("10 adventures · all done");
    expect(listStatusText(1, 0)).toBe("1 adventure · not done yet");
    expect(listStatusText(0, 0)).toBe("No adventures yet");
  });
});

describe("My lists journey", () => {
  it("Add & open opens the populated list with a confirmation inside that screen", async () => {
    const router = await open();
    fireEvent.click(screen.getByRole("button", { name: /Add & open Five-Minute Adventures/ }));
    await act(async () => {});
    const [c] = listCollections(getSave());
    expect(c).toMatchObject({ kind: "handpicked", name: "Five-Minute Adventures" });
    expect(c!.kind === "handpicked" && c!.ids.length).toBeGreaterThan(0);
    expect(router.state.location.pathname).toBe(`/collections/mine/${c!.id}`);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Five-Minute Adventures" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Added “Five-Minute Adventures” to My lists/)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Back to My lists/ }).length).toBeGreaterThan(0);
    expect(screen.getByText(/adventures · none done yet/)).toBeInTheDocument();
  });

  it("creating a list asks only for a name and opens it; an empty name creates and opens nothing", async () => {
    const router = await open();
    fireEvent.click(screen.getByRole("button", { name: "Create a list" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/Give your list a name/);
    expect(listCollections(getSave())).toHaveLength(0);
    expect(router.state.location.pathname).toBe("/");
    fireEvent.change(screen.getByLabelText("List name"), { target: { value: "Our Sundays" } });
    fireEvent.click(screen.getByRole("button", { name: "Create a list" }));
    await act(async () => {});
    expect(
      await screen.findByRole("heading", { level: 1, name: "Our Sundays" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Your list “Our Sundays” is ready/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Find adventures to add" })).toBeInTheDocument();
  });

  it("the confirmation does not come back when the list is revisited", async () => {
    newCollection({ id: "col-abcd1234", kind: "handpicked", name: "Old", ids: [A1.id] });
    await open("/collections/mine/col-abcd1234");
    expect(screen.queryByText(/is ready/)).toBeNull();
  });

  it("existing lists are obvious cards with Open list and a chevron", async () => {
    newCollection({
      id: "col-abcd1234",
      kind: "handpicked",
      name: "Weekend List",
      ids: [A1.id, A3.id],
    });
    await open();
    const card = screen.getByRole("heading", { name: "Weekend List" }).closest("li")!;
    const link = within(card).getByRole("link", { name: /Open list/ });
    expect(link).toHaveAttribute("href", "/collections/mine/col-abcd1234");
    expect(link.querySelector("svg")).not.toBeNull();
    expect(card).toHaveTextContent("2 adventures · none done yet");
  });

  it("remove shows a confirmation at the top; the list reopens with its adventures after a reload", async () => {
    newCollection({ id: "col-abcd1234", kind: "handpicked", name: "Two", ids: [A1.id, A2.id] });
    await open("/collections/mine/col-abcd1234");
    fireEvent.click(screen.getAllByRole("button", { name: /^Remove/ })[0]!);
    expect(screen.getByText(/Removed “Cozy Treasure Hunt” from this list/)).toBeInTheDocument();
    cleanup();
    await open("/collections/mine/col-abcd1234");
    expect(screen.getByText("1 adventure · not done yet")).toBeInTheDocument();
  });

  it("saving stays separate: Add to list is optional, confirmed, and uses the same saved data", async () => {
    newCollection({ id: "col-abcd1234", kind: "handpicked", name: "Picnics", ids: [] });
    act(() => saveForLater(A2.id));
    await open();
    cleanup();
    const router = createRouter({
      routeTree: createRootRoute({
        component: () => <AddToCollection adventureId={A2.id} title={A2.title} />,
      }),
      history: createMemoryHistory({ initialEntries: ["/"] }),
    });
    await act(async () => {
      render(<RouterProvider router={router} />);
    });
    fireEvent.click(screen.getByRole("button", { name: /Add to list/ }));
    fireEvent.click(screen.getByRole("button", { name: /Picnics/ }));
    expect(screen.getByRole("status")).toHaveTextContent(/Added to “Picnics”/);
    const picnics = listCollections(getSave())[0]!;
    expect(picnics.kind === "handpicked" && picnics.ids).toEqual([A2.id]);
    // the saved set is untouched by adding to a list, and the list does not copy adventure data
    expect(members(getSave().saved)).toEqual([A2.id]);
    expect(screen.getByText(/In Picnics/)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Open list/ }).length).toBeGreaterThan(0);
  });
});
