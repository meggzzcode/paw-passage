# Premium catalogue in the repository (owner decision 2026-11-30)

## Decision and risk

The owner decided, explicitly and twice, with the risk explained, to keep the 100 premium adventures **in this repository** so that every deploy
(preview and production) carries the paid catalogue and no separate token-based import step is needed. This replaces the earlier directive of
2026-11-26 (premium text kept outside git).

The risk, plainly:

- The repository is **public**. Anyone can read the paid adventures on GitHub, and they stay in git history **permanently** (removing the folder later
  does not remove them from past commits or from clones and forks made in the meantime).
- Access control no longer protects the text itself, only this site's delivery of it. A leaked or copied repository is a leaked product.
- **Recommendation: make the repository private before launch** (and before the first public push of this change). That limits future exposure; it
  does not recall anything already pushed.
- This does **not** remove the need for Gumroad license verification. Purchase-code auth (`POST /api/access/activate`, the 24 hour re-check,
  revocation on refund) is unchanged and is still the only way the site serves premium text.

## Where it lives

`private-content/premium/` (outside `public/`, `content/`, `src/` and the build's publish folder):

| Path                               | What                                                                                                                    |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `adventures/<id>.json` (100 files) | One premium adventure each; byte-identical to the protected package's `adventures/` folder                              |
| `index.ts` (generated)             | Static JSON imports of those files, exporting `bundledAdventures`                                                       |
| `previews-index.json` (generated)  | The public preview projection: 50 showcase teasers, the free teasers, structural match fields (allowlist `previews.ts`) |

Not copied: private working registers (reviews, scores, scratch files), `collections.json`, `keepsake-configs.json`, the package manifest. The app
derives collections and keepsake themes from the adventures themselves; those package files are reference copies.

## How loading works

1. `netlify/functions/api.ts` imports `src/server/passport/netlify.ts`, which passes `bundledLibrary()` (`src/server/passport/bundled-library.ts`)
   to `createApi` as `deps.bundled`.
2. The function bundler (esbuild) inlines the static JSON imports, so the catalogue ships **inside the function bundle** (about 0.8 MB). It is not read
   from disk at runtime, so nothing depends on how Netlify mounts `included_files`, and it needs no environment variable.
3. **The Netlify Blobs store `premium-<env>` stays the primary source.** `GET /api/premium/adventures`, `GET /api/premium/summary` and the preview
   endpoints use the bundle only while the store has no library (`index` without ids) or no `previews/index`. A later `premium-import.mjs --write`
   therefore still overrides the bundle. Preview and production both use the repository content.
4. `/api/premium/adventures` is unchanged otherwise: it needs a signed session whose entitlement is `active` (re-verified with Gumroad); everything
   else returns 401/403. `summary` returns counts only; `previews` returns allowlisted teasers only (still 50 premium showcase teasers).
5. Cold start: parsing about 0.8 MB of JSON once per function instance (module level, cached). Measured cost is a few milliseconds locally; not
   measured on Netlify (UNVERIFIED until a deploy).

## How the client bundle stays clean

- `bundled-library.ts` is imported by `netlify.ts` only. `netlify.ts` is imported by `netlify/functions/api.ts` only. No route, component or `src/lib`
  file imports either, so Vite/Nitro (the browser build and the SSR bundle) never see the folder. A vitest test pins the import graph.
- Nothing under `private-content/` is in `public/` or in `netlify.toml` `publish` (`dist`). The content plugin only reads `content/`.
- `node scripts/check-leaks.mjs <dir>` now defaults its real-fragment source to `private-content/premium/adventures` (1 600+ titles, ids, clues,
  reveals, objectives, twists, instructions, safety lines) and scans `.ts/.tsx` as well. It **refuses to scan `private-content` itself** (the one allowed
  place). Run it on `dist`, `.netlify/functions-internal` (the SSR server), `public`, `content`, `src` before a release. The function bundle is the only
  output that may contain the text.
- `scripts/sanitize-check.mjs`, `scripts/launch-gate.mjs` and `validate.sh` need no exception: they do not flag adventure text.
- Tests: `src/test/bundled-library.test.ts` (entitled-only delivery from an empty store, store override, no paid text or forbidden key in public
  responses), `src/test/handover-premium-isolation.test.ts` (import graph, no glob can match the folder, only expected files are tracked, generated
  files in sync), `src/test/premium-owner-checks.test.ts` (scanner defaults and exit codes). The suites that used `PREMIUM_DIR` now default to the
  bundled folder; `PREMIUM_DIR` still overrides it.

## How to update the content

1. Build or edit the adventures in the protected package as before (`docs/PREMIUM-CONTENT-WORKFLOW.md`).
2. From the repository: `node scripts/premium-bundle.mjs --dir <package>/adventures` (validates with the real schema, replaces
   `private-content/premium/adventures`, regenerates `index.ts` and `previews-index.json`).
3. If only free cards changed, run `node scripts/premium-bundle.mjs --regenerate` (the preview index includes the free teasers). `--check` verifies
   everything is in sync and runs in the test suite.
4. Run tsc, eslint, vitest, `npm run build`, `node scripts/check-leaks.mjs dist` and commit.

`premium-import.mjs` still works (dry run by default; `--dir private-content/premium/adventures` is accepted as an in-repo folder). A Blobs import
overrides the bundle until the store is emptied.

## How to move back out

1. Make a private backup of `private-content/premium/adventures` (or keep the protected package).
2. Import to the store: `premium-import.mjs --dir <package>/adventures --env production --write --yes-production` (owner, with the token).
3. Remove `bundled` from `src/server/passport/netlify.ts`, delete `bundled-library.ts` and `private-content/`, restore the `.gitignore` rule and the
   `content/premium` tests/docs from the commit before this decision. History still holds the text (see the risk above): only a private repository or
   a rewritten history, with every clone and fork accounted for, limits that.
