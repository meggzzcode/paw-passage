// Phase 6 integration, client side: the N-1 tolerant reader in local-store/sync (a v3 Save is carried, never dropped), account-scoped
// browser storage (pp.<tag>.*), the one-time legacy migration for the signed-in account only, and stale-response dropping on a
// shared device. jsdom localStorage; the server is a plain fake. Nothing here is a real browser, bfcache or second tab.
import { beforeEach, describe, expect, it } from "vitest";
import {
  _resetForTests,
  completeAdventure,
  getSave,
  getWireSave,
  mergeRemote,
  storageKey,
} from "../passport/local-store";
import { activateAccountScope, migrateLegacySave } from "../passport/account-scope";
import {
  _resetScopeForTests,
  beginRequest,
  enterAccount,
  getScope,
  isCurrent,
} from "../passport/isolation";
import { wipeCustomerData, _resetOwnerForTests } from "../passport/device-owner";
import { members, emptySave, type Save } from "../passport/progress";
import { emptySaveV3 } from "../passport/save-v3/upgrade";
import { SyncController } from "../passport/sync";

const A = "a".repeat(16);
const B = "b".repeat(16);
// A valid v3 record (validated in full by the tolerant reader).
const v3 = (extra: Record<string, unknown> = {}) =>
  ({ ...emptySaveV3(), ...extra }) as unknown as Save;
// A record from a NEWER app (v4): fields this app does not know are carried through unvalidated.
const v4 = (extra: Record<string, unknown>) =>
  ({ ...emptySaveV3(), v: 4, ...extra }) as unknown as Save;

beforeEach(() => {
  window.localStorage.clear();
  _resetScopeForTests();
  _resetForTests();
  _resetOwnerForTests();
});

describe("N-1 tolerant reader in the local store", () => {
  it("reads a v3 Save, edits it and writes it back with every unknown field intact", () => {
    window.localStorage.setItem(
      "pp.save.v1",
      JSON.stringify(v4({ futureField: { stamps: ["x"] } })),
    );
    expect(members(getSave().done)).toEqual([]);
    completeAdventure("adv-aaa111", 5000);
    const stored = JSON.parse(window.localStorage.getItem("pp.save.v1")!);
    expect(stored.v).toBe(4);
    expect(stored.journal).toBeDefined();
    expect(stored.futureField).toEqual({ stamps: ["x"] });
    expect(JSON.stringify(stored.done)).toContain("adv-aaa111");
  });
  it("carries unknown fields from the server copy and puts them on the wire", () => {
    mergeRemote(v4({ futureField: { a: 1 } }));
    expect((getWireSave() as unknown as Record<string, unknown>)["journal"]).toBeTruthy();
    expect((getWireSave() as unknown as Record<string, unknown>)["futureField"]).toEqual({ a: 1 });
    expect(getWireSave().v).toBe(4);
  });
  it("a valid v3 Save round-trips through edit and storage as v3 (journal kept)", () => {
    window.localStorage.setItem("pp.save.v1", JSON.stringify(v3()));
    completeAdventure("adv-aaa111", 5000);
    const stored = JSON.parse(window.localStorage.getItem("pp.save.v1")!);
    expect(stored.v).toBe(3);
    expect(stored.journal).toBeDefined();
  });
  it("a plain v2 Save stays v2 (no extras, no version change)", () => {
    completeAdventure("adv-aaa111", 5000);
    expect(JSON.parse(window.localStorage.getItem("pp.save.v1")!).v).toBe(2);
  });
});

describe("account-scoped storage and the one-time legacy migration", () => {
  it("a free visitor keeps the legacy key; a signed-in account gets pp.<tag>.save.v1", () => {
    expect(storageKey()).toBe("pp.save.v1");
    enterAccount(A);
    expect(storageKey()).toBe(`pp.${A}.save.v1`);
    completeAdventure("adv-aaa111", 5000);
    expect(window.localStorage.getItem("pp.save.v1")).toBeNull();
    expect(window.localStorage.getItem(`pp.${A}.save.v1`)).toContain("adv-aaa111");
  });
  it("claimed/same: the legacy Save moves into THIS account once (merged, legacy removed)", () => {
    window.localStorage.setItem("pp.save.v1", JSON.stringify(v3()));
    activateAccountScope(A, "claimed");
    expect(window.localStorage.getItem("pp.save.v1")).toBeNull();
    expect(JSON.parse(window.localStorage.getItem(`pp.${A}.save.v1`)!).journal).toBeTruthy();
    expect(migrateLegacySave(A)).toBe("nothing"); // one-time
  });
  it("conflict: another customer's legacy records are never migrated or readable by the new account", () => {
    const mine = emptySave();
    window.localStorage.setItem(
      "pp.save.v1",
      JSON.stringify({ ...mine, done: { "adv-aaa111": 1 } }),
    );
    activateAccountScope(B, "conflict");
    expect(getScope().tag).toBe(B);
    expect(members(getSave().done)).toEqual([]);
    expect(window.localStorage.getItem(`pp.${B}.save.v1`)).toBeNull();
    expect(window.localStorage.getItem("pp.save.v1")).toContain("adv-aaa111"); // untouched, not merged
  });
  it("switching accounts purges the earlier account's namespace before the next renders", () => {
    enterAccount(A);
    completeAdventure("adv-aaa111", 5000);
    enterAccount(B);
    expect(window.localStorage.getItem(`pp.${A}.save.v1`)).toBeNull();
    expect(members(getSave().done)).toEqual([]);
  });
  it("an invalid or missing owner tag never enters a scope", () => {
    activateAccountScope("not a tag!", "claimed");
    activateAccountScope(undefined, "same");
    expect(getScope().tag).toBeNull();
  });
  it("clearing the device removes the earlier owner's and the current namespace too", () => {
    window.localStorage.setItem("pp.owner.v1", A);
    window.localStorage.setItem(`pp.${A}.save.v1`, "{}");
    enterAccount(B);
    completeAdventure("adv-aaa111", 5000);
    wipeCustomerData();
    const left = Object.keys({ ...window.localStorage }).filter(
      (k) => k.startsWith("pp.") && !k.includes("bus"),
    );
    expect(left.filter((k) => k.startsWith(`pp.${A}.`) || k.startsWith(`pp.${B}.`))).toEqual([]);
  });
});

describe("sync drops a response that arrives after the account changed", () => {
  it("does not apply account A's server copy once B is in scope", async () => {
    enterAccount(A);
    let release!: (r: Response) => void;
    const applied: Save[] = [];
    const c = new SyncController({
      fetch: () => new Promise<Response>((res) => (release = res)),
      getSave: () => emptySave(),
      mergeRemote: (s) => applied.push(s),
      getCsrf: () => "c",
      refreshCsrf: async () => "c",
      onSignedOut: () => {},
      csrfHeader: "x-pp-csrf",
      begin: beginRequest,
      current: (t) => isCurrent(t as ReturnType<typeof beginRequest>),
    });
    const started = c.start();
    enterAccount(B); // the account changes while the request is in flight
    release(
      new Response(
        JSON.stringify({ ok: true, save: { ...emptySave(), done: { "adv-aaa111": 1 } }, rev: 3 }),
      ),
    );
    await started;
    expect(applied).toHaveLength(0);
  });
});

import {
  movementFromLegacyMobility,
  parseProfileCompat,
  upgradeLegacyProfile,
} from "../passport/v2/profile-legacy";
import { emptyProfile, ProfileSchema } from "../passport/v2/profile";
import { validateSaveV3 } from "../passport/save-v3/validate";

describe("ProfileV2 owner.movement: one shared schema, legacy owner.mobility read conservatively", () => {
  const legacy = (mobility: string) => {
    const p = emptyProfile() as unknown as { owner: Record<string, unknown> };
    const { movement: _m, ...rest } = p.owner;
    void _m;
    return { ...p, owner: { ...rest, mobility } };
  };
  it("maps only what the old value clearly implies; ambiguous is unknown and nothing becomes 'no'", () => {
    expect(movementFromLegacyMobility("long-walk")).toMatchObject({
      standing: "yes",
      brief_walking: "yes",
      sustained_walking: "yes",
      floor: "unknown",
      stairs: "unknown",
    });
    expect(movementFromLegacyMobility("short-walk")).toMatchObject({
      brief_walking: "yes",
      sustained_walking: "unknown",
    });
    expect(movementFromLegacyMobility("minimal-walking")).toMatchObject({
      standing: "yes",
      brief_walking: "unknown",
    });
    for (const m of ["seated", "unknown", "weird", undefined])
      expect(Object.values(movementFromLegacyMobility(m))).toEqual(Array(5).fill("unknown"));
    for (const m of ["seated", "minimal-walking", "short-walk", "long-walk"])
      expect(Object.values(movementFromLegacyMobility(m))).not.toContain("no");
  });
  it("the strict schema rejects the legacy shape, the compat reader upgrades it, a current profile is untouched", () => {
    const old = legacy("short-walk");
    expect(parseProfileCompat(old).ok).toBe(true);
    expect(ProfileSchema.safeParse(old).success).toBe(false);
    const cur = emptyProfile();
    expect(upgradeLegacyProfile(cur)).toBe(cur);
  });
  it("a Save v3 container is validated against the shared schema (current and legacy accepted, garbage refused)", () => {
    const base = (data: unknown) => ({ ...emptySaveV3(), profileV2: { schema: 1, at: 5, data } });
    expect(validateSaveV3(base(emptyProfile()))).toBeNull();
    expect(validateSaveV3(base(legacy("long-walk")))).toBeNull();
    expect(validateSaveV3(base({ v: 2, owner: { movement: { standing: "maybe" } } }))).toBe(
      "bad profile container",
    );
  });
});
