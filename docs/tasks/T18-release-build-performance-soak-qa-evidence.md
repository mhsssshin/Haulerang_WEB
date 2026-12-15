# T18 — Release build, performance soak, QA evidence

- **Milestone:** M6
- **Depends on:** T15, T17
- **Status:** done (real-phone pass ⏳ owner)

## Goal
Upload-ready zip, performance numbers and a fully evidenced QA checklist.

## Inputs (read first)
- docs/QA_CHECKLIST.md
- docs/TEST_PLAN.md §5
- AGENTS.md §5

## Deliverables
- `npm run release` final; cold-load timing with 4× CPU throttle
- E24 soak per biome (60 s each, teleport hook); bench numbers
- QA_CHECKLIST every row ✅/👁/⏳ with evidence; section D filled
- Manual phone notes (Android Chrome, iOS Safari: touch, audio resume, rotate prompt)

## Acceptance criteria
- [x] Zip ≤ 2 MB target (hard 20 MB), ≤ 30 files, index.html at root, no absolute paths
- [x] First gameplayStart ≤ 3 s cold (throttled run recorded)
- [x] p95 frame ≤ 16 ms and heap growth < 10 MB in every soak

## Tests to add/update
- e2e: E24
- release checks

## Definition of Done
Per AGENTS.md §8: every acceptance criterion shown by a test or screenshot, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T18`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
