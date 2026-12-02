// Premium-library leak detection helpers, shared by scripts/check-leaks.mjs and the tests (pure; no file access).
// Fragments come from the premium projection (kept in the git-ignored local directory). A scanned file is decoded (JSON and HTML
// escapes), normalized (lower case, punctuation removed) and searched for (a) any whole premium fragment of at least MIN_FRAGMENT
// characters and (b) any contiguous RUN_WORDS-word run of premium text. Excerpt-overlap is supplementary: this is a build gate, not the
// security boundary (server-side entitlement is).
import { normFragment, words } from "./text.ts";

export const MIN_FRAGMENT = 30;
export const RUN_WORDS = 12;

export interface LibraryFragments {
  exact: string[]; // normalized whole fragments (>= MIN_FRAGMENT chars)
  runs: Set<string>; // RUN_WORDS-word runs
}

/** Every premium string of a premium-projection document (array of cores as written by the ingest pipeline). */
export function premiumStrings(doc: unknown): string[] {
  const out: string[] = [];
  const walk = (v: unknown, key: string) => {
    if (typeof v === "string") {
      // identifiers and short labels are not premium prose
      if (key !== "id" && key !== "collection" && key !== "form") out.push(v);
    } else if (Array.isArray(v)) v.forEach((x) => walk(x, key));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  walk(doc, "");
  return out;
}
export function fragmentsFrom(doc: unknown): LibraryFragments {
  const exact = new Set<string>();
  const runs = new Set<string>();
  for (const s of premiumStrings(doc)) {
    const n = normFragment(s);
    if (n.length >= MIN_FRAGMENT) exact.add(n);
    const w = words(s);
    for (let i = 0; i + RUN_WORDS <= w.length; i++) runs.add(w.slice(i, i + RUN_WORDS).join(" "));
  }
  return { exact: [...exact], runs };
}

/** Undo the escapes a bundler or HTML serializer may apply to text, so a leaked sentence is recognized however it was embedded. */
export function decodeEmbedded(text: string): string {
  return text
    .replace(/\\u\{?([0-9a-fA-F]{4,6})\}?/g, (_m, h: string) =>
      String.fromCodePoint(parseInt(h, 16)),
    )
    .replace(/\\x([0-9a-fA-F]{2})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_m, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&(?:rsquo|lsquo);/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/[‘’]/g, "'");
}

export interface LeakHit {
  kind: "fragment" | "run";
  length: number;
  start: string; // first 40 characters only; fragments are never printed in full
}
/** Scans one text body. Returns at most `max` hits. */
export function scanForLibraryText(text: string, f: LibraryFragments, max = 3): LeakHit[] {
  const hits: LeakHit[] = [];
  const norm = normFragment(decodeEmbedded(text));
  for (const x of f.exact) {
    if (norm.includes(x)) {
      hits.push({ kind: "fragment", length: x.length, start: x.slice(0, 40) });
      if (hits.length >= max) return hits;
    }
  }
  const w = norm.split(" ");
  for (let i = 0; i + RUN_WORDS <= w.length; i++) {
    const r = w.slice(i, i + RUN_WORDS).join(" ");
    if (f.runs.has(r)) {
      hits.push({ kind: "run", length: r.length, start: r.slice(0, 40) });
      i += RUN_WORDS; // report distinct places, not every overlapping window
      if (hits.length >= max) break;
    }
  }
  return hits;
}
