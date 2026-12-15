# T06 — Vertical slice renderer and HUD

- **Milestone:** M1
- **Depends on:** T05
- **Status:** done

## Goal
Make M1 playable: Pip, the boomerang, a plain Orchard background, camera out-and-back, arrival ghost, catch cam and a minimal HUD — one click to the first throw.

## Inputs (read first)
- docs/PRD_v2.md §6.1, §11, §14
- docs/ARCHITECTURE.md §1 (render), §5, §7
- AGENTS.md §5

## Deliverables
- `render/WorldRenderer.ts` (sky gradient, ground, 2 parallax layers), `ThrowerRenderer.ts` (idle, wind-up, throw, catch, whiff, miss poses), `BoomerangRenderer.ts` (spin blur by s, wobble by sag), `Camera.ts` (follow, zoom by distance, hand on screen when ticksToHand ≤ 90), `Hud.ts` (distance, haul grey/locked vs wallet gold, spin ring, streak badge)
- Arrival ghost + reach band at the hand during RETURN (Predict every 6 ticks)
- Catch cam (render 0.6× when ticksToHand ≤ 24), hit-stop 4 ticks on catch
- `src/game/Game.ts` minimal state machine READY → WINDUP → FLIGHT → CAUGHT/MISSED → READY (no summary yet)
- "HOLD TO THROW" / "TAP TO CATCH!" hints (locales)

## Acceptance criteria
- [x] From a cold load, one press-and-release starts a throw (e2e E01; `docs/screens/m1_ready|windup|out_1280x720.png`)
- [x] First 3 throws are caught by assist; the hint shows on the first return and then never again (e2e E02 + `npm test` game; `hintsSeen` saved)
- [x] Ghost dot predicts the arrival height within ±10 px of the real arrival in a scripted throw (e2e E15: 99 samples, max error 0.00 px; hidden in OUT; `m1_return_ghost_1280x720.png`)
- [x] HUD numbers ≥ 24 px on screen at 821×462 (screenshot) (e2e E14m1: numbers 29.5 px, body 19.2 px; `m1_ready_821x462.png`, `m1_flight_821x462.png`)
- [x] Frame ≤ 8 ms avg at 1920×1080 in a 20 s scripted session (Playwright trace) (e2e E24m1: real rAF, render timed in-page via the test hook instead of a trace file — avg ≈ 1 ms, max ≈ 11 ms)

## Tests to add/update
- e2e: E01, E02 (partial), screenshots `docs/screens/m1_*`

## Definition of Done
Per AGENTS.md §8: every acceptance criterion shown by a test or screenshot, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T06`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
