// Rollback and synchronization compatibility with synthetic old (v2) and new (v3) fixtures, in both directions, plus the server
// endpoint in both modes. Mocked: the KV store, the provider (test provider), the clock. Real: every merge/validate code path.
import { describe, expect, it } from "vitest";
import { createApi } from "../server/passport/api";
import { MemoryKV } from "../server/passport/kv";
import { createRateLimiter } from "../server/passport/limits";
import { TestProvider } from "../server/passport/provider";
import { tolerantCodec, v3Codec, type SaveCodec } from "../server/passport/save-codec";
import { add, emptySave, members, migrate, validateSave, type Save } from "../passport/progress";
import { toV3 } from "../passport/save-v3/upgrade";
import {
  mergeOpaque,
  readTolerant,
  writeTolerant,
  mergeTolerant,
} from "../passport/save-v3/tolerant";
import { addEntry } from "../passport/save-v3/journal";
import { MAX_JOURNAL_LIVE } from "../passport/save-v3/limits";
import { emptySaveV3 } from "../passport/save-v3/upgrade";
import type { SaveV3 } from "../passport/save-v3/types";
import { LEGACY_ALIASES } from "../passport/save-v3/legacy-alias";
import { ORIGIN, SECRET, call } from "./auth-helpers";
import { A, PROFILE_FIXTURE, T0, v2Fixture, v3Fixture } from "./save-v3-fixtures";

describe("N-1 tolerant reader (rollback safety)", () => {
  it("the CURRENT reader rejects a v3 record: this is why the tolerant release ships first", () => {
    expect(migrate(v3Fixture())).toBeNull();
    expect(validateSave(v3Fixture())).not.toBeNull();
  });
  it("tolerant reader reads v3 and writes it back without discarding journal, earned, legacy or profile", () => {
    const v3 = {
      ...v3Fixture(),
      earned: {
        v: 1 as const,
        stamps: { "beach-explorer": T0 },
        milestones: { "75": T0 },
        collections: {},
        computedAt: T0,
        legacyLibrary: "117@565227a",
      },
      legacy: { appliedMap: 1, migratedAt: T0 },
    };
    const t = readTolerant(v3)!;
    expect(Object.keys(t.extras).sort()).toEqual(["earned", "journal", "legacy", "profileV2"]);
    expect(JSON.parse(JSON.stringify(writeTolerant(t)))).toEqual(JSON.parse(JSON.stringify(v3)));
  });
  it("N-1 client edits (favorite, older-format memory) on a v3 record: nothing new is lost, and the new reader recovers the edit", () => {
    const server = v3Fixture();
    const old = readTolerant(server)!;
    const edited: Save = {
      ...old.save,
      favorites: add(old.save.favorites, A(9), T0 + 900),
      memories: { ...old.save.memories, [A(1)]: { text: "typed in the older app", at: T0 + 800 } },
    };
    const out = writeTolerant(mergeTolerant(readTolerant(server)!, { ...old, save: edited }));
    const back = toV3(out) ?? toV3(readTolerant(out)!.save);
    const raw = out as unknown as SaveV3;
    expect(Object.keys(raw.journal)).toContain("m-abcdefghijklmnop");
    expect(raw.profileV2).toEqual(server.profileV2);
    expect(members(raw.favorites)).toContain(A(9));
    expect(back).not.toBeNull();
  });
  it("new reader reads an old v2 save and v1 save without loss (forward direction)", () => {
    const v3 = toV3(v2Fixture())!;
    expect(v3.memories[A(1)]!.text).toBe("first memory");
    expect(toV3({ ...emptySave(), v: 1 })).not.toBeNull();
  });
  it("unknown fields from a LATER version are carried through, and generic merge keeps keys from both sides", () => {
    const later = { ...v2Fixture(), v: 4, newThing: { a: { at: 5, v: "x" } } };
    const t = readTolerant(later)!;
    expect(t.version).toBe(4);
    expect((writeTolerant(t) as unknown as Record<string, unknown>)["newThing"]).toEqual({
      a: { at: 5, v: "x" },
    });
    expect(
      mergeOpaque({ k: { at: 1, v: "old" }, only: 1 }, { k: { at: 2, v: "new" }, other: 2 }),
    ).toEqual({ k: { at: 2, v: "new" }, only: 1, other: 2 });
  });
});

function harness(codec?: SaveCodec) {
  const customers = new MemoryKV();
  const clock = { t: 1_800_000_000_000 };
  const api = createApi({
    customers,
    premium: new MemoryKV(),
    provider: new TestProvider({ PP_ALLOW_TEST_PROVIDER: "1" }, "dev"),
    secret: SECRET,
    now: () => clock.t,
    ip: "9.9.9.9",
    accessLimiter: createRateLimiter({ windowMs: 60_000, max: 10_000 }),
    generalLimiter: createRateLimiter({ windowMs: 60_000, max: 10_000 }),
    ...(codec ? { saveCodec: codec } : {}),
  });
  const w = { api };
  async function activate(code = "TEST-VALID-ABC12345") {
    const r = await call(w, "POST", "/api/access/activate", { body: { code } });
    const cookie = (r.res.headers.get("set-cookie") ?? "").split(";")[0]!;
    return { cookie, csrf: r.json["csrf"] as string };
  }
  const put = (a: { cookie: string; csrf: string }, save: unknown, baseRev = 0) =>
    call(w, "PUT", "/api/progress", { cookie: a.cookie, csrf: a.csrf, body: { save, baseRev } });
  const get = (a: { cookie: string }) => call(w, "GET", "/api/progress", { cookie: a.cookie });
  return { w, activate, put, get, clock, customers };
}

describe("server endpoint, tolerant mode (the N-1 release; default)", () => {
  it("v2 behaviour is unchanged: a v2 PUT merges and a duplicate PUT does not bump rev", async () => {
    const h = harness();
    const a = await h.activate();
    const r1 = await h.put(a, { ...emptySave(), done: add(emptySave().done, A(1), 5) });
    expect(r1.status).toBe(200);
    const r2 = await h.put(a, { ...emptySave(), done: add(emptySave().done, A(1), 5) });
    expect(r2.json["changed"]).toBe(false);
    expect(r2.json["rev"]).toBe(r1.json["rev"]);
  });
  it("a v3 PUT is stored, returned intact and survives a later v2 PUT from an older tab", async () => {
    const h = harness();
    const a = await h.activate();
    const r = await h.put(a, v3Fixture());
    expect(r.status).toBe(200);
    const older = await h.put(a, {
      ...emptySave(),
      favorites: add(emptySave().favorites, A(7), T0),
    });
    expect(older.status).toBe(200);
    const got = (await h.get(a)).json["save"] as SaveV3;
    expect(Object.keys(got.journal)).toContain("m-abcdefghijklmnop");
    expect(got.profileV2?.data).toEqual(PROFILE_FIXTURE);
    expect(members(got.favorites)).toContain(A(7));
    expect(members(got.done)).toContain("lib-tug-together");
  });
  it("a bad v3 body is a 400 with a reason", async () => {
    const h = harness();
    const a = await h.activate();
    const r = await h.put(a, { ...v3Fixture(), journal: { x: 1 } });
    expect(r.status).toBe(400);
    expect(r.json["error"]).toBe("bad_save");
  });
});

const ctx = { cores: [], cutoverAt: T0 + 1_000_000 };
describe("server endpoint, v3 mode", () => {
  it("never accepts a client-submitted earned snapshot as an award; derives it itself, once", async () => {
    const h = harness(v3Codec(ctx));
    const a = await h.activate();
    const forged = {
      ...v3Fixture(),
      earned: {
        v: 1 as const,
        stamps: { "beach-explorer": 1, "adventure-legend": 1 },
        milestones: { "75": 1 },
        collections: {},
        computedAt: 1,
        legacyLibrary: "x",
      },
      legacy: { appliedMap: 9, migratedAt: 1 },
    };
    const r = await h.put(a, forged);
    expect(r.status).toBe(200);
    const s = r.json["save"] as SaveV3;
    expect(s.earned!.stamps["beach-explorer"]).toBeUndefined();
    expect(s.earned!.milestones["75"]).toBeUndefined();
    expect(s.legacy!.appliedMap).toBe(1);
    const again = await h.put(a, forged);
    expect(again.json["changed"]).toBe(false); // idempotent: the snapshot is not recomputed
  });
  it("a retried and a concurrent request do not duplicate memories or credit", async () => {
    const h = harness(v3Codec(ctx));
    const a = await h.activate();
    const base = addEntry(emptySaveV3(), {
      id: "m-aaaaaaaaaaaaaaaa",
      adventure: A(1),
      kind: "memory",
      text: "m",
      now: T0,
    });
    await Promise.all([h.put(a, base), h.put(a, base), h.put(a, base)]);
    const s = (await h.get(a)).json["save"] as SaveV3;
    expect(Object.keys(s.journal)).toEqual(["m-aaaaaaaaaaaaaaaa"]);
    expect(members(s.done)).toEqual([]);
  });
  it("a merged record over a limit is refused with 413 record_full and nothing is dropped", async () => {
    const h = harness(v3Codec(ctx));
    const a = await h.activate();
    let s = emptySaveV3();
    for (let i = 0; i < MAX_JOURNAL_LIVE; i++)
      s = addEntry(s, {
        id: `m-legacy-${A(i)}`,
        adventure: A(i),
        kind: "memory",
        text: "x",
        now: T0 + i,
      });
    expect((await h.put(a, s)).status).toBe(200);
    const more = addEntry(emptySaveV3(), {
      id: "m-zzzzzzzzzzzzzzzz",
      adventure: A(500),
      kind: "memory",
      text: "one too many",
      now: T0 + 999,
    });
    const r = await h.put(a, more);
    expect(r.status).toBe(413);
    expect(r.json["error"]).toBe("record_full");
    expect(Object.keys(((await h.get(a)).json["save"] as SaveV3).journal)).toHaveLength(
      MAX_JOURNAL_LIVE,
    );
  });
  it("interrupted sync: the stored record is whole after a rejected or dropped request, and a retry converges", async () => {
    const h = harness(v3Codec(ctx));
    const a = await h.activate();
    const first = addEntry(emptySaveV3(), {
      id: "m-bbbbbbbbbbbbbbbb",
      adventure: A(2),
      kind: "memory",
      text: "kept",
      now: T0,
    });
    await h.put(a, first);
    expect((await h.put(a, { ...first, journal: "broken" })).status).toBe(400);
    const retry = await h.put(a, first);
    expect(retry.json["changed"]).toBe(false);
    expect(Object.keys(((await h.get(a)).json["save"] as SaveV3).journal)).toEqual([
      "m-bbbbbbbbbbbbbbbb",
    ]);
  });
  it("the only aliases ever applied are approved equivalent pairs", () => {
    expect(Object.keys(LEGACY_ALIASES).sort()).toEqual([
      "adv-2t8c7d",
      "adv-5b5d2u",
      "adv-m9f2d7",
      "adv-n8u3j5",
      "adv-q6v2s9",
      "adv-r7m4dz",
      "adv-w9n5t6",
    ]);
  });
});
void ORIGIN;
void tolerantCodec;
