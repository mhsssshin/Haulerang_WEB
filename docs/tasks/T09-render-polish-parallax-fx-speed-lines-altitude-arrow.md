# T09 — Render polish: parallax, FX, speed lines, altitude arrow

- **Milestone:** M2
- **Depends on:** T08
- **Status:** todo

## Goal
Make it look like a finished game: per-biome parallax layers, particles, speed lines, shockwave, debris, PB flag, orbit earth curve, altitude arrow.

## Inputs (read first)
- docs/PRD_v1.1.md §4
- docs/ARCHITECTURE.md §5
- docs/STORE_ASSETS_PLAN.md §1 (art direction)

## Deliverables
- `render/Fx.ts` (pooled ≤ 300), parallax caches per biome rebuilt on context loss/resize
- Squash & stretch values from PRD, camera zoom 1.0→0.55, shake (render-only)
- Barrier art per biome (Test Barrier), Bolt Capsule art, skins palettes

## Acceptance criteria
- [ ] No frame > 16 ms in a 60-s soak at 1920×1080 headless (report p95)
- [ ] Visual review screenshots for each biome at 821×462 and 1920×1080 committed to docs/screens/
- [ ] Clearing the canvas every frame; cache rebuild after a forced context loss shows no corruption

## Tests to add/update
- e2e: E21 context-loss rebuild pixel sample, perf soak (60 s)

## Definition of Done
Per AGENTS.md §8: acceptance criteria shown by tests/screenshots, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T09`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
