# T17 — Launch-sim balance bots and tuning

- **Milestone:** M5
- **Depends on:** T16
- **Status:** todo

## Goal
Implement `npm run balance` per BALANCE §8 and tune data until §7 targets pass.

## Inputs (read first)
- docs/BALANCE.md §7–§8
- docs/TEST_PLAN.md §4

## Deliverables
- `tests/balance_entry.ts`, `tests/balance.mjs`, `tests/bots/{casual,reasonable,skilled}.ts`, report JSON
- Retuned `data/*.ts` and updated BALANCE.md tables with before/after

## Acceptance criteria
- [ ] All §7 targets pass for seeds 1..50; report hash identical on rerun
- [ ] Runtime < 90 s (split by profile if needed)

## Tests to add/update
- balance: all profiles

## Definition of Done
Per AGENTS.md §8: acceptance criteria shown by tests/screenshots, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T17`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
