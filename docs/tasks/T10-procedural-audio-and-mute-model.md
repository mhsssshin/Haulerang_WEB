# T10 — Procedural audio and mute model

- **Milestone:** M2
- **Depends on:** T06
- **Status:** done

## Goal
Web Audio synth for every event and a mute model where the SDK setting always wins.

## Inputs (read first)
- docs/PRD_v2.md §14 (audio), §13 (muteAudio)
- docs/ARCHITECTURE.md §1 (AudioManager), §7
- https://docs.crazygames.com/sdk/game/ (Game Settings)

## Deliverables
- `core/AudioManager.ts`: master gain; mute sources {sdk, user, ad}; muted if any source is active; iOS resume on touchend/click
- Synth voices: wind-up hum (pitch by p), whoosh (pitch by spin), thunk/pop for snags, slap + chord on PERFECT, swish on whiff, thud on miss, relic fanfare, soft biome ambience loops
- Settings toggle (persisted), `KeyM`

## Acceptance criteria
- [x] `?muteAudio=true` keeps audio muted even when the in-game toggle is switched on (E12: KeyM and the button, gain 0)
- [x] The `ad` source mutes only between `adStarted` and done (unit test with the stub adapter; adError never mutes; E12 ad log)
- [x] AudioContext resumes after a touchend on iOS-like user agents (e2e with a suspended context: E12b)

## Tests to add/update
- sim/unit: mute truth table
- e2e: E12

## Definition of Done
Per AGENTS.md §8: every acceptance criterion shown by a test or screenshot, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T10`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
