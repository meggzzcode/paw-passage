// Small pure text helpers shared by the pipeline, the projections and the leak scanner.
export const ALLOWED_TOKENS = ["{dog}", "{owner}", "{reward}"] as const;

/** `{...}` tokens other than the three allowed template fields. */
export function unresolvedTokens(s: string): string[] {
  return (s.match(/\{[^}]*\}/g) ?? []).filter(
    (t) => !(ALLOWED_TOKENS as readonly string[]).includes(t),
  );
}
export function words(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/\{(dog|owner|reward)\}/g, "$1")
    .replace(/[^a-z0-9'\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}
/** Normalized text for fragment scanning: lower case, punctuation and markup removed, single spaces. */
export function normFragment(s: string): string {
  return words(s).join(" ");
}
/** The set of every contiguous n-word run of a text. */
export function runs(s: string, n: number): Set<string> {
  const w = words(s);
  const out = new Set<string>();
  for (let i = 0; i + n <= w.length; i++) out.add(w.slice(i, i + n).join(" "));
  return out;
}
export function overlapRun(a: string, b: string, n = 12): string | null {
  const ra = runs(a, n);
  for (const r of runs(b, n)) if (ra.has(r)) return r;
  return null;
}
export function wordCount(s: string): number {
  return words(s).length;
}
/** Sentences, keeping a sentence's own text; abbreviations are rare in this library. */
export function sentences(s: string): string[] {
  return s
    .split(/(?<=[.!?:;])\s+/)
    .map((x) => x.trim())
    .filter(Boolean);
}
/** Deterministic JSON: object keys sorted, two-space indent, trailing newline. */
export function canonicalJson(v: unknown): string {
  const sort = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.map(sort);
    if (x && typeof x === "object") {
      return Object.fromEntries(
        Object.entries(x as Record<string, unknown>)
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
          .map(([k, v]) => [k, sort(v)]),
      );
    }
    return x;
  };
  return JSON.stringify(sort(v), null, 2) + "\n";
}
