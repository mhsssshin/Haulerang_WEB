# T15 — E2E suite completion and responsive screenshots

- **Milestone:** M4
- **Depends on:** T14
- **Status:** todo

## Goal
Close every e2e row in TEST_PLAN and produce the QA screenshot set at all CrazyGames sizes.

## Inputs (read first)
- docs/TEST_PLAN.md §3
- docs/QA_CHECKLIST.md
- https://docs.crazygames.com/requirements/gameplay/ (QA sizes)

## Deliverables
- All E00–E24 implemented with `?test=1&manual=1` determinism; JSON report
- Screenshots `docs/screens/<state>_<w>x<h>.png` for READY, WINDUP, OUT (each biome), RETURN with ghost, CAUGHT PERFECT, MISS, RUN_SUMMARY (Fetch / Double Run / none), WORKSHOP, PAUSE, SETTINGS, ads-unavailable state
- Pairwise HUD bbox overlap checker

## Acceptance criteria
- [ ] E14 passes at 821×462, 907×510, 1920×1080, 800×450, 1216×684, 1080×607, 1366×768, 1280×720
- [ ] Numbers ≥ 24 px, body ≥ 18 px on screen; modals fit without scroll
- [ ] Full suite green in chunks (`ONLY=`) with total runtime recorded in QA_CHECKLIST

## Tests to add/update
- e2e: all rows

## Definition of Done
Per AGENTS.md §8: every acceptance criterion shown by a test or screenshot, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T15`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
