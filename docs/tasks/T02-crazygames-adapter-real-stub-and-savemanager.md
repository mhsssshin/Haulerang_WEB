# T02 — CrazyGames adapter (real + stub) and SaveManager

- **Milestone:** M0
- **Depends on:** T01
- **Status:** todo

## Goal
All platform plumbing behind two modules: the SDK adapter (only module touching window.CrazyGames) and the schema-versioned save layer.

## Inputs (read first)
- docs/ARCHITECTURE.md §4, §6
- AGENTS.md §6
- docs/DATA_SCHEMAS.md (SaveV1 types)
- https://docs.crazygames.com/sdk/data/ and /sdk/video-ads/ (re-check)

## Deliverables
- `src/sdk/CrazyGamesAdapter.ts` implementing the §6 contract: init race (9 s), env detection, idempotent `setPlaying`, `happytime` whitelist (`relic1`…`relic5`, once each), monotonic `reportCompletion`, context, settings listener, locale, device type, `adsUnavailable`, `requestAd` with exactly-one `done()` and a 60 s guard, call log
- Stub implementation selected by `?nosdk=1` or when the SDK is missing, honouring `?adfast`, `?adfail`, `?adblock`, `?adsdisabled`, `?muteAudio`, `?device`
- `src/core/SaveManager.ts` with `StorageBackend` (SDK.data | localStorage | memory), `load/migrate/sanitize/save`, debounce 300 ms + immediate flush API, size guard
- `src/core/rng.ts` (mulberry32, hash32) and `src/core/dayKey.ts` (UTC day key from an injected timestamp; `?day=` override in test builds)

## Acceptance criteria
- [ ] Adapter refuses `happytime` with any other reason and logs it; the same relic reason twice is ignored
- [ ] `done()` fires exactly once for every ad path (finished, each error code, timeout) — unit-tested against a fake SDK
- [ ] Sanitize table passes (≥ 12 cases: empty, `'{'`, `'null'`, array, negative coins, NaN, unknown upgrade, level 99, unknown relic, equipped model not owned, missing fields, old version)
- [ ] Default save ≤ 16 KB; roundtrip equal
- [ ] Backend picks SDK.data for env `crazygames`/`local`, localStorage for stub, memory when both throw

## Tests to add/update
- sim: save sanitize/migrate/roundtrip/size, adapter fake-SDK tests, dayKey boundaries (23:59/00:00 UTC, any local TZ)

## Definition of Done
Per AGENTS.md §8: every acceptance criterion shown by a test or screenshot, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T02`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
