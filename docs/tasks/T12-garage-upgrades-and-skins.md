# T12 — Garage: upgrades and skins

- **Milestone:** M3
- **Depends on:** T11
- **Status:** todo

## Goal
Six upgrades with costs from BALANCE §6, skin unlocks at 2,500/6,000 m, purchase flow, next-goal hints.

## Inputs (read first)
- docs/BALANCE.md §6
- docs/DATA_SCHEMAS.md (UpgradeDef, SkinDef)
- docs/PRD_v1.1.md §3.3

## Deliverables
- `data/upgrades.ts` costs; `ui/Garage.ts` cards (level pips, effect now→next, cost, BUY), skin row (locked shows unlock distance)
- Keyboard navigation (arrows/Tab + Space/Enter), touch targets ≥ 48 px on screen at 800×450
- Garage never requests a midgame; purchases save immediately

## Acceptance criteria
- [ ] Cost table test equals BALANCE §6 totals (88,411 at geo 1.18)
- [ ] Buying with insufficient Bolts is impossible (button disabled)
- [ ] Skin modifiers apply in sim (gravity 0.93 / ring ×1.25)

## Tests to add/update
- sim: cost table, purchase reducer
- e2e: E17 upgrade persists after reload, skin unlock

## Definition of Done
Per AGENTS.md §8: acceptance criteria shown by tests/screenshots, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T12`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
