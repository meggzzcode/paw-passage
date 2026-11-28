import { describe, expect, it } from "vitest";
import { mk } from "./passport-engine.test";
import { rank, type Ctx, type History } from "@/passport/engine";
import { filterPreviews } from "@/passport/preview-view";
import { SHORTCUTS } from "@/passport/shortcuts";
import type { PreviewItem } from "@/lib/previews";

const ctx: Ctx = { dog: {}, owner: {}, unlocked: false };
const hist: History = { done: new Set(), favorites: new Set(), skipped: new Set() };
const ids = (r: ReturnType<typeof rank>) => (r.ok ? r.ranked.map((x) => x.adventure.id) : []);

describe("time and spending limits compare the maximum", () => {
  const wide = mk({ minutesMin: 10, minutesMax: 45, costMin: 0, costMax: 30 });
  const short = mk({ minutesMin: 5, minutesMax: 15, costMin: 0, costMax: 0 });
  const mid = mk({ minutesMin: 10, minutesMax: 30, costMin: 0, costMax: 15 });
  const lib = [wide, short, mid];

  it("'Up to 15 / 30 min' never returns an adventure that can run longer", () => {
    expect(ids(rank(lib, ctx, { minutes: 15 }, hist))).toEqual([short.id]);
    const r30 = ids(rank(lib, ctx, { minutes: 30 }, hist));
    expect(r30).toContain(short.id);
    expect(r30).toContain(mid.id);
    expect(r30).not.toContain(wide.id);
  });

  it("the advanced 'Free' budget means costMax is 0; other tiers use the maximum too", () => {
    expect(ids(rank(lib, ctx, { budget: 0 }, hist))).toEqual([short.id]);
    const r15 = ids(rank(lib, ctx, { budget: 15 }, hist));
    expect(r15).toContain(mid.id);
    expect(r15).not.toContain(wide.id);
  });

  it("the Quick & easy shortcut (15 minutes at most) and No-spend shortcut are exact", () => {
    const quick = SHORTCUTS.find((s) => s.slug === "ten-minutes");
    expect(quick?.filters).toEqual({ minutes: 15, quick: true });
    expect(ids(rank(lib, ctx, quick?.filters ?? {}, hist))).toEqual([short.id]);
    expect(SHORTCUTS.find((s) => s.slug === "no-spend")?.refine?.(wide)).toBe(false);
  });

  it("previews: time and budget use the maximum", () => {
    const p = (id: string, o: Partial<PreviewItem>) =>
      ({
        id,
        minutesMin: 10,
        minutesMax: 45,
        costMin: 0,
        costMax: 30,
        setting: "either",
        lifeStages: [],
        ...o,
      }) as unknown as PreviewItem;
    const items = [p("a", {}), p("b", { minutesMax: 15, costMax: 0 })];
    expect(filterPreviews(items, { time: 15 }).map((i) => i.id)).toEqual(["b"]);
    expect(filterPreviews(items, { budget: "free" }).map((i) => i.id)).toEqual(["b"]);
  });
});
