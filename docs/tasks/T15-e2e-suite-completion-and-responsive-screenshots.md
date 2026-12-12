# T15 — E2E suite completion and responsive screenshots

- **Milestone:** M4
- **Depends on:** T14
- **Status:** todo

## Goal
Bring the Playwright suite to the full list in TEST_PLAN §3 and produce screenshots at every QA size.

## Inputs (read first)
- docs/TEST_PLAN.md §3
- docs/QA_CHECKLIST.md

## Deliverables
- All E-tests listed in TEST_PLAN implemented with `ONLY=` filtering and `tests/e2e-report.json`
- `docs/screens/` set: launcher, flight (each biome), settlement, garage, pause, ad offer, adblock state at 821×462, 907×510, 1920×1080, 800×450 (+1216×684, 1080×607)

## Acceptance criteria
- [ ] Suite green twice in a row (flake check)
- [ ] Every QA_CHECKLIST row has a test id or a screenshot path in its Evidence column

## Tests to add/update
- e2e: all

## Definition of Done
Per AGENTS.md §8: acceptance criteria shown by tests/screenshots, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T15`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
