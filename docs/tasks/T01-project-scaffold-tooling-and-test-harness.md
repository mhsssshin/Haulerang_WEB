# T01 — Project scaffold, tooling and test harness

- **Milestone:** M0
- **Depends on:** —
- **Status:** done

## Goal
Create the empty-but-runnable project: build, typecheck, node test runner, e2e runner skeleton, bench and zip/limits script. No gameplay.

## Inputs (read first)
- AGENTS.md §2, §5, §7, §11
- docs/ARCHITECTURE.md §1
- docs/TEST_PLAN.md §1–§2

## Deliverables
- `package.json` (private, type module) with scripts: dev, typecheck, build, test, bench, test:e2e, balance (placeholder that prints "not implemented" and exits 0 until T17), release, covers, preview_video
- `tsconfig.json` (strict, noUncheckedIndexedAccess, ES2019, DOM lib for src) and a node tsconfig for tests if needed
- `vite.config.ts`: `base: './'`, `outDir: 'dist'`, `assetsInlineLimit: 0`, `sourcemap: false`, `target: 'es2019'`
- `index.html`: SDK v3 script as the first element of `<head>`, `<canvas id="stage">`, `<div id="ui">`, base CSS (`user-select:none`, `touch-action:none`, no scroll, black letterbox)
- `src/config.ts`: GAME_ID='haulerang', GAME_TITLE='Haulerang', SAVE_KEY='haulerang_save_v1', FIXED_DT, MAX_FRAME_DT, HOLD_TICKS=9, PX_PER_M=10, features {locales:['en','ko'], banner:false}
- `src/main.ts` that boots and draws a placeholder frame with the title from config
- `tests/run_sim_tests.mjs` + `tests/sim_entry.ts` (esbuild → node) with a trivial test and the **sim-purity grep** (fails on `Math.random|Date\.|performance\.now|window|document|setTimeout|requestAnimationFrame|CrazyGames` under `src/game/sim/`)
- `tests/serve.mjs` static server for dist/, `tests/e2e.mjs` Playwright skeleton with `ONLY=` regex filter and JSON report
- `scripts/zip_release.mjs`: zips dist/ with index.html at root, rejects absolute `src="/…"`/`href="/…"`, counts files/bytes, fails over limits (20 MB initial, 1,500 files), prints a one-line summary
- `tests/bench.mjs` placeholder that times an empty step loop (filled in T05)

## Acceptance criteria
- [x] `npm install && npm run typecheck && npm test && npm run build && npm run release` succeed on a clean clone (fresh clone 2026-12-15: all green)
- [x] dist/ has ≤ 5 files; the release zip has index.html at the root (2 files; zip entries `assets/index-*.js`, `index.html`)
- [x] The purity grep fails when a file under `src/game/sim/` contains `Math.random()` (proved with a planted `src/game/sim/scratch.ts` → `FAIL sim purity … Math.random()`, then removed; kept as a permanent self-check on `tests/fixtures/impure_sim/bad.js` instead of a scratch commit)
- [x] `npm run test:e2e` opens dist/ in headless Chromium and passes E00 (page loads, canvas present, zero console errors) — E00 PASS, `docs/screens/boot_1280x720.png`

## Tests to add/update
- sim: smoke + purity
- e2e: E00 smoke

## Definition of Done
Per AGENTS.md §8: every acceptance criterion shown by a test or screenshot, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T01`, this card's Status set to `done`.

## Notes
No runtime dependency. Dev deps: typescript, vite, esbuild, playwright.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
