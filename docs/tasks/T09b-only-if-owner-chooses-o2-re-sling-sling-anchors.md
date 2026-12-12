# T09b — (Only if owner chooses O2 = Re-Sling) Sling anchors

- **Milestone:** M2
- **Depends on:** T08
- **Status:** todo

## Goal
Implement PRD v1.1 Appendix B: anchor object, latch on hold within range, pendulum constraint, release boost, PERFECT RE-SLING.

## Inputs (read first)
- docs/PRD_v1.1.md Appendix B
- docs/DATA_SCHEMAS.md (anchor effect)

## Deliverables
- `sim/ReSling.ts`, anchor ObjectDef + spawn table entries from biome 2, renderer for rubber band + anchor drone, hint 'HOLD NEAR HOOK'
- Feature flag `config.features.reSling` (default false until the owner decides)

## Acceptance criteria
- [ ] Determinism suite passes with anchors
- [ ] Release at the pendulum bottom ±10° gives the PERFECT multiplier
- [ ] Latch auto-releases at 150 ticks

## Tests to add/update
- sim: pendulum energy, release vectors, flag off = no anchors spawned

## Definition of Done
Per AGENTS.md §8: acceptance criteria shown by tests/screenshots, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T09b`, this card's Status set to `done`.

## Notes
Skip this card entirely if O2 is decided otherwise; mark it `wontdo`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
