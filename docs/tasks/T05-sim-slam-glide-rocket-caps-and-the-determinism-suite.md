# T05 — Sim: slam, glide, rocket, caps — and the determinism suite

- **Milestone:** M1
- **Depends on:** T04
- **Status:** todo

## Goal
Add the active controls and lock determinism down with the frame-rate test matrix.

## Inputs (read first)
- docs/BALANCE.md §3
- docs/PRD_v1.1.md §2.1, §7.1
- docs/TEST_PLAN.md §2

## Deliverables
- Slam (dive vy, slam restitution cap 0.98, vx bonus, slots), glide (gravity mul, ends on release/contact), rocket (72 ticks, consumable), speed caps maxVx/maxVy
- `tests/sim/determinism.*`: drive a recorded real-time input script through a fake RAF at 30/60/144/165/240 Hz and with 50–200 Hz jitter; compare per-tick state hashes
- `sim/hash.ts` stable state hash (rounded to 1e-6)

## Acceptance criteria
- [ ] Identical tick hashes across all frame rates and jitter for ≥ 10 scripted flights (mix of taps, holds, rockets)
- [ ] Slam restitution never exceeds 0.98; vx never exceeds 2,600; vy up never exceeds 1,400
- [ ] A 'spam slam' script cannot keep a flight alive past the cap at max upgrades

## Tests to add/update
- sim: determinism matrix (QA #2), caps, slam slot accounting, glide gravity

## Definition of Done
Per AGENTS.md §8: acceptance criteria shown by tests/screenshots, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T05`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
