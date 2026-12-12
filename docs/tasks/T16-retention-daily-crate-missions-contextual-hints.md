# T16 — Retention: daily crate, missions, contextual hints

- **Milestone:** M5
- **Depends on:** T14
- **Status:** todo

## Goal
D1/D7 hooks: Daily Test Crate (UTC day), 3 active missions from a 20-mission pool, contextual one-time hints.

## Inputs (read first)
- docs/PRD_v1.1.md §2.2, §9
- docs/DATA_SCHEMAS.md (MissionDef)
- docs/BALANCE.md §6 (dynamic prices)

## Deliverables
- `meta/Daily.ts`, `meta/Missions.ts`, `data/missions.ts` (20), UI panels, toasts, settlement mission progress
- Hints: HOLD TO GLIDE near first thermal, barrier-need emphasis, rocket, (reSling)

## Acceptance criteria
- [ ] Daily crate claimable once per UTC day; clock tests with injected date
- [ ] Mission progress updates mid-flight and saves on completion
- [ ] Hints show once each and never block input

## Tests to add/update
- sim: missions progress reducer, daily day-key logic
- e2e: E16 daily crate once + 2× path, E23 mission complete toast

## Definition of Done
Per AGENTS.md §8: acceptance criteria shown by tests/screenshots, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T16`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
