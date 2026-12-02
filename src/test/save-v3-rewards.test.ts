import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { add, type Save } from "../passport/progress";
import { addEntry } from "../passport/save-v3/journal";
import { LEGACY_ALIASES, LEGACY_PAIRS, LEGACY_REGISTRY } from "../passport/save-v3/legacy-alias";
import {
  LADDER,
  buildEarnedSnapshot,
  collectionDenominators,
  computeEarned,
  coresFromProjection,
  identityOf,
  visibleStamps,
  type CoreInfo,
  type RewardContext,
} from "../passport/save-v3/rewards";
import { emptySaveV3 } from "../passport/save-v3/upgrade";
import type { SaveV3 } from "../passport/save-v3/types";
import { T0 } from "./save-v3-fixtures";

// Synthetic catalogue: 56 counted cores in 7 collections, plus an excluded and an unavailable core.
const synth = (): CoreInfo[] => {
  const cores: CoreInfo[] = [];
  for (let c = 0; c < 7; c++)
    for (let i = 0; i < 8; i++)
      cores.push({
        id: `lib-s${c}-${i}`,
        stamps: i === 0 ? ["trail-blazer"] : [],
        collection: `col-${c}`,
        counted: true,
      });
  cores.push(
    { id: "lib-excluded", stamps: [], collection: "col-0", counted: false },
    { id: "lib-held", stamps: [], collection: "col-1", counted: false },
  );
  return cores;
};
const ctx = (cores = synth()): RewardContext => ({ cores, cutoverAt: T0 });
const doneAll = (ids: string[], t = T0 + 5): SaveV3 => ({
  ...emptySaveV3(),
  done: ids.reduce((d, id) => add(d, id, t), emptySaveV3().done),
});
const ids = (n: number) =>
  synth()
    .filter((c) => c.counted)
    .slice(0, n)
    .map((c) => c.id);

describe("ladder and naming", () => {
  it("uses 1, 5, 10, 20, 30, 40, 50 and names 40 Seasoned Explorer (unused elsewhere)", () => {
    expect(LADDER.map((l) => l.t)).toEqual([1, 5, 10, 20, 30, 40, 50]);
    expect(LADDER.find((l) => l.t === 40)!.title).toBe("Seasoned Explorer");
    const yml =
      readFileSync("content/achievements.yml", "utf8") + readFileSync("content/stamps.yml", "utf8");
    // UPDATED in the Phase 6 integration (reason: content/achievements.yml now carries the new ladder, so the name appears exactly
    // once, on the era "v2" threshold-40 entry, and in no stamp). The old assertion pinned the pre-integration state.
    expect(yml.match(/Seasoned Explorer/g)).toHaveLength(1);
    expect(readFileSync("content/stamps.yml", "utf8")).not.toContain("Seasoned Explorer");
    for (const t of [1, 5, 10, 20, 30, 40, 50]) expect(yml).toContain(`threshold: ${t}`);
  });
  it("milestones follow the unique count only", () => {
    for (const [n, expected] of [
      [0, []],
      [1, [1]],
      [9, [1, 5]],
      [40, [1, 5, 10, 20, 30, 40]],
      [50, [1, 5, 10, 20, 30, 40, 50]],
    ] as [number, number[]][])
      expect(computeEarned(doneAll(ids(n)), ctx()).milestones).toEqual(expected);
  });
  it("completion is informational: `next` is only the next ladder step", () => {
    expect(computeEarned(doneAll(ids(3)), ctx()).next).toBe(5);
    expect(computeEarned(doneAll(ids(50)), ctx()).next).toBeNull();
  });
});

describe("Memory Maker (reachable and strict)", () => {
  const withMem = (n: number, kind: "memory" | "repeat" = "memory", text = "wrote this") => {
    let s = doneAll(ids(n));
    ids(n).forEach(
      (id, i) =>
        (s = addEntry(s, {
          id:
            `m-legacy-${id}`.length > 0
              ? `m-${"abcdefghijklmnopqrstuvwxyz234567"[i]!.repeat(16)}`
              : "",
          adventure: id,
          kind,
          text,
          now: T0 + 10 + i,
        })),
    );
    return s;
  };
  it("is earned with written memories on three distinct completed identities", () => {
    expect(computeEarned(withMem(3), ctx()).stamps).toContain("memory-maker");
    expect(computeEarned(withMem(2), ctx()).stamps).not.toContain("memory-maker");
  });
  it("repeat entries, empty text, and memories on adventures that are not completed do not count", () => {
    expect(computeEarned(withMem(3, "repeat"), ctx()).stamps).not.toContain("memory-maker");
    expect(computeEarned(withMem(3, "memory", ""), ctx()).stamps).not.toContain("memory-maker");
    let s = doneAll(ids(2));
    for (const [i, id] of ids(3).entries())
      s = addEntry(s, {
        id: `m-${"abc"[i]!.repeat(16)}`,
        adventure: id,
        kind: "memory",
        text: "t",
        now: T0 + i,
      });
    expect(computeEarned(s, ctx()).stamps).not.toContain("memory-maker");
  });
  it("several memories on one adventure are still one identity", () => {
    let s = doneAll(ids(1));
    for (let i = 0; i < 4; i++)
      s = addEntry(s, {
        id: `m-${"abcd"[i]!.repeat(16)}`,
        adventure: ids(1)[0]!,
        kind: "memory",
        text: "t",
        now: T0 + i,
      });
    expect(computeEarned(s, ctx()).stamps).not.toContain("memory-maker");
  });
});

describe("Adventure Legend", () => {
  it("needs the complete ladder (50 unique) AND one completed collection", () => {
    const col0 = synth()
      .filter((c) => c.counted && c.collection === "col-0")
      .map((c) => c.id);
    const fifty = [...new Set([...col0, ...ids(50)])].slice(0, 50);
    expect(computeEarned(doneAll(fifty), ctx()).stamps).toContain("adventure-legend");
    const noCollection = synth()
      .filter((c) => c.counted)
      .filter((_, i) => i % 8 !== 0)
      .slice(0, 49)
      .map((c) => c.id);
    expect(computeEarned(doneAll(noCollection), ctx()).stamps).not.toContain("adventure-legend");
    expect(computeEarned(doneAll(col0), ctx()).collectionsComplete).toEqual(["col-0"]);
    expect(computeEarned(doneAll(col0), ctx()).stamps).not.toContain("adventure-legend"); // collection alone is not enough
  });
});

describe("collections and identities", () => {
  it("denominators exclude excluded, held and unavailable cores", () => {
    const d = collectionDenominators(synth());
    expect(d["col-0"]).toHaveLength(8);
    expect(d["col-0"]).not.toContain("lib-excluded");
    expect(d["col-1"]).not.toContain("lib-held");
  });
  it("an approved equivalent legacy and successor completion count once; a non-equivalent pair counts twice", () => {
    const cores: CoreInfo[] = [
      { id: "lib-living-room-campout", stamps: ["cozy-companion"], collection: "x", counted: true },
      { id: "lib-hide-and-seek-together", stamps: [], collection: "x", counted: true },
      { id: "lib-a-day-for-them", stamps: [], collection: "x", counted: true },
    ];
    const c = ctx(cores);
    expect(computeEarned(doneAll(["adv-n8u3j5", "lib-living-room-campout"]), c).count).toBe(1);
    expect(computeEarned(doneAll(["adv-d29326", "lib-hide-and-seek-together"]), c).count).toBe(2);
    expect(computeEarned(doneAll(["adv-p2q6w9", "lib-a-day-for-them"]), c).count).toBe(2);
    expect(computeEarned(doneAll(["adv-5h3n8z"]), c).count).toBe(1); // insufficient evidence: own identity, no successor credit
    expect(identityOf("adv-d29326", c)).toBe("adv-d29326");
  });
  it("incorporated legacy ids never grant successor completion; legacy-only ids count as themselves", () => {
    const incorporated = Object.entries(LEGACY_REGISTRY.entries).filter(
      ([, e]) => e.relationship === "incorporated",
    );
    const only = Object.entries(LEGACY_REGISTRY.entries).filter(
      ([, e]) => e.relationship === "legacy_only",
    );
    expect(incorporated).toHaveLength(52);
    expect(only).toHaveLength(53);
    const cores: CoreInfo[] = incorporated
      .filter(([, e]) => e.successorId)
      .map(([, e]) => ({ id: e.successorId!, stamps: [], collection: "x", counted: true }));
    const c = ctx(cores);
    for (const [id, e] of incorporated) {
      expect(LEGACY_ALIASES[id]).toBeUndefined();
      expect(identityOf(id, c)).toBe(id);
      if (e.successorId) expect(computeEarned(doneAll([id]), c).stamps.length).toBeGreaterThan(0);
    }
    for (const [id] of only) expect(identityOf(id, c)).toBe(id);
    expect(computeEarned(doneAll(incorporated.map(([id]) => id)), c).count).toBe(52); // no successor identity added
  });
  it("an alias to a core that is not counted keeps the legacy identity", () => {
    expect(
      identityOf(
        "adv-n8u3j5",
        ctx([{ id: "lib-living-room-campout", stamps: [], collection: "x", counted: false }]),
      ),
    ).toBe("adv-n8u3j5");
  });
  it("memories on an equivalent legacy and its successor count as one identity", () => {
    const cores = [{ id: "lib-tug-together", stamps: [], collection: "x", counted: true }];
    let s = doneAll(["adv-2t8c7d"]);
    s = addEntry(s, {
      id: "m-aaaaaaaaaaaaaaaa",
      adventure: "adv-2t8c7d",
      kind: "memory",
      text: "a",
      now: T0,
    });
    s = addEntry(s, {
      id: "m-bbbbbbbbbbbbbbbb",
      adventure: "lib-tug-together",
      kind: "memory",
      text: "b",
      now: T0,
    });
    expect(computeEarned(s, ctx(cores)).count).toBe(1);
  });
});

describe("historical snapshot (original derivation over the frozen registry)", () => {
  const all = Object.keys(LEGACY_REGISTRY.entries);
  const holder = (idsDone: string[], extra: Partial<SaveV3> = {}): SaveV3 => ({
    ...doneAll(idsDone, T0 - 1000),
    ...extra,
  });
  it("beach-explorer: holders keep it, nobody else can earn it, and it is hidden from the wall for non-holders", () => {
    const beach = Object.entries(LEGACY_REGISTRY.entries)
      .filter(([, e]) => e.stamps.includes("beach-explorer"))
      .map(([id]) => id);
    expect(beach).toHaveLength(2);
    const snap = buildEarnedSnapshot(holder([beach[0]!]), T0, T0 + 1);
    expect(snap.stamps["beach-explorer"]).toBeDefined();
    const c = ctx(synth());
    expect(computeEarned({ ...holder([beach[0]!]), earned: snap }, c).stamps).toContain(
      "beach-explorer",
    );
    const noSnap = computeEarned(holder([beach[0]!]), c); // done now, no snapshot: forward derivation never grants it
    expect(noSnap.stamps).not.toContain("beach-explorer");
    expect(visibleStamps(["beach-explorer", "first-adventure"], noSnap)).toEqual([
      "first-adventure",
    ]);
    expect(
      visibleStamps(["beach-explorer"], computeEarned({ ...holder([beach[0]!]), earned: snap }, c)),
    ).toEqual(["beach-explorer"]);
  });
  it("the former 75 milestone, old collections and Adventure Legend are preserved for historical holders only", () => {
    const snap = buildEarnedSnapshot(holder(all), T0, T0 + 1);
    expect(Object.keys(snap.milestones).sort((a, b) => +a - +b)).toEqual(
      ["1", "10", "20", "30", "5", "50", "75"].sort((a, b) => +a - +b),
    );
    expect(Object.keys(snap.collections).length).toBeGreaterThan(0);
    expect(snap.stamps["adventure-legend"]).toBeDefined();
    const e = computeEarned({ ...holder(all), earned: snap }, ctx(synth()));
    expect(e.milestones).toContain(75);
    expect(e.historical.milestones).toContain(75);
    expect(computeEarned(doneAll(ids(50)), ctx()).milestones).not.toContain(75);
  });
  it("a 36-card quirk is kept: legacy cards that list memory-maker earned it directly", () => {
    const card = Object.entries(LEGACY_REGISTRY.entries).find(([, e]) =>
      e.stamps.includes("memory-maker"),
    )![0];
    expect(buildEarnedSnapshot(holder([card]), T0, T0 + 1).stamps["memory-maker"]).toBeDefined();
    expect(computeEarned(holder([card]), ctx()).stamps).not.toContain("memory-maker");
  });
  it("completions dated after the cutover are not historical; unknown ids are ignored; the snapshot is deterministic", () => {
    const late = doneAll([all[0]!], T0 + 99);
    expect(Object.keys(buildEarnedSnapshot(late, T0, 1).stamps)).toEqual([]);
    expect(
      Object.keys(buildEarnedSnapshot(doneAll(["adv-zzzzzz"], T0 - 1), T0, 1).milestones),
    ).toEqual([]);
    expect(buildEarnedSnapshot(holder(all.slice(0, 20)), T0, 5)).toEqual(
      buildEarnedSnapshot(holder(all.slice(0, 20)), T0, 5),
    );
  });
  it("legacy original ids are never deleted: all 117 remain, none removed from done by derivation", () => {
    expect(all).toHaveLength(117);
    expect(computeEarned(holder(all), ctx(synth())).count).toBe(117);
  });
});

describe("legacy equivalence records", () => {
  it("12 pairs, verdict counts, and the alias map holds only approved equivalents", () => {
    const by = (v: string) => LEGACY_PAIRS.filter((p) => p.verdict === v).map((p) => p.legacyId);
    expect(LEGACY_PAIRS).toHaveLength(12);
    expect(by("equivalent")).toHaveLength(6);
    expect(by("equivalent_edition_level")).toEqual(["adv-r7m4dz"]);
    expect(by("not_equivalent").sort()).toEqual([
      "adv-d29326",
      "adv-k4b8h5",
      "adv-k8s4n1",
      "adv-p2q6w9",
    ]);
    expect(by("insufficient_evidence")).toEqual(["adv-5h3n8z"]);
    for (const p of LEGACY_PAIRS)
      expect(!!LEGACY_ALIASES[p.legacyId]).toBe(p.approved && p.verdict.startsWith("equivalent"));
    expect(LEGACY_ALIASES["adv-r7m4dz"]!.edition).toBe("lib-adventure-comes-to-you-V-window-view");
  });
  it("every legacy row keeps a restriction class; fabric-only is not treated as open", () => {
    const rows = Object.values(LEGACY_REGISTRY.entries);
    expect(
      rows.filter((r) => r.restriction === "open").every((r) => r.restrictionFlags.length === 0),
    ).toBe(true);
    expect(
      rows
        .filter((r) => r.restriction === "fabric_review")
        .every((r) => r.restrictionFlags.every((f) => f.startsWith("fabric"))),
    ).toBe(true);
    expect(
      rows
        .filter((r) => r.restriction === "component_held")
        .every((r) => r.restrictionFlags.some((f) => !f.startsWith("fabric"))),
    ).toBe(true);
  });
});

// Reachability against the REAL generated catalogue (W1 manifest), read at run time. No counts are hardcoded; skipped without .private.
const CORES = ".private/library-v2/generated/cores.json";
describe.skipIf(!existsSync(CORES))(
  "reward reachability on the actual catalogue (local run)",
  () => {
    const cores = coresFromProjection(JSON.parse(readFileSync(CORES, "utf8")));
    const counted = cores.filter((c) => c.counted);
    const real = { cores, cutoverAt: T0 };
    it("denominators are derived from the catalogue and exclude excluded and unavailable cores", () => {
      const d = collectionDenominators(cores);
      expect(Object.values(d).flat()).toHaveLength(counted.length);
      for (const c of cores.filter((x) => !x.counted))
        expect(Object.values(d).flat()).not.toContain(c.id);
    });
    it("Memory Maker is obtainable and the 50 milestone and Adventure Legend are obtainable only if the count supports it", () => {
      const three = counted.slice(0, 3);
      let s = doneAll(three.map((c) => c.id));
      three.forEach(
        (c, i) =>
          (s = addEntry(s, {
            id: `m-${"abc"[i]!.repeat(16)}`,
            adventure: c.id,
            kind: "memory",
            text: "w",
            now: T0 + i,
          })),
      );
      expect(computeEarned(s, real).stamps).toContain("memory-maker");
      const everything = computeEarned(doneAll(counted.map((c) => c.id)), real);
      if (counted.length >= 50) {
        expect(everything.milestones).toContain(50);
        expect(everything.stamps).toContain("adventure-legend");
      } else {
        expect(everything.milestones).not.toContain(50); // report: the library cannot support the 50 milestone
        expect(everything.stamps).not.toContain("adventure-legend");
      }
      console.info(
        `catalogue counted cores: ${counted.length}; collections: ${Object.keys(collectionDenominators(cores)).length}`,
      );
    });
  },
);
void (null as unknown as Save);
