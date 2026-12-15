# T04 — Sim: wind-up, throw and outbound flight (pull, stretch, spin, stall)

- **Milestone:** M1
- **Depends on:** T03
- **Status:** done

## Goal
The first half of the throw as pure sim: wind-up power from ticks, launch velocity, horizontal pull with stretch, spin decay, stall and the turn point.

## Inputs (read first)
- docs/PRD_v2.md §5.1–§5.4, §5.7
- docs/BALANCE.md §2–§4
- docs/DATA_SCHEMAS.md Tuning, Loadout, TickInput
- docs/ARCHITECTURE.md §3.2

## Deliverables
- `src/game/data/tuning.ts`, `upgrades.ts`, `models.ts` (stat tables from BALANCE §3)
- `src/game/sim/WindUp.ts`, `Horizontal.ts`, `Flight.ts` (`createThrow(seed, loadout)`, `stepThrow(state, input)` → SimEvent[], phases WINDUP/OUT/RETURN/STALL)
- Stat resolver `statAt(upgradeId, stat, level)` handling linear and table stats + model modifiers

## Acceptance criteria
- [x] Wind-up power is a 72-tick triangle; PERFECT exactly when `p ≥ 0.92`; `s0 = 0.90 + 0.10·p` (`npm test` wind-up: table, perfect band = held ticks 34–38)
- [x] `v0` matches the BALANCE §2 formula for a table of loadouts (streak cap, tailwind, wind of the day, model) (8-row table)
- [x] With no stretch and constant spin the turn distance matches `v0²/(2·turnAcc)` within 1 % (closed form test with drag 0) (Arm 0/3/6/9/12)
- [x] Stretch (down in OUT) lowers pull to 35 % and burns spin 3×; ignored in RETURN (ratios to 1e-6; RETURN states identical with/without down)
- [x] Spin ≤ 0.12 in OUT → STALL; stall falls at −300 px/s and ends as `stall` on ground contact
- [x] Turn event fires once, when vx crosses ≤ 0, with `distanceM = maxX/10` (+ `passed` and `cap` = 5400 flight ticks)

## Tests to add/update
- sim: wind-up table, v0 table, closed-form distance, stretch, stall, turn event

## Definition of Done
Per AGENTS.md §8: every acceptance criterion shown by a test or screenshot, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T04`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
