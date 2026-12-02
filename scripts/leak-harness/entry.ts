// Bundled by scripts/leak-scan-api.mjs (rolldown) into a temp file and run against the REAL handler code (createApi) with in-memory
// stores and the deterministic test provider. Never deployed. Not a test file.
import { createApi } from "../../src/server/passport/api";
import { MemoryKV } from "../../src/server/passport/kv";
import { createRateLimiter } from "../../src/server/passport/limits";
import { TestProvider } from "../../src/server/passport/provider";
import { loadLibraryV2 } from "../../src/server/passport/library-v2";

export const ORIGIN = "https://pawsandpassage.test";
export function makeApi() {
  const libraryV2 = loadLibraryV2([process.cwd()]);
  const api = createApi({
    customers: new MemoryKV(),
    premium: new MemoryKV(),
    provider: new TestProvider({ PP_ALLOW_TEST_PROVIDER: "1" }, "dev"),
    secret: "s".repeat(48),
    ip: "9.9.9.9",
    accessLimiter: createRateLimiter({ windowMs: 60_000, max: 100_000 }),
    generalLimiter: createRateLimiter({ windowMs: 60_000, max: 100_000 }),
    libraryV2,
    sleep: async () => {},
  });
  return { api, hasLibrary: libraryV2 !== null, libraryV2 };
}

import { applyQuiz, emptyProfile } from "../../src/passport/v2/index";
/** A valid profile built through the real quiz mapping, so the harness follows the schema instead of copying it. */
export function sampleProfile(over: Record<string, unknown> = {}) {
  const r = applyQuiz(
    emptyProfile(),
    {},
    {
      lifeStage: ["lifeStage.adult"],
      recent: ["recent.not_recent"],
      ability: ["ability.full"],
      concerns: ["concerns.none"],
    },
    Date.UTC(2026, 11, 2),
  );
  return { ...r.profile, ...over };
}
