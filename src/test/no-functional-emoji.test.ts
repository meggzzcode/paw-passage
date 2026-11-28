// Standard OS emoji must not be the product's visual language (V11 visual rule 2). Functional UI uses lucide-react icons
// (see components/ui/AppIcon.tsx) plus readable labels. Brand glyphs (heart, paw, star, sparkle) and plain text marks
// (check, arrows, stars used as ratings) are allowed. Customers may type emoji in their own text; that is data, not source.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(process.cwd(), "src");
const BRAND = /❤️?|\u{1F43E}|✨|⭐|\u{1F31F}|\u{1F49B}/gu;
const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}️/u;

/** TODO(lead): files that still carry functional emoji and are owned by other workers; remove each entry once cleaned. */
const ALLOW_FILES = new Set<string>([
  "components/site/HeroCollage.tsx", // "coffee date" caption emoji (marketing collage)
]);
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
});
