// Screens' action layer over the local Save with the library flag on: lib- ids, repeats and several memories per adventure
// (docs/PHASE6-INTEGRATION.md section 11). Synthetic ids only.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { _resetForTests, getSave } from "../passport/local-store";
import {
  addMemoryFor,
  editMemoryEntry,
  markComplete,
  memoryEntries,
  repeatCountOf,
} from "../passport/v2-ui/save-actions";
import { previewSynopsis } from "../passport/v2-ui/view-model";

const ID = "lib-synthetic-walk";
beforeEach(() => {
  window.localStorage.clear();
  _resetForTests();
  vi.stubEnv("VITE_LIBRARY_V2", "on");
});
afterEach(() => vi.unstubAllEnvs());

describe("local Save with library ids", () => {
  it("first completion, then a repeat that adds no unique credit", () => {
    expect(markComplete(ID, 1000)).toBe("first");
    expect(markComplete(ID, 2000)).toBe("repeat");
    expect(repeatCountOf(ID)).toBe(1);
    expect(Object.keys(getSave().done.added)).toEqual([ID]);
  });
  it("keeps several memories per adventure and edits one by id", () => {
    markComplete(ID, 1000);
    addMemoryFor(ID, "first memory");
    addMemoryFor(ID, "second memory");
    const list = memoryEntries().filter((m) => m.adventure === ID);
    expect(list.map((m) => m.text).sort()).toEqual(["first memory", "second memory"]);
    editMemoryEntry(
      list.find((m) => m.text === "first memory")!,
      "first, edited",
    );
    expect(
      memoryEntries()
        .map((m) => m.text)
        .sort(),
    ).toEqual(["first, edited", "second memory"]);
  });
});

describe("preview synopsis", () => {
  it("cuts at a sentence boundary, never mid-sentence", () => {
    const long = `${"word ".repeat(30).trim()}. ${"more ".repeat(30).trim()}.`;
    expect(previewSynopsis(long).endsWith(".")).toBe(true);
  });
});
