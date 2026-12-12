# T18 — Release build, performance soak, QA evidence

- **Milestone:** M6
- **Depends on:** T15, T17
- **Status:** todo

## Goal
Ship-ready zip, performance numbers, QA checklist fully evidenced.

## Inputs (read first)
- AGENTS.md §5
- docs/QA_CHECKLIST.md
- docs/TEST_PLAN.md §5

## Deliverables
- `npm run release` → `release/<game-id>-web-v1.0.0.zip` with summary line
- Perf soak report (60 s per biome, p50/p95 frame time, heap growth)
- QA_CHECKLIST status/evidence columns filled

## Acceptance criteria
- [ ] Budgets in AGENTS §5 met
- [ ] All QA rows ✅ except those that can only be checked on CrazyGames (marked ⏳ with steps)

## Tests to add/update
- all suites

## Definition of Done
Per AGENTS.md §8: acceptance criteria shown by tests/screenshots, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T18`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
