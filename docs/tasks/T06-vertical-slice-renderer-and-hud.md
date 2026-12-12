# T06 — Vertical slice renderer and HUD

- **Milestone:** M1
- **Depends on:** T05
- **Status:** todo

## Goal
Make M1 playable: bot with squash & stretch, ground, sky gradient, camera follow + dynamic zoom, distance/speed/slam HUD, launcher gauge, TAP TO SLAM hint. Title screen = live launcher.

## Inputs (read first)
- docs/PRD_v1.1.md §2.2, §4, §6
- docs/ARCHITECTURE.md §5

## Deliverables
- `render/Camera.ts`, `render/BotRenderer.ts`, `render/SkyRenderer.ts` (single biome palette for now), `render/Hud.ts`, launcher gauge drawing
- `game/Game.ts` with LAUNCHER → FLIGHT → (temporary) instant relaunch
- Adapter `setPlaying(true)` when the launcher is interactive

## Acceptance criteria
- [ ] Load → one click → flight starts (≤ 1 click); first `gameplayStart` fires when the launcher is shown
- [ ] Numbers on HUD ≥ 24 px and body text ≥ 18 px **on screen** at 821×462
- [ ] 60 FPS at 1920×1080 in headless Chromium trace (avg frame ≤ 8 ms)

## Tests to add/update
- e2e: E01 one-click launch, E02 TAP TO SLAM shows on first descent then hides
- screens: docs/screens/m1_*.png at 4 QA sizes

## Definition of Done
Per AGENTS.md §8: acceptance criteria shown by tests/screenshots, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T06`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
