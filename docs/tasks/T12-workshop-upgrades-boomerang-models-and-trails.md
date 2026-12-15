# T12 — Workshop: upgrades, boomerang models and trails

- **Milestone:** M3
- **Depends on:** T11
- **Status:** done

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
- [x] Costs match BALANCE §6 for every level; buying deducts and persists immediately (E17; `npm test` shop walks every level)
- [x] Effect previews read from the same stat resolver as the sim (no duplicated numbers) (`upgradePreview` = `statAt`; test compares with `resolveStats` for every level)
- [x] Models unlock exactly on relic 2 and relic 4; equipping changes the Loadout (`npm test` shop; E17 equip persists)
- [x] Workshop fits without scroll at 800×450 and 821×462 (E17, also 1920×1080; text ≥ 11.5 px; `docs/screens/workshop_*`)

## Tests to add/update
- sim: cost table, purchase reducer
- e2e: E17, screenshots `docs/screens/workshop_*`

## Definition of Done
Per AGENTS.md §8: every acceptance criterion shown by a test or screenshot, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T12`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
