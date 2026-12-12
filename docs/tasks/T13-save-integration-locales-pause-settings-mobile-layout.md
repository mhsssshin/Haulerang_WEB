# T13 — Save integration, locales, pause/settings, mobile layout

- **Milestone:** M3
- **Depends on:** T12
- **Status:** todo

## Goal
Wire SaveManager to all state, EN (+KO default) locales from systemInfo, pause modal, mute button, mobile ROCKET button and HUD placement, safe-area padding.

## Inputs (read first)
- docs/ARCHITECTURE.md §4
- docs/PRD_v1.1.md §2.3, §6
- AGENTS.md §6

## Deliverables
- `data/locales.ts` (en complete; ko complete if O3 = EN+KO); locale resolution `auto` → systemInfo.locale → fallback en
- `ui/Pause.ts` (RESUME, RESTART FLIGHT, MUTE) on P / top button; tab blur auto-pause
- Mobile UI (ROCKET button bottom-right, pause/mute top) shown when `deviceType` is mobile/tablet only

## Acceptance criteria
- [ ] Reload restores bolts, levels, skins, best, barrier flags, hints, missions, settings
- [ ] `en`, `fr-FR` → English; `ko-KR` → Korean (if enabled)
- [ ] Desktop with a touchscreen does NOT show mobile controls

## Tests to add/update
- e2e: E11 locale, E13 mobile controls inside 800×450, E18 blur pause/resume, E02b save roundtrip

## Definition of Done
Per AGENTS.md §8: acceptance criteria shown by tests/screenshots, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T13`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
