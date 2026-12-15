# T09 — Render polish: haul stack, biome art, trails, FX and camera

- **Milestone:** M2
- **Depends on:** T08
- **Status:** done

## Goal
Make it look like the cover: the visible haul stack, five biome palettes with parallax, snag/catch/miss FX, trails, relic slow-mo and camera polish.

## Inputs (read first)
- docs/PRD_v2.md §6.3, §14
- docs/STORE_ASSETS_PLAN.md §1
- docs/ARCHITECTURE.md §5, §7

## Deliverables
- Haul stack on the blade: up to 12 items drawn along both arms, "+N" tag beyond; relic drawn larger
- Biome parallax (3–4 layers) per palette; relic posts; misty overlay; PB flag
- `render/Fx.ts`: pooled ≤ 300 particles — snag pop, PERFECT gold ring, coin stream to wallet, dropped-haul scatter (coins fly off and fade), stall sputter
- Trails (none/petals/sparkle/rainbow) and models palettes; offscreen caches rebuilt on context loss/resize/visibility
- Relic slow-mo (render 0.3× for 0.8 s real) and a "RELIC RETRIEVED" banner

## Acceptance criteria
- [x] Items on the stack are recognisable at 821×462 (screenshot review: `docs/screens/biome*_821x462.png`, 14-item stack + "+2")
- [x] Forced canvas context loss → caches rebuilt, pixel samples match the palette (E21; visibility round trip too)
- [x] Particles never exceed 300 (`npm test` fx flood); frame ≤ 8 ms avg at 1920×1080 with a full haul stack (E21b: 1.46 ms)
- [x] Screenshots for each biome at 1920×1080 and 821×462 (E21b → `docs/screens/biome1..6_*`)

## Tests to add/update
- e2e: E21, screenshots `docs/screens/biome*_*`

## Definition of Done
Per AGENTS.md §8: every acceptance criterion shown by a test or screenshot, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T09`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
