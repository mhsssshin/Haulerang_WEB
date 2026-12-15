# T11 — Economy: bank-on-catch, streak, runs and the Run Summary

- **Milestone:** M3
- **Depends on:** T08
- **Status:** done

## Goal
The money loop: bank formula on catch, streak and run lifecycle, dropped-haul accounting, PB bonus, and the Run Summary screen with its cause line.

## Inputs (read first)
- docs/PRD_v2.md §3.2, §7, §11
- docs/BALANCE.md §5
- docs/DATA_SCHEMAS.md EconomyDef, ThrowResult

## Deliverables
- `meta/Economy.ts` (`bank()`, `upgradeCost()`, dynamic prices), `meta/Run.ts` (streak, run totals, run end, PB)
- HUD: grey locked haul value during flight → coins stream into the gold wallet on catch; streak badge (×1.0 … ×3.0)
- `ui/RunSummary.ts`: run total, dropped haul, best streak, distance, one-line cause from `missDetail` (e.g. "Too heavy: sag 140 px > reach 90 px", "Out of spin", "Too early"), next goal (distance to next relic), shortcut to affordable upgrades, buttons Throw again / Workshop
- Game states RUN_SUMMARY and the Workshop button on READY (ends the run)

## Acceptance criteria
- [x] Bank reference table (BALANCE §5) passes, incl. PERFECT, clutch, streak cap, misty ×0.25, first-catch minimum 20, PB bonus only when caught (`npm test` economy)
- [x] A miss banks 0, resets streak and opens RUN_SUMMARY with the dropped haul amount (`npm test` run lifecycle; E22)
- [x] Going to the Workshop from READY ends the run (streak 0) without losing banked coins (`npm test`; E22: gameplayStop + context:set, back → gameplayStart)
- [x] Closing the page mid-throw and reloading: wallet = value before the throw (haul not saved) (E02b)

## Tests to add/update
- sim: economy table, run lifecycle
- e2e: E02 (first catch pays ≥ 20), E22 (summary layout)

## Definition of Done
Per AGENTS.md §8: every acceptance criterion shown by a test or screenshot, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T11`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
