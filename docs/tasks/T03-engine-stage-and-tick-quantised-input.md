# T03 — Engine, stage and tick-quantised input

- **Milestone:** M1
- **Depends on:** T01
- **Status:** todo

## Goal
Fixed-step loop with interpolation, responsive 16:9 stage, and an input manager that turns pointer/keyboard/touch into per-tick `TickInput`.

## Inputs (read first)
- docs/ARCHITECTURE.md §2, §5
- docs/PRD_v1.1.md §2.3
- AGENTS.md §3

## Deliverables
- `core/Engine.ts` (accumulator, MAX_FRAME_DT clamp, tickRateScale for slow-mo/pause, alpha)
- `core/Stage.ts` (letterbox 1280×720, ResizeObserver + visualViewport + DPR change + per-frame size check, backing-store cap 2560×1440, context-loss hook)
- `core/InputManager.ts`: pointer (left = main, right = rocket), keyboard via `event.code` (Space, KeyW, ArrowUp, KeyP, KeyM), touch; queue drained per tick; tap/hold by `HOLD_TICKS`; `preventDefault` on Space/arrows; `contextmenu` blocked; no Escape binding; blur/visibility → pause request

## Acceptance criteria
- [ ] At simulated 30/60/144/240 Hz, the same scripted real-time press pattern produces the same tick-level tap/hold classification when presses are ≥ 2 ticks apart
- [ ] Window resize at the 4 QA sizes keeps a 16:9 stage, no scrollbars, crisp canvas at DPR 1 and 2
- [ ] Space does not scroll the page; right-click opens no context menu

## Tests to add/update
- sim/unit: InputManager tick classification with synthetic timestamps at several frame rates
- e2e: E03 keys don't scroll, E14 stage letterbox at QA sizes (stage-only)

## Definition of Done
Per AGENTS.md §8: acceptance criteria shown by tests/screenshots, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T03`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
