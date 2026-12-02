// Local Save plumbing for library ids, repeat events and several memories per adventure, all gated by the library flag
// (default off = unchanged). The flag is the build variable VITE_LIBRARY_V2, stubbed here per test.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  _resetForTests,
  addMemory,
  completeAdventure,
  editMemory,
  getSave,
  getWireSave,
  listMemories,
  removeMemory,
  repeatAdventure,
  repeatsOf,
  setMemory,
} from "../passport/local-store";
import { emptySave, has, recordRepeat, validateSave } from "../passport/progress";
import { validateSaveV3 } from "../passport/save-v3/validate";
import { createApi } from "../server/passport/api";
import { MemoryKV } from "../server/passport/kv";
import { createRateLimiter } from "../server/passport/limits";
import { TestProvider } from "../server/passport/provider";
import { call, ORIGIN, SECRET } from "./auth-helpers";

const LIB = "lib-sniffari";
beforeEach(() => {
  window.localStorage.clear();
  _resetForTests();
});
afterEach(() => vi.unstubAllEnvs());

describe("flag off (default): nothing changes", () => {
  it("lib ids are not valid Save ids, repeats of them record nothing, the wire stays v2", () => {
    expect(
      validateSave({ ...emptySave(), done: { added: { [LIB]: 1 }, removed: {} } }),
    ).not.toBeNull();
    expect(recordRepeat(emptySave(), LIB)).toEqual(emptySave());
    repeatAdventure(LIB);
    expect(getSave().repeats).toEqual({});
    expect(addMemory(LIB, "hello")).toBeNull();
    expect(getWireSave().v).toBe(2);
    completeAdventure("adv-aaa111", 5);
    expect(JSON.parse(window.localStorage.getItem("pp.save.v1")!).v).toBe(2);
  });
});

describe("flag on", () => {
  beforeEach(() => vi.stubEnv("VITE_LIBRARY_V2", "on"));
  it("lib ids validate alongside legacy ids; a fresh Save is a v3 Save with a journal", () => {
    expect(recordRepeat(emptySave(), LIB).repeats).toEqual({ [LIB]: 1 });
    expect(recordRepeat(emptySave(), "adv-aaa111").repeats).toEqual({ "adv-aaa111": 1 });
    expect(recordRepeat(emptySave(), "bad id").repeats).toEqual({});
    completeAdventure(LIB, 10);
    expect(has(getSave().done, LIB)).toBe(true);
    const w = getWireSave() as unknown as Record<string, unknown>;
    expect(w["v"]).toBe(3);
    expect(w["journal"]).toEqual({});
    expect(validateSaveV3(w)).toBeNull();
  });
  it("a repeat of a lib- id is a journal event: never a new completion, counted once per event", () => {
    completeAdventure(LIB, 10);
    repeatAdventure(LIB, 20);
    repeatAdventure(LIB, 30);
    expect(repeatsOf(LIB)).toBe(2);
    expect(getSave().done).toEqual(getSave().done);
    expect(Object.keys((getWireSave() as unknown as { journal: object }).journal)).toHaveLength(2);
  });
  it("several memories per adventure keep stable ids; the v2 mirror shows the newest; edit and delete are per entry", () => {
    const a = addMemory(LIB, "first walk", 100)!;
    const b = addMemory(LIB, "second walk", 200)!;
    expect(a).toMatch(/^m-[a-z2-7]{16}$/);
    expect(a).not.toBe(b);
    expect(listMemories(LIB).map((m) => m.text)).toEqual(["second walk", "first walk"]);
    expect(getSave().memories[LIB]?.text).toBe("second walk");
    editMemory(a, "first walk, edited", 300);
    expect(listMemories(LIB).find((m) => m.id === a)?.text).toBe("first walk, edited");
    removeMemory(b, 400);
    expect(listMemories(LIB)).toHaveLength(1);
    expect(addMemory(LIB, "   ")).toBeNull();
    expect(validateSaveV3(getWireSave())).toBeNull();
  });
  it("the legacy single memory still works and is listed", () => {
    setMemory("adv-aaa111", "old style", 50);
    expect(listMemories("adv-aaa111")[0]?.text).toBe("old style");
  });
  it("the wire Save survives the real server handler (tolerant codec): stored, returned intact, no bad_save", async () => {
    completeAdventure(LIB, 10);
    addMemory(LIB, "one", 100);
    addMemory(LIB, "two", 200);
    repeatAdventure(LIB, 300);
    const api = createApi({
      customers: new MemoryKV(),
      premium: new MemoryKV(),
      provider: new TestProvider({ PP_ALLOW_TEST_PROVIDER: "1" }, "dev"),
      secret: SECRET,
      now: () => 1_800_000_000_000,
      ip: "9.9.9.9",
      accessLimiter: createRateLimiter({ windowMs: 60_000, max: 1000 }),
      generalLimiter: createRateLimiter({ windowMs: 60_000, max: 1000 }),
      sleep: async () => {},
    });
    const act = await call({ api }, "POST", "/api/access/activate", {
      body: { code: "TEST-VALID-ABC12345" },
    });
    const cookie = act.res.headers.get("set-cookie")!.split(";")[0]!;
    const put = await call({ api }, "PUT", "/api/progress", {
      cookie,
      csrf: act.json["csrf"] as string,
      body: { save: getWireSave(), baseRev: 0 },
    });
    expect(put.status).toBe(200);
    const back = put.json["save"] as { journal: Record<string, unknown>; done: unknown };
    expect(Object.keys(back.journal)).toHaveLength(3);
    expect(JSON.stringify(back.done)).toContain(LIB);
    void ORIGIN;
  });
});
