# T04 — Sim: launcher gauge and ballistic flight

- **Milestone:** M1
- **Depends on:** T03
- **Status:** todo

## Goal
Pure sim for the gauge, launch velocity, gravity, drag, ground bounce, stop conditions and FlightResult.

## Inputs (read first)
- docs/BALANCE.md §2–§3
- docs/DATA_SCHEMAS.md (Tuning, TickInput, Loadout, FlightResult)
- docs/ARCHITECTURE.md §3.2

## Deliverables
- `sim/types.ts`, `sim/Launcher.ts`, `sim/FlightPhysics.ts`, `sim/Flight.ts` (createFlight/stepFlight/isOver)
- `data/tuning.ts`, `data/upgrades.ts` (stats only; costs can wait)
- Ground contact with restitution + groundKeep, stop rule (|vx| < 15 for 30 ticks), 7,200-tick cap
- SimEvents: launch{perfect}, bounce, over{reason}

## Acceptance criteria
- [ ] PERFECT window = centre ±6 % of the triangle wave; perfect multiplies speed by 1.35
- [ ] With no input after launch at Lv0, a flight ends (stopped) and distance is within the BALANCE flight-1 band ±50 % (first rough check; T17 tunes it)
- [ ] Raising SlingTension strictly increases distance for a fixed seed and gauge phase

## Tests to add/update
- sim: gauge phase table, launch vector, energy loss per bounce, stop rule, cap rule, monotonic upgrade → distance

## Definition of Done
Per AGENTS.md §8: acceptance criteria shown by tests/screenshots, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T04`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
