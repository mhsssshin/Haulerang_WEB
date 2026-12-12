# T02 — CrazyGames adapter (real + stub) and SaveManager

- **Milestone:** M0
- **Depends on:** T01
- **Status:** todo

## Goal
Implement the SDK contract and the persistence layer so every later task can call them.

## Inputs (read first)
- docs/ARCHITECTURE.md §4, §6
- AGENTS.md §6
- https://docs.crazygames.com/sdk/intro/ (re-check)

## Deliverables
- `src/sdk/CrazyGamesAdapter.ts` exactly per ARCHITECTURE §6: init race 9 s, env selection, idempotent setPlaying, happytime whitelist, monotonic reportCompletion, setContext, muteAudio + listener, locale, deviceType, adsUnavailable, requestAd with done-once + 60 s guard, call log
- Stub with URL flags `?nosdk ?adfast ?adfail ?adblock ?adsdisabled ?muteAudio=true`
- `src/core/SaveManager.ts`: StorageBackend selection (SDK.data on crazygames/local, localStorage otherwise, memory fallback), load→migrate→sanitize→defaults, debounced save + flush, 16 KB guard
- `src/game/meta/saveSchema.ts` with `SaveV1`, `defaultSave()`, `sanitize()`, `migrate()`
- `src/testing/hooks.ts` exposing `window.__sb.sdk.calls` and save access only with `?test=1`

## Acceptance criteria
- [ ] Real SDK on localhost reaches env `local` and logs `init:local`
- [ ] Stub flags produce the documented error codes; `done()` is called exactly once in every path including timeout
- [ ] `happytime('pb')` (or any non-whitelisted reason) is a compile error or a no-op that logs
- [ ] Corrupt save strings (`'{'`, `'null'`, wrong types, negative bolts, unknown upgrade ids, level 99) load as sane defaults/clamped values

## Tests to add/update
- sim/unit: save sanitize/migrate table tests (≥ 12 cases), save size ≤ 16 KB
- e2e: E20 real-SDK local call log smoke (init, loadingStart/Stop)

## Definition of Done
Per AGENTS.md §8: acceptance criteria shown by tests/screenshots, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T02`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
