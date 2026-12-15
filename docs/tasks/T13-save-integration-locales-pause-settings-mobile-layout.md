# T13 — Save integration, locales, pause/settings, mobile layout

- **Milestone:** M3
- **Depends on:** T12
- **Status:** done

## Goal
Everything persists across reloads; EN + KO strings; pause and settings; mobile controls by device type.

## Inputs (read first)
- docs/ARCHITECTURE.md §4
- docs/PRD_v2.md §4, §13, §17 (D3)
- AGENTS.md §6

## Deliverables
- Save wired to every mutation (bank, purchase, claim, settings) with debounce + immediate flush points; `visibilitychange` hidden → flush + pause
- `data/locales.ts` EN complete + KO; locale from adapter (`auto`) with override in settings
- `ui/Pause.ts` (`KeyP` / button / visibility), `ui/Settings.ts` (mute, catch cam, catch assist, language)
- Mobile layout from `deviceType`: larger top buttons (≥ 48 px targets), Workshop button placement that never overlaps the hand or HUD

## Acceptance criteria
- [x] Play → buy → reload restores coins, levels, relics, models, settings (E02c; mid-throw reload E02b)
- [x] `fr-FR` → EN, `ko-KR` → KO, no missing keys (E11; `npm test` key + placeholder parity)
- [x] Desktop with touch support shows no mobile layout; `?device=mobile` shows it (E13: 56 px buttons clear of hand and HUD)
- [x] Tab hidden pauses; resume is clean; we do not send gameplayStop for blur ourselves (E18)

## Tests to add/update
- sim: locale key parity
- e2e: E02b, E11, E13, E18

## Definition of Done
Per AGENTS.md §8: every acceptance criterion shown by a test or screenshot, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T13`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
