import { describe, expect, it } from "vitest";
import { add, members, remove } from "../passport/progress";
import {
  addEntry,
  compactJournal,
  deleteEntry,
  editEntry,
  isLive,
  repeatCount,
} from "../passport/save-v3/journal";
import { newMemoryId } from "../passport/save-v3/ids";
import { mergeV3 } from "../passport/save-v3/merge";
import {
  MAX_JOURNAL_LIVE,
  MAX_JOURNAL_RECORDS,
  TOMBSTONE_TTL_MS,
} from "../passport/save-v3/limits";
import { emptySaveV3, fromV2, toV2, toV3 } from "../passport/save-v3/upgrade";
import { validateSaveV3 } from "../passport/save-v3/validate";
import { A, T0, rng, v2Fixture, v3Fixture } from "./save-v3-fixtures";

const canon = (s: unknown) =>
  JSON.stringify(s, (_k, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  );
const nomem = (s: ReturnType<typeof emptySaveV3>) => ({ ...s, rev: 0 });

describe("v2 -> v3 migration", () => {
  it("keeps every v2 field and original id, adds deterministic legacy entries, and is idempotent", () => {
    const v2 = v2Fixture();
    const v3 = toV3(v2)!;
    expect(v3.v).toBe(3);
    expect(members(v3.done)).toEqual(members(v2.done));
    expect(v3.favorites).toEqual(v2.favorites);
    expect(v3.repeats).toEqual(v2.repeats);
    expect(v3.memories[A(1)]!.text).toBe("first memory");
    expect(Object.keys(v3.journal)).toEqual([`m-legacy-${A(1)}`]);
    expect(validateSaveV3(v3)).toBeNull();
    expect(canon(toV3(v3))).toBe(canon(v3)); // migrate(migrate(x)) = migrate(x)
    expect(canon(fromV2(toV2(v3)))).toBe(canon(v3)); // v3 -> v2 view -> v3 is stable
  });
  it("accepts v1 saves and rejects garbage without throwing", () => {
    expect(toV3(null)).toBeNull();
    expect(toV3({ v: 9 })).toBeNull();
    expect(toV3({ v: 3, journal: {} })).toBeNull();
    expect(toV3("x")).toBeNull();
  });
  it("accepts library ids in v2 fields (done, favorites, collections) and rejects malformed ids", () => {
    const s = v3Fixture();
    expect(validateSaveV3(s)).toBeNull();
    expect(validateSaveV3({ ...s, done: add(s.done, "not an id", T0) })).toBe("bad id");
  });
});

describe("journal operations", () => {
  const base = () => emptySaveV3();
  it("a retried add (same id) collapses; a repeat adds no unique completion", () => {
    const id = newMemoryId();
    let s = addEntry(base(), { id, adventure: A(1), kind: "repeat", now: T0 });
    const again = addEntry(s, { id, adventure: A(1), kind: "repeat", now: T0 + 5 });
    expect(again).toBe(s);
    s = addEntry(s, { id: newMemoryId(), adventure: A(1), kind: "repeat", now: T0 + 9 });
    expect(repeatCount(s, A(1))).toBe(2);
    expect(members(s.done)).toEqual([]);
  });
  it("edit, delete (tombstone), and a later edit resurrects", () => {
    const id = newMemoryId();
    let s = addEntry(base(), { id, adventure: A(1), kind: "memory", text: "one", now: T0 });
    s = editEntry(s, id, "two", T0 + 5);
    expect(s.journal[id]!.text).toBe("two");
    s = deleteEntry(s, id, T0 + 10);
    expect(isLive(s.journal[id]!)).toBe(false);
    expect(deleteEntry(s, id, T0 + 11)).toBe(s);
    s = editEntry(s, id, "three", T0 + 12);
    expect(isLive(s.journal[id]!)).toBe(true);
  });
  it("text is clipped to 280 characters", () => {
    const s = addEntry(base(), {
      id: newMemoryId(),
      adventure: A(1),
      kind: "memory",
      text: "x".repeat(900),
      now: T0,
    });
    expect(Object.values(s.journal)[0]!.text).toHaveLength(280);
  });
  it("tombstones older than 90 days are compacted by the server step, not by merge", () => {
    const id = newMemoryId();
    let s = addEntry(base(), { id, adventure: A(1), kind: "memory", text: "x", now: T0 });
    s = deleteEntry(s, id, T0 + 10);
    expect(compactJournal(s, T0 + 10 + TOMBSTONE_TTL_MS - 1)).toBe(s);
    expect(Object.keys(compactJournal(s, T0 + 20 + TOMBSTONE_TTL_MS).journal)).toEqual([]);
  });
});

describe("merge semantics", () => {
  it("two devices each write a memory for the same adventure: both survive, one mirror, no extra completion", () => {
    const a = addEntry(emptySaveV3(), {
      id: "m-aaaaaaaaaaaaaaaa",
      adventure: A(1),
      kind: "memory",
      text: "from phone",
      now: T0,
    });
    const b = addEntry(emptySaveV3(), {
      id: "m-bbbbbbbbbbbbbbbb",
      adventure: A(1),
      kind: "memory",
      text: "from tablet",
      now: T0 + 5,
    });
    const m = mergeV3(a, b);
    expect(Object.keys(m.journal)).toHaveLength(2);
    expect(m.memories[A(1)]!.text).toBe("from tablet");
    expect(members(m.done)).toEqual([]);
  });
  it("delete on one device versus edit on another: the later action wins, never a silent loss", () => {
    const id = "m-cccccccccccccccc";
    const base = addEntry(emptySaveV3(), {
      id,
      adventure: A(1),
      kind: "memory",
      text: "orig",
      now: T0,
    });
    const del = deleteEntry(base, id, T0 + 10);
    const edit = editEntry(base, id, "edited", T0 + 20);
    expect(isLive(mergeV3(del, edit).journal[id]!)).toBe(true);
    const edit2 = editEntry(base, id, "edited early", T0 + 5);
    expect(isLive(mergeV3(del, edit2).journal[id]!)).toBe(false);
  });
  it("a stale older device cannot resurrect a deleted legacy memory", () => {
    const old = toV3(v2Fixture())!; // has m-legacy entry from v2 mirror
    const del = deleteEntry(old, `m-legacy-${A(1)}`, T0 + 1000);
    const merged = mergeV3(del, old);
    expect(isLive(merged.journal[`m-legacy-${A(1)}`]!)).toBe(false);
    expect(merged.memories[A(1)]).toBeUndefined();
  });
  it("an edit written by an older (v2) app after the journal exists becomes the legacy entry; a stale mirror is ignored", () => {
    let s = v3Fixture();
    const fresh = {
      ...s,
      memories: { ...s.memories, [A(1)]: { text: "edited by older app", at: T0 + 9999 } },
    };
    const m = mergeV3(s, fresh);
    expect(m.memories[A(1)]!.text).toBe("edited by older app");
    expect(Object.keys(m.journal)).toContain(`m-legacy-${A(1)}`);
    s = deleteEntry(s, "m-abcdefghijklmnop", T0 + 99_999);
    const stale = { ...s, memories: { [A(1)]: { text: "stale", at: T0 + 100 } } };
    expect(mergeV3(s, stale).memories[A(1)]).toBeUndefined();
  });
  it("done add/remove, favorites and repeats use the existing timed-set rules", () => {
    let a = v3Fixture();
    let b = v3Fixture();
    a = { ...a, favorites: remove(a.favorites, A(1), T0 + 500) };
    b = { ...b, favorites: add(remove(b.favorites, A(1), T0 + 100), A(1), T0 + 900) };
    expect(members(mergeV3(a, b).favorites)).toEqual([A(1)]);
  });

  it("is commutative, associative and idempotent over random histories", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const r = rng(seed);
      const mk = () => {
        let s = emptySaveV3();
        for (let i = 0; i < 12; i++) {
          const t = T0 + Math.floor(r() * 5000);
          const adv = A(1 + Math.floor(r() * 4));
          const ids = Object.keys(s.journal);
          const roll = r();
          if (roll < 0.35)
            s = addEntry(s, {
              id: `m-${"abcdefgh"[Math.floor(r() * 8)]!.repeat(16)}`,
              adventure: adv,
              kind: r() < 0.3 ? "repeat" : "memory",
              text: `t${i}`,
              now: t,
            });
          else if (roll < 0.5 && ids.length)
            s = editEntry(s, ids[Math.floor(r() * ids.length)]!, `e${i}`, t);
          else if (roll < 0.65 && ids.length)
            s = deleteEntry(s, ids[Math.floor(r() * ids.length)]!, t);
          else if (roll < 0.85) s = { ...s, done: add(s.done, adv, t) };
          else s = { ...s, favorites: add(s.favorites, adv, t) };
        }
        return s;
      };
      const [x, y, z] = [mk(), mk(), mk()];
      expect(canon(nomem(mergeV3(x, y)))).toBe(canon(nomem(mergeV3(y, x))));
      expect(canon(nomem(mergeV3(mergeV3(x, y), z)))).toBe(canon(nomem(mergeV3(x, mergeV3(y, z)))));
      expect(canon(nomem(mergeV3(mergeV3(x, x), x)))).toBe(canon(nomem(mergeV3(x, x))));
      const m = mergeV3(x, y);
      expect(canon(nomem(mergeV3(m, y)))).toBe(canon(nomem(m)));
    }
  });
  it("duplicate, out-of-order and retried requests change nothing", () => {
    const server = v3Fixture();
    const req = addEntry(emptySaveV3(), {
      id: "m-dddddddddddddddd",
      adventure: A(3),
      kind: "memory",
      text: "new",
      now: T0 + 5000,
    });
    const once = mergeV3(server, req);
    expect(canon(nomem(mergeV3(once, req)))).toBe(canon(nomem(once)));
    const older = addEntry(emptySaveV3(), {
      id: "m-eeeeeeeeeeeeeeee",
      adventure: A(4),
      kind: "memory",
      text: "older",
      now: T0 + 1,
    });
    const a = mergeV3(mergeV3(server, older), req);
    const b = mergeV3(mergeV3(server, req), older);
    expect(canon(nomem(a))).toBe(canon(nomem(b)));
  });
});

describe("record-size limits", () => {
  it("rejects more than the live and total journal caps, and an oversized record", () => {
    let s = emptySaveV3();
    for (let i = 0; i < MAX_JOURNAL_LIVE + 1; i++)
      s = addEntry(s, {
        id: `m-legacy-${A(i)}`,
        adventure: A(i),
        kind: "memory",
        text: "x",
        now: T0 + i,
      });
    expect(validateSaveV3(s)).toBe("too many memories");
    const total = {
      ...emptySaveV3(),
      journal: Object.fromEntries(
        Array.from({ length: MAX_JOURNAL_RECORDS + 1 }, (_, i) => [
          `m-legacy-${A(i)}`,
          {
            id: `m-legacy-${A(i)}`,
            adventure: A(i),
            kind: "memory",
            text: "",
            created: 1,
            edited: 1,
            deleted: 5,
          },
        ]),
      ),
    };
    expect(validateSaveV3(total)).toBe("journal too large");
    const big = { ...v3Fixture(), profileV2: { schema: 1, at: 1, data: { x: "y".repeat(9000) } } };
    expect(validateSaveV3(big)).toBe("bad profile container");
  });
  it("rejects bad memory ids, over-long text, unknown fields and image-like keepsake data", () => {
    const s = v3Fixture();
    const e = Object.values(s.journal)[0]!;
    expect(validateSaveV3({ ...s, journal: { x: { ...e, id: "x" } } })).toBe("bad memory id");
    expect(validateSaveV3({ ...s, journal: { [e.id]: { ...e, text: "y".repeat(281) } } })).toBe(
      "memory too long",
    );
    expect(validateSaveV3({ ...s, extra: 1 })).toBe("unknown field");
    expect(
      validateSaveV3({
        ...s,
        journal: {
          [e.id]: {
            ...e,
            keepsake: { family: "poster", theme: "t", at: 1, image: "data:image/png;base64,AAAA" },
          },
        },
      }),
    ).toBe("bad keepsake marker");
  });
});
