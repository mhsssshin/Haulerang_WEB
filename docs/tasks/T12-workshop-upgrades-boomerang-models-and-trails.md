# T12 — Workshop: upgrades, boomerang models and trails

- **Milestone:** M3
- **Depends on:** T11
- **Status:** todo

## Goal
The Workshop screen: six upgrades with levels and costs, model equip, trails, and Tailwind (coin path; ad path comes in T14).

## Inputs (read first)
- docs/PRD_v2.md §8, §11
- docs/BALANCE.md §3, §6
- docs/DATA_SCHEMAS.md UpgradeDef, ModelDef, TrailDef

## Deliverables
- `ui/Workshop.ts`: 6 upgrade cards (name, level pips, effect preview "Reach 90 → 96 px", cost, BUY), insufficient funds disabled, max level state
- Model selector (locked until its relic), trail selector
- Tailwind purchase with coins (dynamic price), "active: 3 throws left" state
- Keyboard/gamepad-free focus navigation for DOM buttons; equal-size button rows

## Acceptance criteria
- [ ] Costs match BALANCE §6 for every level; buying deducts and persists immediately (E17)
- [ ] Effect previews read from the same stat resolver as the sim (no duplicated numbers)
- [ ] Models unlock exactly on relic 2 and relic 4; equipping changes the Loadout
- [ ] Workshop fits without scroll at 800×450 and 821×462

## Tests to add/update
- sim: cost table, purchase reducer
- e2e: E17, screenshots `docs/screens/workshop_*`

## Definition of Done
Per AGENTS.md §8: every acceptance criterion shown by a test or screenshot, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T12`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
