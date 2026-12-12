# T03 — Engine, stage and tick-quantised input

- **Milestone:** M1
- **Depends on:** T01
- **Status:** todo

## Goal
The real-time shell: fixed-step loop with render tick-rate scaling, 16:9 stage, and an input manager that turns pointer/keyboard/touch into TickInput at tick boundaries.

## Inputs (read first)
- docs/ARCHITECTURE.md §2, §5
- AGENTS.md §3, §6 (keys)
- docs/PRD_v2.md §4

## Deliverables
- `src/core/Engine.ts`: RAF loop, accumulator capped at MAX_FRAME_DT, `renderTickScale` (1, 0.6, 0.3, 0), interpolation alpha, pause/visibility handling
- `src/core/Stage.ts`: 1280×720 logical canvas, letterbox, DPR cap (≤ 2560×1440 backing), resize/visualViewport/DPR listeners, context-loss hook
- `src/core/InputManager.ts`: Space / left mouse / touch anywhere in the play area = the one button; `KeyP` pause, `KeyM` mute via `KeyboardEvent.code`; preventDefault Space/arrows; block contextmenu; produces `{pressed, released, down}` per tick; press and release in the same tick both reported
- A fake RAF driver for tests (feeds timestamps at a given Hz with optional jitter)

## Acceptance criteria
- [ ] The same real-time input timeline at 30/60/144/240 Hz yields identical TickInput sequences (tick-indexed)
- [ ] Escape and Ctrl/Cmd+W are not bound (unit test on the key map); AZERTY: `code`-based mapping works
- [ ] Space does not scroll the page; right-click shows no menu (e2e E03 stub)
- [ ] Render tick scale 0.6 consumes 60 % of the ticks per real second; scale 0 consumes none

## Tests to add/update
- sim/unit: input quantisation across Hz + jitter, key map
- e2e: E03 (keys/scroll/context menu)

## Definition of Done
Per AGENTS.md §8: every acceptance criterion shown by a test or screenshot, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T03`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
