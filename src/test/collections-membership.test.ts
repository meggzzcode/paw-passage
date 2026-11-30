// Curated collection membership: what each collection promises is true of every member (metadata only, never card
// text), and a membership correction can never take away something already earned.
// The per-card checks need the premium folder (PREMIUM_DIR, an OWNER-MACHINE check); the free cards always run.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { describe, expect, it } from "vitest";
import { MIN_COLLECTION_SIZE, achievements, add, emptySave, type Save } from "../passport/progress";

const root = process.cwd();
const PREMIUM_DIR = process.env["PREMIUM_DIR"]?.trim() || "private-content/premium/adventures";
const HAS_PREMIUM = Boolean(PREMIUM_DIR) && existsSync(PREMIUM_DIR);

type Card = {
  id: string;
  setting: string;
  transport: string;
  places: string[];
  homes: string[];
  space: string;
  noise: string;
  costMax: number;
  water: string;
  stamps: string[];
  collections: string[];
  safety: string[];
  instructions: string[];
};

const freeCards = (): Card[] =>
  readdirSync(join(root, "content/adventures"))
    .filter((f) => f.endsWith(".yml"))
    .map((f) => parse(readFileSync(join(root, "content/adventures", f), "utf8")) as Card);
const premiumCards = (): Card[] =>
  HAS_PREMIUM
    ? readdirSync(PREMIUM_DIR)
        .filter((f) => f.endsWith(".json"))
        .map((f) => JSON.parse(readFileSync(join(PREMIUM_DIR, f), "utf8")) as Card)
    : [];
const defs = (
  parse(readFileSync(join(root, "content/collections.yml"), "utf8")) as {
    collections: { slug: string; premiumOnly: boolean }[];
  }
).collections;

const all = [...freeCards(), ...premiumCards()];
const of = (slug: string) => all.filter((a) => a.collections.includes(slug));
const text = (a: Card) => [...a.safety, ...a.instructions].join(" ");

describe("membership corrections never remove anything already earned", () => {
  const lib = (cols: Record<string, string[]>) =>
    ["adv-a00001", "adv-b00002", "adv-c00003", "adv-d00004", "adv-e00005"].map((id, i) => ({
      id,
      stamps: i === 3 ? ["beach-explorer"] : ["cozy-companion"],
      collections: Object.keys(cols).filter((k) => cols[k]!.includes(id)),
    }));
  const doneAll = (ids: string[]): Save => ({
    ...emptySave(),
    done: ids.reduce((s, id, i) => add(s, id, i + 1), emptySave().done),
  });
  const ids = ["adv-a00001", "adv-b00002", "adv-c00003", "adv-d00004", "adv-e00005"];

  it("a collection that loses members stays complete for anyone who finished it all, and earned stamps stay", () => {
    const before = { beach: ids };
    const after = { beach: ids.slice(0, 3) }; // two members corrected out, three remain
    const save = doneAll(ids);
    const was = achievements(save, lib(before), before);
    const now = achievements(save, lib(after), after);
    expect(was.collectionsComplete).toContain("beach");
    expect(now.collectionsComplete).toContain("beach");
    // stamps come from the cards a customer completed, so removing a card from a collection never removes a stamp
    expect(now.stamps).toEqual(expect.arrayContaining(was.stamps.filter((s) => s !== "x")));
  });

  it("completion needs at least the minimum size, so no corrected collection may fall below it", () => {
    expect(MIN_COLLECTION_SIZE).toBe(3);
    for (const c of defs) {
      const n = of(c.slug).length;
      if (HAS_PREMIUM) expect(n, c.slug).toBeGreaterThanOrEqual(MIN_COLLECTION_SIZE);
    }
  });
});

describe("what a collection promises is true of every member", () => {
  it("no free card sits in a premium-only collection, and every slug is defined", () => {
    const premiumOnly = new Set(defs.filter((c) => c.premiumOnly).map((c) => c.slug));
    const slugs = new Set(defs.map((c) => c.slug));
    for (const a of freeCards())
      for (const s of a.collections) {
        expect(slugs.has(s), `${a.id} ${s}`).toBe(true);
        expect(premiumOnly.has(s), `${a.id} ${s}`).toBe(false);
      }
  });

  it.runIf(HAS_PREMIUM)(
    "road trips travel by car or on the road, and keep restraint and never-alone-in-the-car safety",
    () => {
      for (const a of of("road-trip-adventures")) {
        expect(a.transport === "car" || a.places.includes("road-trip"), a.id).toBe(true);
        expect(text(a), a.id).toMatch(/harness|crate|restrain|seat ?belt/i);
        expect(text(a), a.id).toMatch(/never leave|never left|parked car|in (a|the) car/i);
      }
    },
  );

  it.runIf(HAS_PREMIUM)(
    "beach and waterside cards have a real shore or water, and mention seawater or water safety",
    () => {
      for (const a of of("beach-days-and-waterside")) {
        expect(a.places.includes("beach") || a.water !== "none", a.id).toBe(true);
        expect(
          a.places.every((p) => p === "home"),
          a.id,
        ).toBe(false);
        expect(text(a), a.id).toMatch(/seawater|water|tide|current/i);
      }
    },
  );

  it.runIf(HAS_PREMIUM)(
    "apartment cards are indoor-capable, quiet, need no yard, and suit an apartment",
    () => {
      for (const a of of("apartment-adventures")) {
        expect(a.setting, a.id).not.toBe("outdoor");
        expect(a.space, a.id).not.toBe("yard");
        expect(a.homes, a.id).toContain("apartment");
        expect(a.noise, a.id).toBe("quiet");
        expect(a.transport === "none" || a.transport === "walkable", a.id).toBe(true);
      }
    },
  );

  it.runIf(HAS_PREMIUM)(
    "spending collections match the cost: free is free, splurges cost something",
    () => {
      for (const a of of("adventures-without-spending")) expect(a.costMax, a.id).toBe(0);
      for (const a of of("little-splurges")) expect(a.costMax, a.id).toBeGreaterThan(0);
    },
  );
});
