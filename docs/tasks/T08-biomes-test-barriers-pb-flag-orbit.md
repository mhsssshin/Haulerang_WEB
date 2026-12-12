# T08 — Biomes, Test Barriers, PB flag, ORBIT

- **Milestone:** M2
- **Depends on:** T07
- **Status:** todo

## Goal
Five biomes with distinct spawn tables/palettes, four barriers with break/fail behaviour and slow-mo, PB flag, ORBIT event.

## Inputs (read first)
- docs/PRD_v1.1.md §2.1(3), §3.1, §4
- docs/BALANCE.md §4
- docs/ARCHITECTURE.md §3.2, §7

## Deliverables
- `data/biomes.ts` (all 5), barrier logic in sim (break if vx ≥ minVx else bounce ×−0.15 and end with barrierFail{need,had})
- Slow-mo via tickRateScale 0.25 for 0.35 s real time (sim dt unchanged)
- Biome 5 gravity ×0.6; ORBIT event at 10,000 m; PB flag event when passing previous best

## Acceptance criteria
- [ ] Determinism suite still passes with barriers and slow-mo active (hash identical with/without slow-mo)
- [ ] A scripted flight with vx just below/above each threshold fails/breaks as expected
- [ ] FlightResult.perBiomeM sums to distanceM

## Tests to add/update
- sim: barrier thresholds table, slow-mo invariance, perBiome accounting, orbit event once

## Definition of Done
Per AGENTS.md §8: acceptance criteria shown by tests/screenshots, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T08`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
