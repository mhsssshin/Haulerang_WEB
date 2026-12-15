# T08 — Biomes, relic gates, misty zones, PB flag and wind of the day

- **Milestone:** M2
- **Depends on:** T07
- **Status:** done

## Goal
All five biomes plus Jet Stream, relic snag and retrieval on catch, misty zones before each relic, best-distance flag, and the seeded daily wind in the Loadout.

## Inputs (read first)
- docs/PRD_v2.md §9, §10 (wind of the day)
- docs/BALANCE.md §4.3
- docs/DATA_SCHEMAS.md Biome, RelicDef, WindOfDayDef

## Deliverables
- `data/biomes.ts` complete (palettes, spawn tables, wind kinds), `data/windOfDay.ts`
- Relic object at `relic.atM`, auto-snagged when the boomerang passes; `ThrowResult.relic`
- `meta/Progress.ts`: retrieval on catch → unlock next biome, models (relic 2 → Tri-Wing, relic 4 → Featherlight), completion %
- Wind effects in sim: gust zones, sea-wind bands (ax), updraft columns, Cloud Isles sagMul 0.7; wind of the day via `Loadout.windOfDay`
- PB flag position from `Loadout.bestM`

## Acceptance criteria
- [x] Carrying a relic and missing does **not** unlock anything; catching does, exactly once (`npm test` relic tests; out-of-order relics ignored)
- [x] Misty zone: before relic b, biome b+1 pays distance × 0.25 and spawns no coin objects; after retrieval it is normal (`meta/Economy.distanceCoins`; spawner over 30 seeds)
- [x] Wind of the day is a pure function of the UTC day key (golden table for 10 dates) and changes the documented values only
- [x] Completion events 20/40/60/80/100 in order, never repeated, re-reported on load (Progress unit test; adapter monotonic test; e2e E20s boot `completion:40` with two relics)

## Tests to add/update
- sim: relic flow, misty zone, wind effects, wind-of-day table, completion monotonic

## Definition of Done
Per AGENTS.md §8: every acceptance criterion shown by a test or screenshot, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T08`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
