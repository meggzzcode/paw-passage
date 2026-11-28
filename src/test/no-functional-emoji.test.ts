// Standard OS emoji must not be the product's visual language (V11 visual rule 2). Functional UI uses lucide-react icons
// (see components/ui/AppIcon.tsx) plus readable labels. Brand glyphs (heart, paw, star, sparkle) and plain text marks
// (check, arrows, stars used as ratings) are allowed. Customers may type emoji in their own text; that is data, not source.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(process.cwd(), "src");
const BRAND = /❤️?|\u{1F43E}|✨|⭐|\u{1F31F}|\u{1F49B}/gu;
const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}️/u;

/** Files allowed to carry emoji. Empty on purpose: add an entry only with a reason. */
const ALLOW_FILES = new Set<string>();
/** Functional text glyphs that must be lucide icons in customer-facing UI (check, back arrow, outline heart, weather marks). */
const FUNCTIONAL_GLYPHS = /[\u2713\u2714\u2190\u2661\u2602\u2600\u2302\u263E\u270E\u2606\u2615]/;
const UI_FILES = [/^components\//, /^routes\//, /^passport\/shortcuts\.ts$/];
/** Source that legitimately handles emoji as data (sanitisers, fixtures). */
const DATA_FILES = [/^test\//, /^passport\/keepsake\//, /^passport\/schema\.ts$/];

function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(n)) out.push(p);
  }
  return out;
}

describe("no functional emoji in UI source", () => {
  it("finds none outside the brand allowlist", () => {
    const bad: string[] = [];
    for (const f of walk(SRC)) {
      const rel = relative(SRC, f);
      if (ALLOW_FILES.has(rel) || DATA_FILES.some((r) => r.test(rel))) continue;
      readFileSync(f, "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (EMOJI.test(line.replace(BRAND, "")))
            bad.push(`${rel}:${i + 1}: ${line.trim().slice(0, 80)}`);
        });
    }
    expect(bad).toEqual([]);
  });

  it("uses icons, not text glyphs, for checks, back links, hearts and weather marks in UI text", () => {
    const bad: string[] = [];
    for (const f of walk(SRC)) {
      const rel = relative(SRC, f);
      if (!UI_FILES.some((r) => r.test(rel))) continue;
      readFileSync(f, "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
          if (FUNCTIONAL_GLYPHS.test(line))
            bad.push(`${rel}:${i + 1}: ${line.trim().slice(0, 80)}`);
        });
    }
    expect(bad).toEqual([]);
  });
});
