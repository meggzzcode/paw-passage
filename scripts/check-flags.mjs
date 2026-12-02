#!/usr/bin/env node
// Runs before the build (package.json "build"). An inconsistent cutover flag combination FAILS THE BUILD, so a deploy is never
// published half-on; the previous production deploy keeps serving. Nothing set = pass. See docs/PHASE6-INTEGRATION.md section 2.
import { buildFlagProblems } from "../src/passport/flag-guard.ts";

const problems = buildFlagProblems(process.env);
if (problems.length) {
  console.error(
    `Cutover flag check FAILED (${problems.join(", ")}). Set VITE_UI_V2 and VITE_LIBRARY_V2 together (or neither), and PP_SAVE_V3_WRITES only with both, a library runtime file and PP_RELEASE_CUTOVER_AT.`,
  );
  process.exit(1);
}
console.log(
  "Cutover flag check passed" +
    (process.env.VITE_UI_V2 || process.env.VITE_LIBRARY_V2
      ? " (new experience requested)"
      : " (all flags off: current experience)"),
);
