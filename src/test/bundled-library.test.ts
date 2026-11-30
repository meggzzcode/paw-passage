// The premium catalogue bundled with the server function (owner decision 2026-11-30, docs/PREMIUM-IN-REPO.md): the REAL handler over
// EMPTY in-memory stores serves the bundled library to an entitled session only, the stores stay the primary override, and the
// public endpoints carry no paid text. Never prints card text: assertions compare counts, ids and field names only.
import { describe, expect, it } from "vitest";
import { bundledLibrary } from "../server/passport/bundled-library";
import { FORBIDDEN_KEYS } from "../server/passport/previews";
import { Device, SECRET_FIELDS, world } from "./premium-e2e-harness";
import { syntheticPremium } from "../passport/fixtures/premium.synthetic";

const lib = bundledLibrary();
const ids = (lib.adventures as { id: string }[]).map((a) => a.id);
const premiumTexts = () =>
  (lib.adventures as Record<string, unknown>[]).flatMap((a) =>
    [
      a["clue"],
      a["reveal"],
      a["objective"],
      a["twist"],
      ...((a["instructions"] as string[]) ?? []),
    ].filter((x): x is string => typeof x === "string" && x.length >= 12),
  );

describe("bundled premium library", () => {
  it("holds the 100 published premium adventures and a preview index of 50 premium showcase teasers", () => {
    expect(ids).toHaveLength(100);
    expect(new Set(ids).size).toBe(100);
    expect(lib.previewIndex).not.toBeNull();
    expect(lib.previewIndex!.total).toBe(117);
    expect(lib.previewIndex!.collections).toBe(25);
    expect(lib.previewIndex!.items.filter((i) => i.access === "premium")).toHaveLength(50);
  });

  it("an empty store serves it to an entitled session only (no env var, no import step)", async () => {
    const w = world({ seedPremium: false, bundled: lib });
    const anon = new Device(w);
    const none = await anon.premium();
    expect(none.status).toBe(401);
    for (const t of premiumTexts().slice(0, 40)) expect(none.text.includes(t)).toBe(false);

    const d = new Device(w);
    expect((await d.activate()).status).toBe(200);
    const r = await d.premium();
    expect(r.status).toBe(200);
    expect((r.json["adventures"] as { id: string }[]).map((a) => a.id).sort()).toEqual(
      [...ids].sort(),
    );
    for (const f of SECRET_FIELDS)
      expect((r.json["adventures"] as Record<string, unknown>[]).every((a) => f in a)).toBe(true);
  });

  it("without a bundle an empty store serves nothing (the bundle is injected only by netlify.ts)", async () => {
    const w = world({ seedPremium: false });
    const d = new Device(w);
    await d.activate();
    expect((await d.premium()).json["adventures"]).toEqual([]);
  });

  it("the store stays the primary override: a stored library wins over the bundle", async () => {
    const w = world({ bundled: lib });
    const d = new Device(w);
    await d.activate();
    const got = (await d.premium()).json["adventures"] as { id: string }[];
    expect(got.map((a) => a.id)).not.toContain(ids[0]);
    expect(got.length).toBe(syntheticPremium.length + 1);
  });

  it("public summary counts come from the bundle; public previews carry no paid text or forbidden key", async () => {
    const w = world({ seedPremium: false, bundled: lib });
    const anon = new Device(w);
    const s = await anon.call("GET", "/api/premium/summary");
    expect(s.json["count"]).toBe(100);
    expect(s.json["collections"].length).toBeGreaterThan(20);
    const p = await anon.call("GET", "/api/previews");
    expect(p.status).toBe(200);
    expect(p.json["items"]).toHaveLength(lib.previewIndex!.items.length);
    expect(p.res.headers.get("x-pp-synthetic")).toBeNull();
    const m = await anon.call("POST", "/api/previews/match", {});
    for (const body of [s.text, p.text, m.text]) {
      for (const t of premiumTexts())
        expect(body.includes(t), "paid text in a public response").toBe(false);
      for (const k of FORBIDDEN_KEYS) expect(body.includes(`"${k}"`), k).toBe(false);
    }
  });
});
