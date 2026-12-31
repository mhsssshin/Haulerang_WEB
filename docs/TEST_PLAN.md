# Test plan — Haulerang

Three automated layers plus manual review. All commands are created in T01; reports are JSON so agents can
diff them. Carried over from the owner's earlier CrazyGames builds: headless e2e against the **built** `dist/`,
a real-SDK local-mode run to capture the SDK call log, URL-flag–driven ad paths, equal-size button assertions
by bounding box, screenshots at the QA iframe sizes, deterministic frame-rate tests, chunked runs for 2-minute
sandboxes. New for v2: catch judging in ticks, Predict-on-clone purity, the "safe throw" sweep, injected UTC days.

## 1. Layers
| Layer | Command | Runtime | Runs where | Gate |
|---|---|---|---|---|
| Node sim/unit | `npm test` | < 60 s | Node 20 (esbuild bundle of `src/game/sim`, `src/game/meta`, `src/core/{rng,dayKey}`, save schema) | every task |
| Bench | `npm run bench` | < 30 s | Node | T05, T18 |
| Balance bots | `npm run balance` | < 90 s | Node | M5+ and any change to `data/`, `sim/`, `meta/` |
| E2E smoke | `npm run test:e2e:smoke` (after `npm run build`) | ~2 min | 12 core cases (`SMOKE` in `tests/e2e.mjs`) | every task, plus `ONLY=<changed feature>` |
| E2E full | `WORKERS=4 npm run test:e2e` (after `npm run release`) | tens of minutes (chunk with `ONLY=`) | Playwright Chromium headless vs `tests/serve.mjs` | right before a release or a store review |
| Soak | e2e `E24` | 60 s per biome | Chromium | T09, T18 |
| Manual | QA_CHECKLIST "👁" rows | — | human or agent reviewing screenshots | M4, M6 |

## 2. Node suite (`tests/run_sim_tests.mjs`)
1. **Sim purity** — grep `src/game/sim/**` for `Math.random`, `Date`, `performance.now`, `window`, `document`, `setTimeout`, `requestAnimationFrame`, `CrazyGames`. Any hit fails.
2. **Determinism matrix (QA #2)** — ≥ 10 scripted throws (seeds fixed; scripts mix PERFECT and weak wind-ups, stretch on/off, heavy and light haul, whiffs, late/early catches, stall, relic): feed the same *real-time* input timeline through a fake RAF at 30, 60, 144, 165, 240 Hz and three jitter profiles (50–200 Hz random from a fixed seed). Assert identical per-tick state hashes and identical `ThrowResult`. Also: catch cam / relic slow-mo / hit-stop on vs off → identical hashes.
3. **Replay** — a recorded `TickInput[]` replays to the same hash; a recorded **run** (several throws + bank + streak) replays to the same wallet.
4. **Physics units** — wind-up triangle and PERFECT edge (0.919 vs 0.92), `v0` table, closed-form turn distance (drag 0, constant spin) within 1 %, stretch pull/burn, stall threshold and fall, glide line arc cap, sag table `(m, H, s) → sag`, vertical clamp, `maxVx`, 5,400-tick cap.
5. **Safe-throw sweep** — for Arm 0..12 with Twist `round(arm × 10/12)`, no haul, p = 1, no stretch: arrival inside reach and a press at ticksToHand = 0 is GOOD (BALANCE §7).
6. **Catch judge** — table over ticksToHand ∈ [−5, 15] × Grip levels × reach in/out → PERFECT/GOOD/whiff; whiff lock 15 ticks; a press held since OUT never catches; assist rules (auto-catch throws 0–2, wide window throws 3–9, setting ×1.5 + no PERFECT).
7. **Predict** — clone purity (deep-equal original before/after), agreement with real outcome on 50 seeded throws, cost ≤ budget (bench).
8. **Spawner** — `chunkContent` golden snapshots (seeds 1–5, chunks 0–30), purity, no camera input (type-level), hazard floor 40 m, misty chunks have no coin objects, goldenAcorn rarity, active cap 120 in a max-upgrade 2,500 m throw.
9. **Pickup & haul** — every object effect; both legs; snagged objects never reappear; effective mass with Counterweight and Featherlight.
10. **Relics & progress** — relic carried + miss = nothing; carried + catch = unlock once; models unlock on relics 2/4; completion 20→100 monotonic; misty multiplier.
11. **Economy** — bank reference table (BALANCE §5) incl. PERFECT, clutch, streak cap, PB only on catch, first-catch minimum; cost table totals (BALANCE §6); dynamic prices.
12. **Save** — sanitize/migrate table (≥ 12 cases), roundtrip, size ≤ 16 KB, haul/streak never present in saved JSON.
13. **Daily/Orders/Wind** — UTC day key with injected timestamps (23:59/00:00 boundaries, any TZ), basket streak strip rules, order selection purity per day, wind-of-day golden table.
14. **Ad gating (pure `meta/AdRules.ts`)** — midgame allowed? (session seconds, runs, fetchOffered), Fetch eligible? (dropped vs threshold, cooldown), Double Run eligible? (run total, last offers), one rewarded per summary.
15. **Data validation** — DATA_SCHEMAS.md "Validation rules".

Output: `tests/sim-report.json` (`{name, pass, ms, details}` per test).

## 3. E2E suite (`tests/e2e.mjs`, Playwright, against `dist/`)
Default URL: `/?nosdk=1&test=1&manual=1&adfast=1&seed=7&day=2026-12-12`. Each test starts with cleared storage unless stated.

| ID | Checks | QA row |
|---|---|---|
| E00 | Smoke: loads, canvas present, zero console errors/warnings from our code | 1 |
| E01 | Title is the live READY screen; one press-and-release throws; `gameplayStart` logged when READY shows | 4 |
| E02 | First 3 throws auto-caught (assist), "TAP TO CATCH!" hint once; first catch banks ≥ 20; first upgrade affordable within 60 s of play | 4 |
| E02b | Save roundtrip: throw, catch, buy, reload → coins/levels/relics/settings restored; mid-throw reload → haul not banked | 10 |
|  | Split in the runner: E02b = mid-throw reload (T11), E02c = catch → buy → equip → settings/language → reload (T13) | |
| E03 | Space/arrows don't scroll; right-click no menu; Escape does nothing; AZERTY `code` mapping works; holding from OUT into RETURN does not catch | 11 |
| E04 | During a whole throw (READY→CAUGHT), query the DOM every 10 ticks: no ad/rewarded button visible or focusable | 8 |
| E05 | Double Run: ad and "Continue" buttons identical bbox (±1 px), same font/colour, both visible immediately; video icon + "Ad"; reward only after adFinished (+toast); not offered again within 2 runs | 8 |
| E06 | Fetch!: shown only when dropped haul ≥ threshold; "Leave it" and coin option equal size; cooldown timer visible after use; **no midgame requested on that summary** | 8, 14 |
| E07 | Midgame: not in first 180 s / before run 3; requested on RUN_SUMMARY enter afterwards; never on Workshop, BUY, settings, pause, orders, basket | 14 |
| E08 | `?adfail=1`: rewarded → "Ad unavailable — try again later", spinner hides, no reward, game continues | 7 |
| E09 | `?adblock=1` and `?adsdisabled=1`: after the first signal all rewarded buttons disabled with a note; coin alternatives work; no popups; 10 runs playable | 7 |
| E10 | Midgame `adError`/`adCooldown` → summary usable without delay | 7 |
| E11 | Locale: `en`, `fr-FR` → EN; `ko-KR` → KO; no missing keys | 6 |
| E12 | Mute: toggle persists; `?muteAudio=true` locks muted; `ad` mute only between adStarted and done (gain via hook) | 16 |
| E12b | (T10) iOS user agent + touch: AudioContext created on the first touch, resumes after a suspend on touchend | 16 |
| E13 | `?device=mobile`: top buttons inside 800×450, targets ≥ 48 px, Workshop button never overlaps hand/HUD; desktop with touch shows no mobile layout | 17 |
| E14 (`E14_<w>x<h>`, one case per size) | Layout at 821×462, 907×510, 1920×1080, 800×450, 1216×684, 1080×607, 1366×768, 1280×720: HUD inside viewport, pairwise no overlap, numbers ≥ 24 px, body ≥ 18 px, modals without scroll; every state (READY, WINDUP, OUT, RETURN+ghost, CAUGHT, MISS, summary none/Double Run/Fetch, Workshop, Pause, Settings, ads-off) to `docs/screens/qa/<state>_<w>x<h>.jpg`; HUD boxes from `__hr.render.hudBoxes` (canvas HUD + round DOM buttons) | 3 |
| E15 | Arrival ghost visible during RETURN and within ±10 px of the actual arrival (scripted seed); hidden in OUT | 3 |
| E16 | Daily basket once per UTC day (`?day=`), 2× path, "Claim 1×" equal size; streak strip after a skipped day (lands with T16: basket UI) | 12 |
| E17 | Upgrade purchase persists; insufficient funds disabled | 10 |
|  | T12: Lv0 costs shown = BALANCE §6, 3 Arm buys deduct 30/93/191 and are in localStorage right after the click, Tailwind persists across reload; no scroll at 800×450 / 821×462 / 1920×1080 | |
| E18 | Visibility hidden → paused; resume clean; we send no gameplayStop for blur ourselves | 9 |
|  | T13: mid-flight with Space held: 0 ticks while hidden, no SDK call, input released, 5 frames after resume = 4 ticks (gap skipped) | |
| E19 | No `<a>` elements, no fullscreen API calls, no external URLs in HTML/CSS/JS except the SDK script and the leaderboard endpoint (ADR 0004) | 5 |
| E20 | **Real SDK local mode** (no `nosdk`): call order `loadingStart, init:local, data.getItem, loadingStop, gameplayStart …`, rewarded demo ad `requestAd:rewarded, adStarted, adFinished`; `happytime` only with relic reasons; zero page errors | 9, 18, 19 |
| E21 | Forced canvas context loss / resize / visibility: caches rebuilt, pixel samples match the biome palette | 3 |
| E21b | (T09) staged throws in each biome with a 14-item stack at 1920×1080 and 821×462 → `docs/screens/biome*_*`; render ≤ 8 ms avg over 180 rAF-paced frames with the full stack | 3 |
| E22 | Run Summary layout at 4 sizes; cause line present for ground/stall/passed/whiff misses | 3 |
|  | T11: passed → "No catch", early tap → "Too early", stall → "Out of spin", ground with sag 140 → "Too heavy" (with `cause.params.sag` = 140); equal buttons, no scroll, text ≥ 12 px at 1280×720 / 821×462 / 1920×1080 / 800×450; READY Workshop button ends the run | |
| E23 | Order completes mid-throw → toast after the catch + saved; order needing a catch does not complete on a miss (lands with T16: orders UI) | 12 |
| E24 (`E24_biome1…6`, 60 s each) | 60 s soak at 1920×1080 per biome (teleport hook), full haul stack: p95 frame ≤ 16 ms, heap growth < 10 MB (CDP heap after forced GC); avg ≤ 8 ms; ≥ 1,000 sampled frames (headless rAF ≈ 22 Hz) | 13 |
| E25 | (T18) cold load with 4× CPU throttle + 1.6 Mbps/150 ms network, cache off: first `gameplayStart` ≤ 3 s (`__hr.sdk.firstStartMs`) | 1, 4 |
| E26 | (T18) the single-file `release/index.html` boots alone (one request), READY → throw | 1 |
| E29 | Ranking (ADR 0004): offline (`?nosdk=1`) sends nothing and shows the local best; `?lb=on` against a mock: Skip sends nothing, the form posts once (slug, mode, wave 0, cleaned name, run coins, headers), typing never reaches the game, the row is marked; HTTP 500 / aborted GET fall back quietly; READY panel is a menu (gameplayStop); fits 800×450, mobile 800×450 and 844×390, 1920×1080 | — |
| E28 | Boomerang shop: own READY button with dot, 15 painted cards with effect text, fits 800×450 / 1920×1080 / mobile, buy = equipped + saved, none left in the Workshop, Froggy hops in flight, reload keeps it; entry tooltip shows until the first throw | — |
| E27 | Boot screen: visible before the game script has arrived and with a hanging SDK request, bar position strictly increasing over 8 samples, removed once the game runs | — |

Screenshots: `docs/screens/<state>_<w>x<h>.png` for READY, WINDUP, OUT per biome, RETURN with ghost, CAUGHT PERFECT, MISS scatter, RUN_SUMMARY (Fetch / Double Run / none), WORKSHOP, PAUSE, SETTINGS, ads-unavailable.
Screenshots are opt-in: `SHOTS_ON=1` (or `SAVE_SHOTS=1`) writes them to `docs/screens/`, `SHOTS=<dir>` to another folder; a normal run captures only failed cases (`tests/e2e-fail/<id>.png`), `NO_SHOTS=1` none. `WORKERS` (default 4, 1 = sequential) cases run at once; `E10, E12, E20, E21b, E24*, E25, E27` read the wall clock and run alone.
Report: `tests/e2e-report.json`, written once at the end of a run. Chunking: `ONLY='^E0' npm run test:e2e`, then `ONLY='^E1'`, `ONLY='^E2'`.

## 4. Balance (`npm run balance`)
BALANCE.md §7–§8. Profiles `casual`, `reasonable`, `skilled`, `noAds`, `ads`; seeds 1..50; assert every target; rerun-hash equality (determinism of the whole economy loop); safe-throw sweep repeated with real data.

## 5. Release checks (T18)
- `npm run release` limits (≤ 20 MB initial, ≤ 1,500 files, index.html at root, no absolute paths); target ≤ 2 MB and ≤ 30 files.
- Cold load to first `gameplayStart` ≤ 3 s on `serve.mjs` with 4× CPU throttle (E25).
- Single-file variant `release/index.html` + `-single.zip` (script inlined, same path checks; unit test `tooling: single-file release`, E26).
- Manual: 15 minutes on a real phone (Android Chrome + iOS Safari) — touch catch timing feel, audio resume after app switch, rotate prompt, no stuck input after an ad. Record in QA_CHECKLIST §D.

## 6. Only verifiable on CrazyGames (⏳)
- Preview/QA tool shows `loadingStart/Stop`, `gameplayStart/Stop`, `requestAd`, `SDK.data` events and saves (submission must say "Progress Save: Yes, using the Data module").
- Basic Launch behaviour (`adsDisabled`) and the four Basic Launch metrics on the developer dashboard.
- CrazyGames app (iOS/Android) safe area and fullscreen.
