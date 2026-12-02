// Image-mapping architecture. The data lives in image-map.json (core or edition id -> existing asset path + accurate-subject flag).
// The build check fails loudly when a PRIMARY commercial card has no entry, or has a "mapped" entry whose asset is missing, excluded or
// not flagged as an accurate subject. An explicit `gap` entry is allowed (and reported); no placeholder art is ever substituted.
import type { CoreRecord } from "./types.ts";
import { PRIMARY_CARD_REFS } from "./vocab.ts";

export interface ImageEntry {
  status: "mapped" | "gap";
  asset?: string;
  accurateSubject?: boolean;
  note?: string;
}
export interface ImageMap {
  version: 1;
  excludedAssets: Record<string, string>;
  entries: Record<string, ImageEntry>;
}
export interface ImageCheck {
  errors: string[];
  gaps: string[]; // primary cards with an explicit gap
  mapped: string[];
}
export function checkImageMap(
  cores: readonly CoreRecord[],
  map: ImageMap,
  exists: (assetPath: string) => boolean,
  primaryRefs: readonly string[] = PRIMARY_CARD_REFS,
): ImageCheck {
  const out: ImageCheck = { errors: [], gaps: [], mapped: [] };
  const byId = new Map(cores.map((c) => [c.id, c]));
  for (const [id, e] of Object.entries(map.entries)) {
    const key = id.replace(/-V-.*$/, "");
    if (!byId.has(key)) out.errors.push(`image map entry for unknown id ${id}`);
    if (e.status === "mapped") {
      if (!e.asset) out.errors.push(`${id}: mapped without an asset`);
      else if (map.excludedAssets[e.asset])
        out.errors.push(`${id}: asset ${e.asset} is excluded (${map.excludedAssets[e.asset]})`);
      else if (!exists(e.asset)) out.errors.push(`${id}: asset ${e.asset} does not exist`);
      if (e.accurateSubject !== true)
        out.errors.push(`${id}: mapped asset is not flagged as an accurate subject`);
    } else if (e.status !== "gap") out.errors.push(`${id}: unknown status`);
  }
  for (const ref of primaryRefs) {
    const c = cores.find((x) => x.ref === ref);
    if (!c?.customerVisible) continue;
    const e = map.entries[c.id];
    if (!e)
      out.errors.push(
        `${c.id}: primary card has no image entry (add a mapped asset or an explicit gap)`,
      );
    else if (e.status === "gap") out.gaps.push(c.id);
    else out.mapped.push(c.id);
  }
  return out;
}
