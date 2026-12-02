// Local-only checks against the REAL validated library (git-ignored .private/library-v2/generated). Skipped when absent.
// Proves the engine consumes every mapped clarification requirement (no silently ignored condition) and that the recorded owner
// movement and age-dependence tables are evidenced by the resolved edition text. Reads premium text locally; asserts only booleans.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildEngineLibrary, emptyProfile, evaluateEdition } from "../passport/v2/index";
import { AGE_DEPENDENT, OWNER_MOVEMENT, OWNER_MOVEMENT_CUES } from "../passport/v2/owner-movement";
import type { CoreRecord, EditionRecord } from "../passport/library/types";

const DIR = ".private/library-v2/generated/";
const HAVE = ["cores", "editions", "clarification-map", "premium-projection"].every((f) =>
  existsSync(`${DIR}${f}.json`),
);
const read = <T>(f: string) => JSON.parse(readFileSync(`${DIR}${f}.json`, "utf8")) as T;
const NOW = Date.UTC(2026, 11, 2);

describe.skipIf(!HAVE)("engine v2 against the real manifest", () => {
  const cores = HAVE ? read<CoreRecord[]>("cores") : [];
  const editions = HAVE ? read<EditionRecord[]>("editions") : [];
  const lib = HAVE ? buildEngineLibrary(cores, editions) : { version: 1 as const, cores: [] };
  const eds = lib.cores.flatMap((c) => c.editions.map((e) => ({ c, e })));

  it("every clarification and material string of every released edition has a disposition", () => {
    expect(eds.length).toBeGreaterThan(150);
    for (const { e } of eds) {
      for (const q of e.clarify) expect(q.kind, `${e.id} ${q.key}`).not.toBeNull();
      for (const m of e.materials) expect(m.cls, `${e.id} ${m.key}`).not.toBeNull();
    }
    const map = read<{ key: string; d: unknown }[]>("clarification-map");
    const unmapped = map.filter((r) => r.d === null).map((r) => r.key);
    // an unmapped string may exist only on an edition the pipeline did not release
    for (const k of unmapped)
      for (const { e } of eds) expect(e.clarify.some((q) => q.key === k)).toBe(false);
  });

  it("the engine consumes every mapped requirement: each required fact is asked or decided for a blank-clarification adult", () => {
    const p = emptyProfile();
    p.lifeStage = "adult";
    for (const { c, e } of eds) {
      const r = evaluateEdition(e, c, { profile: p, today: {}, now: NOW });
      const keys = new Set<string>();
      for (const q of e.clarify) {
        if (q.kind === "quiz_fact" || q.kind === "skill")
          for (const k of [q.clarifyKey, ...q.also]) if (k) keys.add(k);
        if (q.kind === "equipment" && q.clarifyKey) keys.add(q.clarifyKey);
      }
      for (const k of keys) {
        const handled =
          r.ask.includes(k) ||
          r.verdict === "incompatible" ||
          (k === "settled" && r.ask.length > 0) || // recently welcomed unknown: the individual facts are asked
          k === "heat";
        expect(handled, `${e.id} requirement ${k} is neither asked nor decided`).toBe(true);
      }
      // every precheck or owner-ability row surfaces as a disclosed pre-start check
      if (e.clarify.some((q) => q.kind === "owner_ability"))
        expect(r.prechecks).toContain("row:owner_ability");
      if (e.clarify.some((q) => q.rule === "fees-policy"))
        expect(r.prechecks).toContain("fees_not_included");
    }
  });

  it("recorded owner-movement entries are evidenced by the resolved text; every full_only edition is resolved or asks", () => {
    const prem = new Map<string, string>();
    for (const c of read<
      {
        editions: {
          id: string;
          instructions: {
            steps: { body: string }[];
            specifics: string | null;
            safety: string | null;
          } | null;
        }[];
      }[]
    >("premium-projection"))
      for (const x of c.editions)
        if (x.instructions)
          prem.set(
            x.id,
            [
              ...x.instructions.steps.map((s) => s.body),
              x.instructions.specifics ?? "",
              x.instructions.safety ?? "",
            ].join(" "),
          );
    for (const [id, cue] of Object.entries(OWNER_MOVEMENT_CUES)) {
      if (!eds.some(({ e }) => e.id === id)) continue; // held since: not released
      expect(cue.test(prem.get(id) ?? ""), id).toBe(true);
    }
    for (const { e } of eds) {
      if (e.ownerMobility === "full_only")
        expect(e.id in OWNER_MOVEMENT, `${e.id} full_only is recorded`).toBe(true);
    }
  });

  it("all-stage editions with age-dependent wording are recorded; the label alone never clears an unknown stage", () => {
    const prem = new Map<string, string>();
    for (const c of read<
      {
        editions: {
          id: string;
          instructions: {
            steps: { body: string }[];
            specifics: string | null;
            safety: string | null;
          } | null;
        }[];
      }[]
    >("premium-projection"))
      for (const x of c.editions)
        if (x.instructions)
          prem.set(
            x.id,
            [
              ...x.instructions.steps.map((s) => s.body),
              x.instructions.specifics ?? "",
              x.instructions.safety ?? "",
            ].join(" "),
          );
    const age =
      /\b(puppy|puppies|older dogs?|senior dogs?|elderly|vaccinat\w+|adolescen\w+|teething)\b/i;
    const all = ["puppy", "young_adult", "adult", "mature", "senior"];
    for (const { e } of eds) {
      if (!all.every((s) => e.lifeStages.includes(s as never))) continue;
      if (age.test(prem.get(e.id) ?? ""))
        expect(e.id in AGE_DEPENDENT, `${e.id} carries age wording`).toBe(true);
    }
  });
});
