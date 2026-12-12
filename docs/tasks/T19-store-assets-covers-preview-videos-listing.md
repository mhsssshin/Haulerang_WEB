# T19 — Store assets: covers, preview videos, listing

- **Milestone:** M6
- **Depends on:** T18
- **Status:** todo

## Goal
Produce the submission package per STORE_ASSETS_PLAN.

## Inputs (read first)
- docs/STORE_ASSETS_PLAN.md
- https://docs.crazygames.com/requirements/game-covers/ (re-check)

## Deliverables
- `store_assets/cover_landscape_1920x1080.png`, `cover_portrait_800x1200.png`, `cover_square_800x800.png`
- `store_assets/preview_landscape_1920x1080.mp4`, `preview_portrait_1080x1620.mp4` (15–20 s, no sound, first frame = cover)
- `store_assets/listing.md` (title, short + long description, controls, tags, category, submission settings)
- `scripts/make_covers.mjs`, `scripts/cover_entry.ts`, `scripts/record_preview.mjs`, `scripts/encode_preview.sh`

## Acceptance criteria
- [ ] Covers: only the title as text, no borders/icons/'Play' words, readable at 200 px wide
- [ ] Videos ≤ 50 MB, 15–20 s, no cursor, no black bars, deterministic recording (re-run → identical frame hashes)

## Tests to add/update
- script self-checks (ffprobe duration/size/resolution)

## Definition of Done
Per AGENTS.md §8: acceptance criteria shown by tests/screenshots, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T19`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
