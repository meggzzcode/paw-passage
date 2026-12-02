// Owner rule: the retired sentence "Your progress stays on this device." appears nowhere (code, copy, FAQ, docs).
// UI_PENDING lists UI-owned files that still carry it when this worker finished (the UI worker removes them). The test fails when a file
// listed there is already clean (remove it from the list) or when any OTHER file carries the sentence.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RE = /progress stays on (this|the) device/i;
const UI_PENDING = [
  "src/components/passport/AccessForms.tsx",
  "src/routes/privacy.tsx",
  "src/test/premium-client.test.tsx", // asserts the AccessForms sentence; changes with it
];
function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (n === "node_modules" || n === "dist" || n.startsWith(".")) continue;
    const p = join(dir, n);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|md|html|yml|yaml|json|txt)$/.test(n)) out.push(p);
  }
  return out;
}
describe("retired sentence", () => {
  const hits = ["src", "docs", "content", "public", "netlify", "README.md"]
    .flatMap((d) => (statSync(d).isDirectory() ? walk(d) : [d]))
    .filter((f) => !f.endsWith("account-wording.test.ts"))
    .filter((f) => RE.test(readFileSync(f, "utf8")));
  it("is carried only by the listed UI files", () => {
    expect(hits.filter((h) => !UI_PENDING.includes(h))).toEqual([]);
  });
  it("every listed UI file really still carries it (shrink the list as the UI worker cleans them)", () => {
    expect(UI_PENDING.filter((f) => !hits.includes(f))).toEqual([]);
  });
});
