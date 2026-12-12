# T01 — Project scaffold, tooling and test harness

- **Milestone:** M0
- **Depends on:** —
- **Status:** todo

## Goal
Create the empty-but-runnable project: build, typecheck, node test runner, e2e runner skeleton, zip/limits script. No gameplay.

## Inputs (read first)
- AGENTS.md §2, §5, §7, §11
- docs/ARCHITECTURE.md §1
- docs/TEST_PLAN.md §1

## Deliverables
- `package.json` (private, type module) with scripts: dev, typecheck, build, test, test:e2e, balance (placeholder that exits 0 with 'not implemented' until T17), bench, release, covers, preview_video
- `tsconfig.json` (strict, noUncheckedIndexedAccess, ES2019, DOM lib for src, separate `tsconfig.node.json` if needed)
- `vite.config.ts` with `base: './'`, `outDir: 'dist'`, `assetsInlineLimit: 0`, `sourcemap: false`, `target: 'es2019'`
- `index.html`: SDK v3 script as the first element of `<head>`, `<canvas id="stage">`, `<div id="ui">`, base CSS (`user-select:none`, `touch-action:none`, no scroll, black letterbox)
- `src/config.ts` (GAME_ID, SAVE_KEY='slingbot_save_v1', FIXED_DT, MAX_FRAME_DT, HOLD_TICKS=9, PX_PER_M=10, features {reSling:false, locales:['en','ko']})
- `src/main.ts` that boots and draws a placeholder frame
- `tests/run_sim_tests.mjs` + `tests/sim_entry.ts` (esbuild bundle → node) with a first trivial test and the **sim-purity grep** (fails on `Math.random|Date\.|performance\.now|window|document|setTimeout` under `src/game/sim/`)
- `tests/serve.mjs` static server for dist/, `tests/e2e.mjs` Playwright skeleton with `ONLY=` regex filter and JSON report
- `scripts/zip_release.mjs`: zips dist/ with index.html at root, rejects absolute `src="/…"`/`href="/…"`, counts files/bytes, fails over limits (20 MB initial, 1,500 files), prints a one-line summary

## Acceptance criteria
- [ ] `npm install && npm run typecheck && npm test && npm run build && npm run release` all succeed on a clean clone
- [ ] dist/ has ≤ 5 files, release zip has index.html at the root
- [ ] Purity grep fails when a test file deliberately adds `Math.random()` under `src/game/sim/` (prove it once, then remove)
- [ ] `npm run test:e2e` opens dist/ in headless Chromium and passes a smoke test (page loads, canvas present, zero console errors)

## Tests to add/update
- sim: smoke + purity
- e2e: E00 smoke

## Definition of Done
Per AGENTS.md §8: acceptance criteria shown by tests/screenshots, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T01`, this card's Status set to `done`.

## Notes
Do not add any runtime dependency. Dev deps: typescript, vite, esbuild, playwright.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
