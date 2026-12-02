// Keepsake behaviour that Save v3 and the isolation work must not disturb. Tests the EXISTING module; rendering is unchanged.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { KEEPSAKE_FAMILIES } from "../passport/schema";
import {
  MAX_PHOTO_BYTES,
  PhotoError,
  loadPhotoFile,
  photoErrorMessage,
} from "../passport/keepsake/photo";
import { makeKeepsakeBlob, type KeepsakeSpec } from "../passport/keepsake/render";
import { KEEPSAKE_FAMILY_LIST, THEME_REGISTRY, themeFor } from "../passport/keepsake/themes";
import { addEntry, markKeepsake } from "../passport/save-v3/journal";
import { emptySaveV3 } from "../passport/save-v3/upgrade";
import { validateSaveV3 } from "../passport/save-v3/validate";

const blob = (size: number, type: string) => ({ size, type }) as unknown as Blob;

describe("file validation", () => {
  it("rejects oversized and non-image files before decoding", async () => {
    await expect(loadPhotoFile(blob(MAX_PHOTO_BYTES + 1, "image/jpeg"))).rejects.toMatchObject({
      code: "too-large",
    });
    await expect(loadPhotoFile(blob(100, "application/pdf"))).rejects.toMatchObject({
      code: "not-image",
    });
  });
  it("an undecodable image is 'unreadable' and the decoded bitmap is released", async () => {
    const close = vi.fn();
    vi.stubGlobal("createImageBitmap", () => Promise.resolve({ width: 0, height: 0, close }));
    await expect(loadPhotoFile(blob(100, "image/png"))).rejects.toBeInstanceOf(PhotoError);
    expect(close).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
  it("each failure has plain words", () => {
    expect(photoErrorMessage(new PhotoError("too-large"))).toMatch(/20 MB/);
    expect(photoErrorMessage(new PhotoError("not-image"))).toMatch(/image/);
    expect(photoErrorMessage(new Error("x"))).toMatch(/couldn't be read/);
  });
});

describe("templates and theme fallback", () => {
  it("every supported family has themes, and the schema and renderer agree on the family list", () => {
    expect([...KEEPSAKE_FAMILY_LIST].sort()).toEqual([...KEEPSAKE_FAMILIES].sort());
    for (const f of KEEPSAKE_FAMILY_LIST) expect(THEME_REGISTRY[f].length).toBeGreaterThan(0);
  });
  it("an unknown or wrong-family theme falls back to the family default", () => {
    for (const f of KEEPSAKE_FAMILY_LIST) {
      expect(themeFor(f, "no-such-theme").id).toBe(THEME_REGISTRY[f][0]);
    }
    const other = KEEPSAKE_FAMILY_LIST.find((f) => f !== KEEPSAKE_FAMILY_LIST[0])!;
    expect(themeFor(KEEPSAKE_FAMILY_LIST[0]!, THEME_REGISTRY[other][0]!).family).toBe(
      KEEPSAKE_FAMILY_LIST[0],
    );
  });
});

describe("export failure", () => {
  it("rejects with a normal Error (the screen shows its own message) when no canvas is available", async () => {
    const spec = { template: "postcard", variant: "square" } as unknown as KeepsakeSpec;
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    await expect(makeKeepsakeBlob(spec, null)).rejects.toThrow(/Canvas is not available/);
    vi.restoreAllMocks();
  });
});

describe("no upload and no false sync claim", () => {
  const dir = "src/passport/keepsake";
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".ts"))
    .map((f) => [f, readFileSync(join(dir, f), "utf8")] as const);
  it("keepsake modules never touch the network, storage or beacons", () => {
    for (const [f, text] of files)
      expect(text, f).not.toMatch(
        /\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|localStorage|sessionStorage|indexedDB/,
      );
  });
  it("the screen says photos stay on the device and never claims they are synced or stored online", () => {
    const ui = readFileSync("src/components/passport/Keepsake.tsx", "utf8");
    expect(ui).toMatch(/never uploaded or synced/);
    expect(ui).not.toMatch(/backed up online|saved online|stored online|synced to your account/i);
  });
  it("the synced keepsake record is a marker only: no pixels, no data URL, no file name", () => {
    let s = addEntry(emptySaveV3(), {
      id: "m-aaaaaaaaaaaaaaaa",
      adventure: "adv-aaaaaa",
      kind: "memory",
      text: "t",
      now: 1,
    });
    s = markKeepsake(s, "m-aaaaaaaaaaaaaaaa", { family: "poster", theme: "t" }, 5);
    expect(validateSaveV3(s)).toBeNull();
    expect(JSON.stringify(s)).not.toMatch(/data:image|blob:|\.png|\.jpg/);
  });
});
