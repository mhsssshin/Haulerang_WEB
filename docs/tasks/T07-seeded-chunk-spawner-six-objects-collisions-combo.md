# T07 — Seeded chunk spawner, six objects, collisions, combo

- **Milestone:** M2
- **Depends on:** T05
- **Status:** todo

## Goal
Procedural world: chunks generated as a pure function of (seed, chunkIndex, levels), objects pooled, interactions and combo.

## Inputs (read first)
- docs/DATA_SCHEMAS.md (ObjectDef, SpawnTable)
- docs/BALANCE.md §3, §5
- docs/PRD_v1.1.md §3.2

## Deliverables
- `sim/ChunkSpawner.ts`, `sim/Collisions.ts`, `data/objects.ts`, spawn tables for biome 1 (others stubbed)
- Spring Pad, Balloon (slam-only pop), Speed Ring, Thermal, Bolt Capsule, Mud/Sticky; magnet radius pickup
- Combo window 120 ticks, combo bolt multiplier, active object cap 160, generation 2,000 px ahead of bot X, release 1,000 px behind

## Acceptance criteria
- [ ] `chunkContent(seed, i, levels)` returns identical output across calls and across process runs; independent of camera/zoom
- [ ] No mud/sticky before 300 m; Sky Boosters density scales counts as specified
- [ ] Active objects never exceed 160 in a 120-s max-upgrade flight

## Tests to add/update
- sim: spawner purity/snapshot (seeded golden file), interaction unit tests per object, combo rules, pool cap

## Definition of Done
Per AGENTS.md §8: acceptance criteria shown by tests/screenshots, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T07`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
