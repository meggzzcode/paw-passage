// Build-time registry loader (Node only; never imported by client code). Reads the stamp slugs (content/stamps.yml) and the keepsake
// family/theme ids (src/passport/keepsake/themes*.ts) as text, so the script needs no TypeScript module graph from the page code.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Registry } from "./vocab.ts";

export function loadRegistry(root: string): Registry {
  const stamps = new Set(
    [
      ...readFileSync(join(root, "content/stamps.yml"), "utf8").matchAll(/slug:\s*"([a-z0-9-]+)"/g),
    ].map((m) => m[1]!),
  );
  const themes: Record<string, string[]> = {};
  const push = (family: string, id: string) => (themes[family] ??= []).push(id);
  // THEME_REGISTRY order: base themes, then EXTRA_THEMES, then MORE_THEMES (the first theme of a family is its fallback)
  for (const f of ["themes.ts", "themes-extra.ts", "themes-more.ts"]) {
    const t = readFileSync(join(root, "src/passport/keepsake", f), "utf8");
    for (const m of t.matchAll(/\bid:\s*"([a-z0-9-]+)",\s*family:\s*"([a-z0-9-]+)"/g))
      push(m[2]!, m[1]!);
    for (const m of t.matchAll(/\bx\(\s*"([a-z0-9-]+)",\s*"([a-z0-9-]+)"/g)) push(m[2]!, m[1]!);
  }
  return { stamps, themes };
}
