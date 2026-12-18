# CrazyGames QA checklist — Haulerang

Status legend: ⬜ not yet checked · ✅ verified automatically · 👁 verified by review · ⏳ only checkable on CrazyGames after upload · ❌ failing.
Fill **Evidence** with a test id (TEST_PLAN.md) and/or a screenshot path. Requirements re-verified against
docs.crazygames.com on 2026-12-12 (ads, video-ads, game, data, quality, gameplay, game-covers, basic-launch-metrics);
re-check before submission.

## A. Platform basics
| # | Item | Source | Status | Evidence |
|---|---|---|---|---|
| 1 | Initial download ≤ 20 MB (mobile homepage), total ≤ 250 MB, ≤ 1,500 files, relative paths only | [technical](https://docs.crazygames.com/requirements/technical/) | ✅ (T18) | `npm run release`: 2 files, 148 KB unpacked, 49 KB zipped, index.html at root, relative paths only; single-file variant (1 file) E26; E19 |
| 2 | Same wind-up/stretch/catch inputs at 30/60/144/165/240 Hz (+ jitter) → identical distance, return arc, catch result and bank | [gameplay: Consistent Physics](https://docs.crazygames.com/requirements/gameplay/) | ✅ sim (T05) | `npm test` determinism matrix: 12 scripted throws × 30/60/144/165/240 Hz + 3 jitter → identical per-tick hashes and ThrowResults; catch cam/slow-mo/hit-stop on/off identical; bank joins with T07 |
| 3 | At 821×462, 907×510, 1920×1080, 800×450, 1080×607, 1366×768, 1280×720, 1216×684: HUD (distance, haul/wallet, spin ring, streak, relic bar), arrival ghost and modals don't overlap or clip; text legible at DPR 1 | gameplay: Readable Content | ✅ (T15) | E14_<w>x<h> (8 sizes, `docs/screens/qa/`) |
| 4 | ≤ 1 click to the first throw; first catch and first coins within 15 s | gameplay: full requirements | ✅ (T18) | E01 (one press-and-release throws from the READY title), E02 (first catch banks 22 coins on throw 1, ≈ 8 s), E25 (first gameplayStart 1.16 s under 4× CPU) |
| 5 | No custom fullscreen button, external links, app-store links, cross-promotion | gameplay: Fullscreen, No Cross-Promotion | ✅ (T14) | E19 |
| 6 | English by default (locale fallback); PEGI 12 cartoon content, nothing living is hit | gameplay: Language, Suited for minors | ✅ locale · 👁 art | E11; 👁 2026-12-15 every docs/screens/ capture: cartoon raccoon, fruit and gems only, no creatures in the flight path |
| 7 | AdBlock and Basic Launch (ads off): no freeze, no dead buttons, coin alternatives work | [ads: Basic Launch, Adblockers](https://docs.crazygames.com/requirements/ads/) | ✅ (T14) | E08, E09, E10 |
| 8 | Rewarded offers (Fetch!, Double Run, Tailwind, Basket 2×): non-ad option same size/font/colour, shown immediately; video icon + "Ad"; never on READY/FLIGHT | ads: Reward UI, Placement | ✅ Fetch, Double Run, Tailwind (T14); Basket 2× (T16, E16) | E04, E05, E06, E16 |
| 9 | Preview/QA tool logs `loadingStart/Stop`, `gameplayStart/Stop`, `requestAd`, `SDK.data` without errors | [sdk/game](https://docs.crazygames.com/sdk/game/), [sdk/data](https://docs.crazygames.com/sdk/data/) | ✅ local · ⏳ portal | E20 real SDK local mode: `loadingStart, init:local, data.getItem, loadingStop, gameplayStart`, demo rewarded `adStarted, adFinished` (T02); portal Preview/QA tool after upload |

## B. Haulerang-specific rules
| # | Item | Source | Status | Evidence |
|---|---|---|---|---|
| 10 | Progress saved with the Data module (read before write); corrupt saves recover; in-flight haul/streak never saved | sdk/data | ✅ (T02, T11–T13) | E02b, E17, `npm test` save |
| 11 | Restricted keys: no Escape / Ctrl+W; layout-independent keys; Space/arrows don't scroll; no context menu | [quality: Restricted Keys](https://docs.crazygames.com/requirements/quality/) | ✅ input layer (T03) | E03 stub + `npm test` key map; "held from OUT does not catch" part with T05 |
| 12 | Daily basket / orders / wind of the day correct across reloads and the UTC day change | — | ✅ (T16) | E16, E23, `npm test` retention (23:59/00:00 UTC, strip gaps, orders purity/reroll/pay once) |
| 13 | 60 FPS at 1920×1080 with a full haul stack; Chromebook-class smoothness; no GC spikes | technical | ✅ headless (T18) · ⏳ real Chromebook | E24_biome1…6 2026-12-15: p95 3.3–3.8 ms, max 71 ms (first use of a biome backdrop, only when a flight starts with no READY time; see Soaks), heap +0.43–0.48 MB per 60 s; `npm run bench` step 1.9 µs, Predict 204 µs avg |
| 14 | Midgame only when RUN_SUMMARY opens after a miss; not in the first 3 min / before run 3; never on navigation buttons; **never on a summary offering Fetch** ("midgame or rewarded-to-continue, not both") | ads: Video ads; [midgame pacing](https://docs.crazygames.com/resources/midgame-ads-pacing/) | ✅ (T14) | E06, E07 |
| 15 | Ad lifecycle: spinner blocks input until `adFinished`/`adError`; mute only on `adStarted`; reward only on `adFinished`; `adError` per code (`adsDisabled`, `unfilled`, `adblock`, `adCooldown`, `other`) | [sdk/video-ads](https://docs.crazygames.com/sdk/video-ads/) | ✅ (T14) | E05, E08–E10, E12 |
| 16 | `muteAudio` respected and takes priority over the in-game toggle | sdk/game: Game Settings | ✅ (T10) | E12; `npm test` mute truth table |
| 17 | Mobile layout from `systemInfo.device.type`, not touch detection; `user-select:none`; iOS audio resumes on touch | technical: Device & browser | ✅ emulated · ⏳ real phone (owner) | E13, E12b; real Android Chrome / iOS Safari pass pending (TEST_PLAN §5 manual, section D) |
| 18 | `happytime()` only on first retrieval of relics 1–5 | sdk/game: Happy time ("use sparingly") | ✅ adapter + game (T02, T08) | `npm test` adapter happytime + Progress (first retrieval only); main calls `happytime('relicN')` only from `onProgress` with a relic; E20s/E20 `happytime:refused:pb` |
| 19 | `reportGameCompletedPercentage` 20/40/60/80/100 monotonic, re-reported on load; `setGameContext` on summary/workshop | sdk/game | ✅ completion (T08), context (T14) | Progress 20→100 once each, adapter monotonic, E20s boot `completion:40`; `setGameContext` on RUN_SUMMARY/WORKSHOP, cleared on READY (T11, E22) |
| 20 | Rewarded not required to progress (`noAds` bot reaches 100 % within target) | ads: Rewarded ("poorly designed levels…") | ✅ (T17) | `npm run balance` 50 seeds: noAds reaches 100 % in all seeds, median 122.2 min (ads 107.2 min, 12 % sooner) |
| 21 | Rewarded offers not too frequent: Double Run ≤ 1 per 3 runs; Fetch first per session then 300 s cooldown with visible timer; one rewarded per summary | ads: Placement and frequency; "out of lives" rule | ✅ (T14) | E05, E06, unit AdRules |
| 22 | Name and look not easily confused with another game | [quality: Is your game unique?](https://docs.crazygames.com/requirements/quality/) | ✅ (T19) · 👁 owner | store_assets/listing.md name re-check log 2026-12-15: CrazyGames/Poki slugs 404, iTunes/Steam none, web search none; Koala Bros Bash (Poki, boomerang + fruit) noted for an owner look |
| 23 | Covers: 3 sizes, title only, no borders/icons/"Play"; 2 preview videos 15–20 s, ≤ 50 MB, no sound, first frame = cover | [game covers](https://docs.crazygames.com/requirements/game-covers/) | ✅ (T19) | `npm run store:check`: covers 1920×1080 / 800×1200 / 800×800, title only (illustrated key art, 2026-12-17), thumbs 👁 legible; videos 16.8 / 16.7 s, exact size, no audio, 25.7 / 18.4 MB, first-frame SSIM 0.983 / 0.981 |
| 24 | Catch fairness: judged in ticks to hand; arrival ghost shows the real outcome; catch assist setting available | PRD §6 | ✅ | `npm test` catch judge (ticks to hand), E15 ghost within 0.00 px of the real arrival over 92 samples, catch-assist setting (T13) |

## C. Submission settings (developer portal)
- Upload `release/*.zip` as **HTML5**, `index.html` at the zip root.
- Progress save: **"Yes, using the Data module from the CrazyGames SDK"** (otherwise `dataModuleDisabled`).
- Orientation: landscape (the platform asks players to rotate; no in-game lock).
- Mobile: yes. Languages: English (+ Korean if D3).
- Use the Preview/QA tool before submitting; then Basic Launch (ads disabled, ≥ 7 days and ≥ 500 plays or 21 days; metrics since 2026-11-23: average playtime, D1 retention, conversion, **CTR**) → Full Launch.

## D. Other checks run
Run 2026-12-18 (optional online ranking, ADR 0004), same machine:
- **Full e2e:** 49/49 in 1,031 s (one run), E29 covers the ranking. `npm test` 119/119.
- **Cold load (E25):** first `gameplayStart` 2,826–2,882 ms in four runs (2,837 ms before the change), 488.8 KB transferred.
- **Release:** zip 5 files, 1,941 KB unpacked, 1,376 KB zipped; single `index.html` 1,939 KB (ranking chunk inlined).

Run 2026-12-18 (strong gusts, entry tooltip, 15 boomerangs + shop, relic powers, higher caps), same machine:
- **Full e2e:** all cases passed in 901 s (one run), E28 covers the boomerang shop. `npm test` 111/111, balance 19/19.
- **Release:** zip 4 files, 1,920 KB unpacked, 1,368 KB zipped; single `index.html` 1,918 KB.

Run 2026-12-17 (boot screen, panels, coach, fonts; ADR 0003), same machine:
- **Full e2e:** 47/47 in 873 s (one run, nothing else running). `npm test` 99/99.
- **Release:** zip 4 files, 1,790 KB unpacked, 1,278 KB zipped; single `index.html` 1,788 KB.
- **Cold load (E25):** first `gameplayStart` at 2,737 ms in that run, 2,816–2,888 ms in three runs before it (budget 3 s), 426.3 KB transferred, Korean session.
- **Boot screen (E27):** bar position increased in all 8 samples before the game script arrived, with a hanging SDK request.
- **Soaks (E24):** avg 1.62–1.79 ms, p95 2.20–2.40 ms, heap +0.30–0.39 MB.

Run 2026-12-17 (painted art, ADR 0002), Windows 11, headless Chromium:
- **Release:** zip 3 files, 1,748 KB unpacked, 1,254 KB zipped; single `index.html` 1,747 KB (E26: one request, boots and throws).
- **Cold load (E25, same throttle as below):** first `gameplayStart` at 2,507 ms (budget 3 s), 384.6 KB transferred; the full-size art follows in the background.
- **Soaks (E24, 60 s per biome, 1920×1080):** avg 1.40–1.51 ms, p95 1.80–1.90 ms, max 9.4–93.5 ms (baking a staged scene), heap +0.29–0.38 MB.
- **Bench:** sim step 1.87 µs avg; Predict(120) 203.6 µs avg, p99 347.5 µs.
- **Fixed test:** E03 also failed on the previous commit (`ccab36e`): its synthetic Space had no keyup, so the mouse press was no new edge.

Run 2026-12-15 (T18), Microsoft SQ3 laptop, Windows 11, headless Chromium 1200:
- **Release:** `npm run release` → `haulerang-web-v0.0.1.zip` (2 files, 147.8 KB unpacked, 49.4 KB zipped) and `haulerang-web-v0.0.1-single.zip` (1 file, `index.html` 146.3 KB with the script inlined; E26 boots it alone with a single request).
- **Cold load (E25):** 4× CPU throttle + 1.6 Mbps / 150 ms network, cache off: first `gameplayStart` at **1,182 ms** (budget 3 s), 148.4 KB transferred.
- **Soaks (E24, 60 s per biome at 1920×1080, full haul stack):** p95 3.3–3.8 ms, avg 2.76–3.03 ms, max 9.4–71.2 ms, heap growth +0.43–0.48 MB, ≥ 2,292 frames each. The max is the first use of a baked sky: E24 stages a flight with no READY time. The game bakes reachable biomes on READY; with ≥ 1.5 s there, the slowest in-flight frame measured was 13 ms.
- **Bench:** sim step 1.87 µs avg (budget 300 µs); Predict(120) 205.3 µs avg, p99 336.4 µs (budget 1,500 µs).
- **Balance (T17):** 11/19 BALANCE §7 targets; open items in BALANCE §7a (owner decisions).
- **Full e2e:** 46/46 in 957 s (one background run).
- **Real devices ⏳ (owner / 로롱이):** 15 min on Android Chrome and iOS Safari: catch timing by touch, audio resume after an app switch, rotate prompt, no stuck input after an ad. Not runnable from this environment.

## E2E suite runtime
- 2026-12-17 (boot screen, panels, coach): 47/47 cases green in one background run, 873 s wall.
- 2026-12-17 (painted art): 46/46 cases green in one background run, 797 s wall.
- 2026-12-15 (arcade art pass): 46/46 cases green in one background run, 957 s wall.
- 2026-12-15 (T18): 44/44 cases green in one background run, 1,027 s wall.
- 2026-12-15 (T15): 42/42 cases green in 10 `ONLY=` chunks, total 1,035 s wall (E24 soaks 6 × 63 s, E09 163 s).
