# T06 — Vertical slice renderer and HUD

- **Milestone:** M1
- **Depends on:** T05
- **Status:** todo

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
- [ ] From a cold load, one press-and-release starts a throw (e2e E01)
- [ ] First 3 throws are caught by assist; the hint shows on the first return and then never again
- [ ] Ghost dot predicts the arrival height within ±10 px of the real arrival in a scripted throw
- [ ] HUD numbers ≥ 24 px on screen at 821×462 (screenshot)
- [ ] Frame ≤ 8 ms avg at 1920×1080 in a 20 s scripted session (Playwright trace)

## Tests to add/update
- e2e: E01, E02 (partial), screenshots `docs/screens/m1_*`

## Definition of Done
Per AGENTS.md §8: every acceptance criterion shown by a test or screenshot, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T06`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
