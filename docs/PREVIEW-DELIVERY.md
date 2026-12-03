# Preview delivery of the new library (engineering branch, Netlify branch deploys only)

Owner decision: the new library may be put on the engineering branch of the PUBLIC repository so that a Netlify BRANCH DEPLOY can serve it for review. The owner accepted that the library text in the committed file is therefore publicly readable in the repository. This overrides the earlier "never commit the library" rule for this one purpose and this one branch. Nothing here touches production.

## What is committed (exactly)

| File                                                                                           | Purpose                                                                                                                                                                                                                            |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `private-content/library-v2/runtime.json`                                                      | The server-only runtime file (engine facts, public cards, premium projection, reward cores). About 0.98 MB. Generated from `.private/library-v2/generated` by `node scripts/library-v2-runtime.mjs` (writes this path by default). |
| `netlify.toml`                                                                                 | `[context.branch-deploy.environment]` with the two flags; `included_files` now points at the new path.                                                                                                                             |
| `src/server/passport/library-v2.ts`                                                            | `RUNTIME_RELATIVE` is `private-content/library-v2/runtime.json`.                                                                                                                                                                   |
| `scripts/library-v2-runtime.mjs`, `scripts/leak-verify-build.mjs`, `scripts/leak-scan-api.mjs` | Default path updated.                                                                                                                                                                                                              |
| `src/test/preview-delivery.test.ts`, `src/test/integration-library-v2.test.ts`                 | Pin the arrangement below.                                                                                                                                                                                                         |
| `docs/PREVIEW-DELIVERY.md`, `docs/OPERATIONS.md`, `docs/PHASE6-INTEGRATION.md`                 | Documentation.                                                                                                                                                                                                                     |

The artifact is NOT under `public/`, not under `src/`, not imported by any client or route code (only `src/server/passport/library-v2.ts` reads it, at run time, from the function root). `.private/` stays git-ignored (the source library and generated files stay local); only the one runtime file is tracked. The test checks: tracked, not ignored, nothing under `public/`, no `src` file other than the server module references the path, a built `dist/` never contains it, and the toml mentions it only in the api function's `included_files`.

## Flags (branch deploys only)

```
[context.branch-deploy.environment]
  VITE_UI_V2 = "all"
  VITE_LIBRARY_V2 = "on"
```

- Not set: `PP_SAVE_V3_WRITES` (Save v3 writes stay OFF; the tolerant reader is what runs), `PP_RELEASE_CUTOVER_AT`, `AUTH_EMAIL_ENABLED`, `RESEND_API_KEY`, `AUTH_EMAIL_FROM` (email sign-in stays off: the purchase-key path only), Tier B variables.
- The build flag guard (`scripts/check-flags.mjs`, run first by `npm run build`) accepts exactly this pair (verified by a local build and by the test). `VITE_UI_V2` alone, a surface list, or `PP_SAVE_V3_WRITES` without the rest fails the build.
- `[context.production]` is deliberately absent and the default `[build.environment]` carries no flag, so a production-context build (and a deploy-preview build, which is a different context) builds the current experience. The test asserts this.
- The test payment provider is chosen automatically on non-production contexts (existing behaviour); this change does not alter it.

Note on scope: Netlify applies `[context.branch-deploy]` to every branch that has branch deploys enabled, not only the engineering branch. If other branches should stay on the old experience, restrict branch deploys to the engineering branch in the Netlify site settings (an owner action, not done here).

## Revert, and the REQUIRED removal before any merge to main

Revert: the delivery is one local commit titled "Preview delivery of the new library (branch deploys only)"; `git revert <that commit>` removes the toml block, the tracked artifact and the path change in one step. (Reverting leaves the library code working from the local `.private` path only if the path constant is also reverted; the revert does that.)

REQUIRED before any merge to `main`: remove the `[context.branch-deploy.environment]` lines from `netlify.toml` AND `git rm private-content/library-v2/runtime.json` (and revert the runtime path to a private route per docs/PHASE6-INTEGRATION.md section 10.4). The production cutover then uses production flags (section 10.2: set `VITE_UI_V2=all` and `VITE_LIBRARY_V2=on` together on the production site, then rebuild; Save v3 later). `src/test/preview-delivery.test.ts` will fail on purpose once the artifact or block is removed: delete or invert that test in the same commit, so the removal is a conscious step. Because the file stays in git history after removal, the owner accepted this exposure for the preview period; the history cannot be un-published short of a history rewrite, which is out of scope.

## How the preview serves the new endpoints

Locally the Nitro server alone cannot serve `/api`: the API is the Netlify function `netlify/functions/api.ts` (`config.path` list), which exists only on Netlify. A local `npm run build` therefore produces the pages and `.netlify/functions-internal` but not the `api` function; Netlify bundles `netlify/functions/api.ts` at deploy and ships the `included_files` artifact with it, and the handler reads it from `LAMBDA_TASK_ROOT`. Route coverage: `src/test/preview-delivery.test.ts` checks that every `/api/...` path literal known to the handlers (`api.ts`, `auth-routes.ts`) is in the function's `config.path`, including `/api/auth/config`, `/api/auth/signin/request`, `/api/auth/first-access/request`, `/api/auth/redeem`, `/api/auth/email/link`, `/api/discovery/match`, `/api/library/catalogue`, `/api/library/premium` and `/api/library/engine`.

## What was verified locally, and what needs a real Netlify build

Locally (mocks, test provider, no network): full vitest suite, tsc, eslint, `npm run build` with default flags and with `VITE_UI_V2=all VITE_LIBRARY_V2=on CONTEXT=branch-deploy`, `scripts/leak-verify-build.mjs` and `scripts/check-leaks.mjs` on both builds (client and SSR output contain no new-library text; the function bundle does not inline it; the real API handler, run with the test provider, leaks nothing unauthenticated), the content ingest check, the account-data, isolation and shared-device tests.

Needs a real Netlify branch deploy: that `[context.branch-deploy.environment]` is applied by Netlify; that `included_files` places the artifact at the function root and the function size and cold start are acceptable; that the `api` function bundles and answers; that `/api/*` is served by the function; the real Resend, Gumroad and Blobs providers (the preview uses the test provider and the purchase-key path only); real email delivery (off).
