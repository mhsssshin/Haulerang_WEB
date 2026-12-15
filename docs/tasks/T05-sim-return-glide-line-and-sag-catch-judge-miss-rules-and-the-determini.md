# T05 — Sim: return, glide line and sag, catch judge, miss rules — and the determinism suite

- **Milestone:** M1
- **Depends on:** T04
- **Status:** done

## Goal
The second half of the throw: vertical glide-line model with sag, the ticks-to-hand catch judge with assist, all miss reasons, Predict on a clone, and the full determinism matrix.

## Inputs (read first)
- docs/PRD_v2.md §5.5, §5.7, §5.8, §6
- docs/BALANCE.md §4
- docs/TEST_PLAN.md §2 (items 2–4)

## Deliverables
- `src/game/sim/GlideLine.ts` (arc, sag, yTarget, tracking, clamp), `Catch.ts` (ticksToHand, judge, whiff lock, assist rules), `Predict.ts` (clone + run ≤ N ticks → arrival y, ticks, will-reach?)
- Miss reasons `ground`, `passed`, `stall`, `cap`; `ThrowResult` with `missDetail` (sag vs reach, ticks)
- Fill `tests/bench.mjs`: sim step and Predict timings

## Acceptance criteria
- [x] Unloaded, unstretched p = 1 throws are caught (GOOD timing) at Arm 0, 4, 8, 12 with matching Twist (the BALANCE §7 "safe throw" sweep, as a unit test) — every Arm 0–12; worst arrival −40 px vs reach 90
- [x] Adding haul mass raises sag per `sagK × max(0, m/(H·s) − 1)`; a table of (mass, H, s) → sag passes (9 rows + biome/updraft multipliers; arrival falls monotonically with m)
- [x] Catch judge: press at ticksToHand = goodTicks → GOOD; = perfectTicks → PERFECT; goodTicks+1 → whiff + 15-tick lock; out of reach → whiff; a held button from OUT never catches (table ticksToHand −5..15 × Grip 0/3/6/8 × 4 heights)
- [x] Assist: throws 0–2 auto-catch at ticksToHand ≤ 2; throws 3–9 have doubled goodTicks; assist setting ×1.5 and no PERFECT
- [x] Predict on a clone never mutates the original state (deep-equal before/after) and agrees with the real outcome for 50 seeded throws
- [x] Determinism matrix: ≥ 10 scripted throws (mix of stretch, haul, PERFECT, whiff, catch) at 30/60/144/165/240 Hz + 3 jitter profiles → identical per-tick hashes and ThrowResult; catch-cam scale on/off → identical (12 throws; haul arrives with T07 — the matrix gains haul then; catch cam 0.6 + slow-mo 0.3 + hit-stop 0 at 60/144 Hz)
- [x] Bench: step ≤ 0.3 ms avg, Predict(120) ≤ 1.5 ms (`npm run bench`: ~0.4 µs / ~23 µs avg, max-upgrade loadout; exits 1 over budget)

## Tests to add/update
- sim: glide line, sag table, catch judge table, assist, predict purity/agreement, determinism matrix, replay
- bench

## Definition of Done
Per AGENTS.md §8: every acceptance criterion shown by a test or screenshot, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T05`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
