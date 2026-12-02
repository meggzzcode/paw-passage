// Truth table for the cutover flag guard (docs/PHASE6-INTEGRATION.md section 2). Every row: what is requested, what takes effect.
import { describe, expect, it } from "vitest";
import { buildFlagProblems, resolveFlags, uiState, type Env } from "../passport/flag-guard";

const CUT = "1800000000000";
type Row = [string, Env, boolean, { endpoints: boolean; v3: boolean; ok: boolean }];
const ON: Env = { VITE_UI_V2: "all", VITE_LIBRARY_V2: "on" };
const rows: Row[] = [
  ["nothing set (today)", {}, true, { endpoints: false, v3: false, ok: true }],
  [
    "explicit off values",
    { VITE_UI_V2: "0", VITE_LIBRARY_V2: "off" },
    true,
    { endpoints: false, v3: false, ok: true },
  ],
  ["UI only", { VITE_UI_V2: "all" }, true, { endpoints: false, v3: false, ok: false }],
  ["library only", { VITE_LIBRARY_V2: "on" }, true, { endpoints: false, v3: false, ok: false }],
  [
    "UI surface list (partial) with library",
    { VITE_UI_V2: "home,shell", VITE_LIBRARY_V2: "on" },
    true,
    { endpoints: false, v3: false, ok: false },
  ],
  ["UI and library, runtime file present", ON, true, { endpoints: true, v3: false, ok: true }],
  ["UI and library, runtime file missing", ON, false, { endpoints: false, v3: false, ok: false }],
  [
    "v3 only",
    { PP_SAVE_V3_WRITES: "on", PP_RELEASE_CUTOVER_AT: CUT },
    true,
    { endpoints: false, v3: false, ok: false },
  ],
  [
    "v3 with UI and library, no cutover time",
    { ...ON, PP_SAVE_V3_WRITES: "on" },
    true,
    { endpoints: true, v3: false, ok: false },
  ],
  [
    "v3 with bad cutover time",
    { ...ON, PP_SAVE_V3_WRITES: "on", PP_RELEASE_CUTOVER_AT: "soon" },
    true,
    { endpoints: true, v3: false, ok: false },
  ],
  [
    "v3 with UI and library but no runtime file",
    { ...ON, PP_SAVE_V3_WRITES: "on", PP_RELEASE_CUTOVER_AT: CUT },
    false,
    { endpoints: false, v3: false, ok: false },
  ],
  [
    "v3 with library but UI partial",
    {
      VITE_UI_V2: "home",
      VITE_LIBRARY_V2: "on",
      PP_SAVE_V3_WRITES: "on",
      PP_RELEASE_CUTOVER_AT: CUT,
    },
    true,
    { endpoints: false, v3: false, ok: false },
  ],
  [
    "everything consistent",
    { ...ON, PP_SAVE_V3_WRITES: "on", PP_RELEASE_CUTOVER_AT: CUT },
    true,
    { endpoints: true, v3: true, ok: true },
  ],
  [
    "v3 flag with a non-'on' value",
    { ...ON, PP_SAVE_V3_WRITES: "1", PP_RELEASE_CUTOVER_AT: CUT },
    true,
    { endpoints: true, v3: false, ok: true },
  ],
  [
    "cutover time alone",
    { PP_RELEASE_CUTOVER_AT: CUT },
    true,
    { endpoints: false, v3: false, ok: false },
  ],
];
describe("flag guard truth table (fails closed)", () => {
  for (const [name, env, runtime, want] of rows)
    it(name, () => {
      const d = resolveFlags(env, { runtimePresent: runtime });
      expect({ endpoints: d.libraryEndpoints, v3: d.v3Writes, ok: d.consistent }).toEqual(want);
      if (!d.consistent) expect(d.reasons.length).toBeGreaterThan(0);
      // never half-on: v3 implies the new library endpoints
      if (d.v3Writes) expect(d.libraryEndpoints).toBe(true);
    });
  it("every combination of the four main switches never enables v3 without the library, or the library without both UI and library flags", () => {
    for (const ui of [undefined, "all", "home"])
      for (const lib of [undefined, "on"])
        for (const v3 of [undefined, "on"])
          for (const cut of [undefined, CUT])
            for (const runtime of [true, false]) {
              const d = resolveFlags(
                {
                  ...(ui ? { VITE_UI_V2: ui } : {}),
                  ...(lib ? { VITE_LIBRARY_V2: lib } : {}),
                  ...(v3 ? { PP_SAVE_V3_WRITES: v3 } : {}),
                  ...(cut ? { PP_RELEASE_CUTOVER_AT: cut } : {}),
                },
                { runtimePresent: runtime },
              );
              if (d.v3Writes)
                expect(d.libraryEndpoints && !!cut && ui === "all" && lib === "on" && runtime).toBe(
                  true,
                );
              if (d.libraryEndpoints) expect(ui === "all" && lib === "on" && runtime).toBe(true);
            }
  });
  it("email and Tier B only fall back to off, never half-on", () => {
    expect(resolveFlags({ AUTH_EMAIL_ENABLED: "true" }, { runtimePresent: false })).toMatchObject({
      emailSignIn: false,
      consistent: false,
    });
    expect(
      resolveFlags(
        { AUTH_EMAIL_ENABLED: "true", RESEND_API_KEY: "k", AUTH_EMAIL_FROM: "a" },
        { runtimePresent: false },
      ).emailSignIn,
    ).toBe(true);
    expect(
      resolveFlags(
        { AUTH_PURCHASE_EMAIL_LOOKUP_ENABLED: "true", GUMROAD_SALES_TOKEN: "t" },
        { runtimePresent: false },
      ).tierB,
    ).toBe(false);
  });
  it("the build check refuses inconsistent flags and ignores run-time-only email problems", () => {
    expect(buildFlagProblems({})).toEqual([]);
    expect(buildFlagProblems(ON)).toEqual([]);
    expect(buildFlagProblems({ VITE_UI_V2: "all" })).toEqual(["ui_without_library"]);
    expect(buildFlagProblems({ VITE_LIBRARY_V2: "on" })).toEqual(["library_without_ui"]);
    expect(buildFlagProblems({ AUTH_EMAIL_ENABLED: "true" })).toEqual([]);
  });
  it("uiState reads off, all and a list", () => {
    expect([
      uiState(undefined),
      uiState("0"),
      uiState("all"),
      uiState("true"),
      uiState("home,shell"),
    ]).toEqual(["off", "off", "all", "all", "partial"]);
  });
});
