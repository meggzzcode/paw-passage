// The NEW adventure library on the server (Phase 6 integration, docs/PHASE6-INTEGRATION.md). SERVER-ONLY: never import this from a
// route, a component or src/lib. The data comes from one runtime file built by scripts/library-v2-runtime.mjs from the generated,
// git-ignored artifacts and shipped inside the function (netlify.toml `included_files`), so it is never part of any client output.
// Three views of it, from least to most private:
//   engine facts  -> POST /api/discovery/match (no instructions at all)
//   public cards  -> catalogue list/detail (the PUBLIC projection: allow-listed fields, no instructions)
//   premium       -> entitled endpoint only (the resolved premium projection), with an ETag, never publicly cacheable.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { PublicCard } from "../../passport/library/types.ts";
import type { EngineLibrary } from "../../passport/v2/library.ts";
import type { CoreInfo } from "../../passport/save-v3/rewards.ts";
import type { PreviewDeps } from "./preview-v2.ts";

export interface LibraryV2Runtime {
  v: 1;
  sourceSha256: string;
  engine: EngineLibrary;
  publicProjection: {
    cards: PublicCard[];
    collections: { id: string; available: number }[];
    version: number;
  };
  premium: unknown[];
  rewardCores: CoreInfo[];
}

const Shape = z.object({
  v: z.literal(1),
  sourceSha256: z.string(),
  engine: z
    .object({ version: z.literal(1), cores: z.array(z.object({ id: z.string() }).passthrough()) })
    .passthrough(),
  publicProjection: z
    .object({ cards: z.array(z.object({ id: z.string() }).passthrough()) })
    .passthrough(),
  premium: z.array(z.object({ id: z.string() }).passthrough()),
  rewardCores: z.array(z.object({ id: z.string(), counted: z.boolean() }).passthrough()),
});

/** Strict-enough structural check: an unreadable or misshapen file is "no library" (fail closed), never a partial one. */
export function parseLibraryV2(raw: unknown): LibraryV2Runtime | null {
  const r = Shape.safeParse(raw);
  return r.success ? (raw as LibraryV2Runtime) : null;
}

export const RUNTIME_RELATIVE = [".private", "library-v2", "runtime", "library-v2.json"] as const;

/** Reads the runtime file from the function root (Netlify included_files) or the working directory. Absent means null. */
export function loadLibraryV2(
  roots: string[] = [process.env["LAMBDA_TASK_ROOT"] ?? "", process.cwd()],
): LibraryV2Runtime | null {
  for (const r of roots) {
    if (!r) continue;
    const f = join(r, ...RUNTIME_RELATIVE);
    try {
      if (existsSync(f)) return parseLibraryV2(JSON.parse(readFileSync(f, "utf8")));
    } catch {
      return null;
    }
  }
  return null;
}

let cached: { lib: LibraryV2Runtime | null } | undefined;
/** Parsed once per function instance. */
export function libraryV2Cached(): LibraryV2Runtime | null {
  cached ??= { lib: loadLibraryV2() };
  return cached.lib;
}

export function previewDepsFor(lib: LibraryV2Runtime, now: number): PreviewDeps {
  const cards = new Map(lib.publicProjection.cards.map((c) => [c.id, c] as const));
  return { lib: lib.engine, cards, now };
}

const etagOf = (s: string) => `"${createHash("sha256").update(s).digest("hex").slice(0, 32)}"`;
type Memo = {
  lib: LibraryV2Runtime;
  list: string;
  premium: string;
  engine: string;
  listTag: string;
  premiumTag: string;
  engineTag: string;
};
let memo: Memo | undefined;
function memoFor(lib: LibraryV2Runtime): Memo {
  if (memo?.lib === lib) return memo;
  // life stages per core: the union over its engine editions (facts, no prose), so public browse can filter by life stage
  const stages = new Map(
    lib.engine.cores.map((c) => [
      c.id,
      [...new Set(c.editions.flatMap((e) => e.lifeStages))].sort(),
    ]),
  );
  const list = JSON.stringify({
    ok: true,
    version: lib.publicProjection.version,
    collections: lib.publicProjection.collections,
    items: lib.publicProjection.cards.map((c) => {
      const x = c as unknown as Record<string, unknown>;
      return {
        id: x["id"],
        title: x["title"],
        collection: x["collection"],
        hook: x["hook"],
        duration: x["duration"],
        cost: x["cost"],
        setting: x["setting"],
        // PUBLIC projection facts for browse filters (time, setting, extra cost, equipment) and the life-stage union from engine facts
        structured: x["structured"],
        additionalEquipmentCost: x["additionalEquipmentCost"],
        needsEquipment: !/^\s*(none|no)\b/i.test(String(x["requiredEquipment"] ?? "")),
        lifeStages: stages.get(String(x["id"])) ?? [],
      };
    }),
  });
  const premium = JSON.stringify({ ok: true, version: 1, library: lib.premium });
  const engine = JSON.stringify({ ok: true, version: 1, engine: lib.engine });
  memo = {
    lib,
    list,
    premium,
    engine,
    listTag: etagOf(list),
    premiumTag: etagOf(premium),
    engineTag: etagOf(engine),
  };
  return memo;
}

export const catalogueList = (lib: LibraryV2Runtime) => {
  const m = memoFor(lib);
  return { text: m.list, etag: m.listTag };
};
/** The public card for one core id, or null. Only the public projection is consulted. */
export const catalogueDetail = (lib: LibraryV2Runtime, id: string): PublicCard | null =>
  lib.publicProjection.cards.find((c) => c.id === id) ?? null;
export const premiumLibrary = (lib: LibraryV2Runtime) => {
  const m = memoFor(lib);
  return { text: m.premium, etag: m.premiumTag };
};
/** Engine facts (editions, dispositions, labels; NO instructions) for the client engine. Entitled delivery only. */
export const engineLibrary = (lib: LibraryV2Runtime) => {
  const m = memoFor(lib);
  return { text: m.engine, etag: m.engineTag };
};
