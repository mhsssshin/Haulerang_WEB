# T07 — Seeded chunk spawner, objects, pickup and haul mass

- **Milestone:** M2
- **Depends on:** T05
- **Status:** done

## Goal
Fill the world: pure chunk spawner keyed to world x, all object kinds with effects, pickup on both legs, haul mass with Counterweight, and the haul stack data.

## Inputs (read first)
- docs/PRD_v2.md §5.6
- docs/BALANCE.md §4.1–§4.2
- docs/DATA_SCHEMAS.md ObjectDef, SpawnTable, HaulItem

## Deliverables
- `src/game/data/objects.ts`, spawn tables in `biomes.ts` (biome 1–2 for now)
- `src/game/sim/ChunkSpawner.ts`: `chunkContent(seed, chunkIndex, ctx)` pure; pooled active set ≤ 120; objects removed once snagged
- `src/game/sim/Pickup.ts`: circle vs object with `pickupRadius(Snag)`, effects (haul, spinAdd, sagMul, vxMul, gust), `effMass = mass × massMul × model.massMul`
- SimEvents `snag`, `hazard`

## Acceptance criteria
- [x] Golden snapshots of `chunkContent` for seeds 1–5, chunks 0–30; two calls are equal (purity); there is no camera parameter (type test) — `tests/fixtures/chunkGolden.ts` (relics 0 and 5), regenerate only on purpose with `node tests/gen_chunk_golden.mjs`
- [x] No hazards before 40 m; misty-zone chunks contain no coin objects (60 seeds × 31 chunks; golden acorn ≤ 1 per chunk pair)
- [x] Objects are picked on the return leg too; a snagged object never appears again in that throw (40 seeded throws)
- [x] Haul of 10 apples at Counterweight 0 vs 8 gives effective mass 0.10 vs 0.045
- [x] Active objects stay ≤ 120 during a max-upgrade 2,500 m throw (assert) (6 throws, best ≥ 2,500 m; pool = live objects in the 3 chunks around the boomerang)

## Tests to add/update
- sim: spawner snapshots/purity/hazard floor, pickup effects table, mass, pool cap

## Definition of Done
Per AGENTS.md §8: every acceptance criterion shown by a test or screenshot, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T07`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
