# Test plan

Three automated layers plus manual review. All commands are created in T01; reports are JSON so agents
can diff them. Lessons carried over from the owner's previous CrazyGames builds (Echo Heist, Chroma
Frontier): headless e2e against the **built** `dist/`, a real-SDK local-mode run to capture the SDK call
log, URL-flag–driven ad paths, equal-size button assertions by bounding box, screenshots at the QA
iframe sizes, deterministic frame-rate tests, and chunked runs for 2-minute sandboxes.

## 1. Layers
| Layer | Command | Runtime | Runs where | Gate |
|---|---|---|---|---|
| Node sim/unit | `npm test` | < 60 s | Node 20 (esbuild bundle of `src/game/sim`, `src/game/meta`, `src/core/rng`, save schema) | every task |
| Balance bots | `npm run balance` | < 90 s | Node | M5+ and any change to `data/`, `sim/`, `meta/Economy` |
| E2E | `npm run test:e2e` (after `npm run build`) | ~4–6 min (chunk with `ONLY=`) | Playwright Chromium headless vs `tests/serve.mjs` | M4+ and any UI/SDK change |
| Bench/soak | `npm run bench`, e2e `E24` | 60 s each | Node / Chromium | T09, T18 |
| Manual | QA_CHECKLIST "👁" rows | — | human or agent reviewing screenshots | M4, M6 |

## 2. Node suite (`tests/run_sim_tests.mjs`)
1. **Sim purity** — grep `src/game/sim/**` for `Math.random`, `Date`, `performance.now`, `window`, `document`, `setTimeout`, `requestAnimationFrame`, `CrazyGames`. Any hit fails.
2. **Determinism matrix (QA #2)** — for ≥ 10 scripted flights (seeds fixed; scripts mix taps, holds, rockets, PERFECT and off-centre launches): feed the same *real-time* input timeline through a fake RAF at 30, 60, 144, 165, 240 Hz and three jitter profiles (50–200 Hz random from a fixed seed). Assert identical per-tick state hash sequences and identical `FlightResult`. Also: slow-mo on vs off → identical hashes.
3. **Replay** — `TickInput[]` recorded from one run replays to the same hash.
4. **Physics units** — gauge (phase → power, PERFECT window edges), launch vector, gravity/drag integration over N ticks vs closed form (tolerance 1e-6), bounce energy (restitution, groundKeep), slam restitution cap 0.98, caps maxVx/maxVy, stop rule, 7,200-tick cap, barrier just-below/just-above table, biome-5 gravity, skins modifiers.
5. **Spawner** — `chunkContent(seed, i, levels)` golden snapshots (seeds 1–5, chunks 0–40), purity (two calls equal), camera-independence (no camera input exists — type test), no hazards before 300 m, Sky Boosters scaling, active cap 160 during a max-upgrade flight.
6. **Interactions** — each object effect, balloon requires slam, magnet radius, combo window and multiplier cap.
7. **Economy** — payout reference table (BALANCE §5), first-flight minimum, PB bonus only beyond best, magnet multiplier, cost table totals (BALANCE §6), dynamic prices.
8. **Save** — sanitize/migrate table (≥ 12 cases: empty, `'{'`, `'null'`, array, negative bolts, NaN, unknown upgrade, level 99, unknown skin, equipped not owned, missing fields, old version), roundtrip, size ≤ 16 KB.
9. **Data validation** — DATA_SCHEMAS.md "Validation rules".
10. **Missions/Daily** — progress reducers, UTC day key with injected dates (23:59/00:00 boundaries, timezone-independent).
11. **Ad gating rules (pure functions)** — midgame allowed? (session seconds, flight count, secondWindOffered), 2× offer frequency, SECOND WIND eligibility (15 % rule, cooldown), all as pure functions in `meta/AdRules.ts` so they are unit-testable.

Output: `tests/sim-report.json` (`{name, pass, ms, details}` per test).

## 3. E2E suite (`tests/e2e.mjs`, Playwright, against `dist/`)
Default URL: `/?nosdk=1&test=1&manual=1&adfast=1` (manual = test hooks advance frames deterministically). Each test starts with a cleared storage unless stated.

| ID | Checks | QA row |
|---|---|---|
| E00 | Smoke: loads, canvas present, zero console errors/warnings from our code | 1 |
| E01 | Title is the live launcher; one click/Space starts flight; `gameplayStart` logged when launcher shows | 4 |
| E02 | `TAP TO SLAM!` on first descent for 2 s, then gone; first flight pays ≥ 40; first upgrade affordable | 4 |
| E02b | Save roundtrip: play, buy, reload → state restored | 10 |
| E03 | Space/arrows don't scroll; right-click no context menu; Escape does nothing; `KeyW` rocket works with AZERTY simulated `code` | 11 |
| E04 | During a whole flight, query the DOM every 10 ticks: no ad/rewarded button visible or focusable | 8 |
| E05 | 2× BOLTS offer: ad button and CLAIM 1× identical bbox (±1 px), same font/colour, both visible immediately; video icon + "Ad"; reward only after adFinished (+toast) | 8 |
| E06 | SECOND WIND: shown only when within 15 %; LAND button equal size; after use → cooldown timer visible; no midgame on that transition | 8 |
| E07 | Midgame: not in first 180 s / before flight 3; requested on settlement enter afterwards; never on GARAGE, upgrade BUY, settings, pause, LAUNCH | 7 |
| E08 | `?adfail=1`: rewarded → "Ad unavailable — try again later", spinner hides, no reward, game continues | 7 |
| E09 | `?adblock=1` and `?adsdisabled=1`: after first signal all rewarded buttons disabled with note, non-ad options work, no popups, full loop playable 5 flights | 7 |
| E10 | Midgame `adError`/`adCooldown` → continues to settlement without delay | 7 |
| E11 | Locale: `en`, `fr-FR` → EN; `ko-KR` → KO (if enabled); missing keys none | 6 |
| E12 | Mute: toggle persists; `?muteAudio=true` locks muted; ad mute only between adStarted and done (gain via hook) | 9 |
| E13 | Mobile (device type mobile via stub flag): ROCKET/pause/mute inside 800×450, targets ≥ 48 px; desktop-with-touch shows no mobile controls | 3 |
| E14 | Layout at 821×462, 907×510, 1920×1080, 800×450, 1216×684, 1080×607: HUD elements inside viewport, no overlap (bbox pairwise), numbers ≥ 24 px and body ≥ 18 px on screen, modals fit without scroll | 3 |
| E16 | Daily crate claim once per UTC day (date injected), 2× path, CLAIM 1× equal size | 12 |
| E17 | Upgrade purchase persists; insufficient funds disabled; skin unlock at 2,500 m via hook | 10 |
| E18 | Tab blur/visibility hidden → paused, resume clean; `gameplayStop` not sent for blur by us | 9 |
| E19 | No `<a>` elements, no fullscreen API calls, no external URLs in HTML/CSS/JS except the SDK script | 5 |
| E20 | **Real SDK local mode** (no `nosdk`): call log order `loadingStart, init:local, data.getItem, loadingStop, gameplayStart …`, rewarded demo ad flow `requestAd:rewarded, adStarted, adFinished`, `happytime` only with whitelisted reasons; zero page errors | 9 |
| E21 | Forced 2D canvas context loss (`contextlost` event) / resize / visibility: caches rebuilt, pixel samples match expected palette | 3 |
| E22 | Settlement layout at 4 sizes; barrier-fail line shows need/had km/h | 3 |
| E23 | Mission completes mid-flight → toast + saved | 12 |
| E24 | 60 s soak at 1920×1080 per biome (hook teleports): p95 frame ≤ 16 ms, heap growth < 10 MB | 13 |

Screenshots: `docs/screens/<state>_<w>x<h>.png` for launcher, flight (biome 1–5), barrier break, settlement (win/fail), garage, pause, each ad offer, ads-unavailable state.
Report: `tests/e2e-report.json`. Chunking: `ONLY='^E0[0-9]' npm run test:e2e`, then `ONLY='^E1'`, `ONLY='^E2'`.

## 4. Balance (`npm run balance`)
See BALANCE.md §7–§8. Profiles `casual`, `reasonable`, `skilled`, `noAds`, `ads`; seeds 1..50; assert every target; rerun-hash equality (determinism of the whole economy loop).

## 5. Release checks (T18)
- `npm run release` limits (≤ 20 MB initial, ≤ 1,500 files, index.html at root, no absolute paths).
- Cold-load timing to first `gameplayStart` ≤ 3 s on `serve.mjs` with 4× CPU throttle in Chromium.
- Manual: play 15 minutes on a real phone (Android Chrome + iOS Safari) — touch, audio resume after app switch, no orientation bugs. Record findings in QA_CHECKLIST "Other checks".

## 6. What can only be verified on CrazyGames (⏳)
- Preview/QA tool shows `loadingStart/Stop`, `gameplayStart/Stop`, `requestAd`, `SDK.data` events and saves (Data module must be enabled in the submission: "Progress Save: Yes, using the Data module").
- Basic Launch behaviour on the real platform (`adsDisabled`).
- CrazyGames app (iOS/Android) safe-area and fullscreen.
