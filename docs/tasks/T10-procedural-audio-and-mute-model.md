# T10 — Procedural audio and mute model

- **Milestone:** M2
- **Depends on:** T06
- **Status:** todo

## Goal
Web Audio SFX for every SimEvent, master gain, three mute sources (sdk setting, user toggle, ad) and iOS resume.

## Inputs (read first)
- docs/PRD_v1.1.md §4(5), §6
- AGENTS.md §6 (muteAudio, iOS)
- docs/ARCHITECTURE.md §7

## Deliverables
- `core/AudioManager.ts`: tension, cannon punch, boing pitch sweep by speed, pop, chime (combo pitch steps), shatter, fanfare; limiter; voices capped
- Mute = sdkMute OR userMute OR adMute; user toggle cannot unmute when sdkMute is true; `addSettingsChangeListener`
- `AudioContext.resume()` on touchend/click when suspended/interrupted

## Acceptance criteria
- [ ] `?muteAudio=true` → no audio nodes produce output and the toggle shows muted-locked state
- [ ] Ad mute only between adStarted and done
- [ ] No audio is created before the first user gesture

## Tests to add/update
- e2e: E12 mute persistence + SDK mute precedence (gain read via test hook)

## Definition of Done
Per AGENTS.md §8: acceptance criteria shown by tests/screenshots, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T10`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
