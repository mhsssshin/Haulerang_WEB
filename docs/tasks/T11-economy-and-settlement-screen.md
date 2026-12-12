# T11 — Economy and settlement screen

- **Milestone:** M3
- **Depends on:** T08
- **Status:** todo

## Goal
Payout from FlightResult, settlement modal with breakdown, barrier-fail feedback, PB banner, relaunch.

## Inputs (read first)
- docs/BALANCE.md §5
- docs/PRD_v1.1.md §2.1(4), §3.4
- docs/ARCHITECTURE.md §3.1

## Deliverables
- `meta/Economy.ts` payout + first-flight minimum; `ui/Settlement.ts` with rows (distance per biome, altitude, objects/combo, PB bonus, magnet), total, `LAUNCH AGAIN` and `GARAGE` buttons (equal size)
- Barrier fail line: 'Need {need} km/h — you hit {had} km/h' and the next-goal text
- `gameplayStop` on enter, `gameplayStart` on relaunch

## Acceptance criteria
- [ ] Payout unit tests match the BALANCE §5 reference table for distance-only flights
- [ ] First flight pays ≥ 40
- [ ] Settlement fits without scroll at 800×450

## Tests to add/update
- sim: economy table tests
- e2e: E22 settlement layout at 4 sizes, barrier-fail text

## Definition of Done
Per AGENTS.md §8: acceptance criteria shown by tests/screenshots, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T11`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
