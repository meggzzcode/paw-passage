// The premium catalogue that ships INSIDE the server function bundle (owner decision 2026-11-30, docs/PREMIUM-IN-REPO.md).
// SERVER-ONLY. Imported by src/server/passport/netlify.ts and nothing else (a test pins that, and the leak scanner proves the
// browser build does not contain the text). Never import this from a route, a component or src/lib: the bundler would put the
// whole paid catalogue into a client chunk.
import { bundledAdventures } from "../../../private-content/premium/index";
import previewsIndex from "../../../private-content/premium/previews-index.json";
import { parsePreviewIndex, type PreviewIndex } from "./previews";

export type BundledLibrary = {
  /** Every premium adventure, as the importer would store it. */
  adventures: unknown[];
  /** The public preview projection (showcase teasers, free teasers, match records), same shape the import writes. */
  previewIndex: PreviewIndex | null;
};

let cached: BundledLibrary | undefined;

/** The bundled library (parsed once per function instance). */
export function bundledLibrary(): BundledLibrary {
  cached ??= {
    adventures: bundledAdventures,
    previewIndex: parsePreviewIndex(previewsIndex),
  };
  return cached;
}
