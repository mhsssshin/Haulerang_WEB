# T19 — Store assets: covers, preview videos, listing

- **Milestone:** M6
- **Depends on:** T18
- **Status:** done

## Goal
Covers and preview videos rendered from the real game, plus the listing text, per CrazyGames cover rules and the CTR-focused plan.

## Inputs (read first)
- docs/STORE_ASSETS_PLAN.md
- https://docs.crazygames.com/requirements/game-covers/ (re-check)
- docs/ORIGINALITY_REPORT.md §4–§6

## Deliverables
- `store_assets/cover_landscape_1920x1080.png`, `cover_portrait_800x1200.png`, `cover_square_800x800.png`
- `store_assets/preview_landscape_1920x1080.mp4`, `preview_portrait_1080x1620.mp4` (15–20 s, no audio)
- `store_assets/listing.md`
- Name re-check log (CrazyGames/Poki/app stores) dated in the listing

## Acceptance criteria
- [x] Covers: title only, no borders/icons/"Play", legible at 120 px thumbnail (downscale check)
- [x] Videos: 15–20 s, exact resolution, no audio stream, ≤ 50 MB, first-frame SSIM vs cover ≥ 0.98
- [x] Listing controls match the build

## Tests to add/update
- store: encoder self-checks

## Definition of Done
Per AGENTS.md §8: every acceptance criterion shown by a test or screenshot, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T19`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
