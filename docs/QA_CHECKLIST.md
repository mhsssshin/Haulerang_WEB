# CrazyGames QA checklist — Haulerang

Status legend: ⬜ not yet checked · ✅ verified automatically · 👁 verified by review · ⏳ only checkable on CrazyGames after upload · ❌ failing.
Fill **Evidence** with a test id (TEST_PLAN.md) and/or a screenshot path. Requirements re-verified against
docs.crazygames.com on 2026-12-12 (ads, video-ads, game, data, quality, gameplay, game-covers, basic-launch-metrics);
re-check before submission.

## A. Platform basics
| # | Item | Source | Status | Evidence |
|---|---|---|---|---|
| 1 | Initial download ≤ 20 MB (mobile homepage), total ≤ 250 MB, ≤ 1,500 files, relative paths only | [technical](https://docs.crazygames.com/requirements/technical/) | ⬜ | `npm run release`, E19 |
| 2 | Same wind-up/stretch/catch inputs at 30/60/144/165/240 Hz (+ jitter) → identical distance, return arc, catch result and bank | [gameplay: Consistent Physics](https://docs.crazygames.com/requirements/gameplay/) | ✅ sim (T05) | `npm test` determinism matrix: 12 scripted throws × 30/60/144/165/240 Hz + 3 jitter → identical per-tick hashes and ThrowResults; catch cam/slow-mo/hit-stop on/off identical; bank joins with T07 |
| 3 | At 821×462, 907×510, 1920×1080, 800×450, 1080×607, 1366×768, 1280×720, 1216×684: HUD (distance, haul/wallet, spin ring, streak, relic bar), arrival ghost and modals don't overlap or clip; text legible at DPR 1 | gameplay: Readable Content | ✅ (T15) | E14_<w>x<h> (8 sizes, `docs/screens/qa/`) |
| 4 | ≤ 1 click to the first throw; first catch and first coins within 15 s | gameplay: full requirements | 🟡 throw + catch (T06) | E01 (one press-and-release throws), E02 (3 assisted catches); first coins with T11 |
| 5 | No custom fullscreen button, external links, app-store links, cross-promotion | gameplay: Fullscreen, No Cross-Promotion | ✅ (T14) | E19 |
| 6 | English by default (locale fallback); PEGI 12 cartoon content, nothing living is hit | gameplay: Language, Suited for minors | 🟡 locale fallback ✅ (T13 E11); art review at M6 | E11, 👁 screenshots |
| 7 | AdBlock and Basic Launch (ads off): no freeze, no dead buttons, coin alternatives work | [ads: Basic Launch, Adblockers](https://docs.crazygames.com/requirements/ads/) | ✅ (T14) | E08, E09, E10 |
| 8 | Rewarded offers (Fetch!, Double Run, Tailwind, Basket 2×): non-ad option same size/font/colour, shown immediately; video icon + "Ad"; never on READY/FLIGHT | ads: Reward UI, Placement | ✅ Fetch, Double Run, Tailwind (T14); Basket 2× (T16, E16) | E04, E05, E06, E16 |
| 9 | Preview/QA tool logs `loadingStart/Stop`, `gameplayStart/Stop`, `requestAd`, `SDK.data` without errors | [sdk/game](https://docs.crazygames.com/sdk/game/), [sdk/data](https://docs.crazygames.com/sdk/data/) | ✅ local · ⏳ portal | E20 real SDK local mode: `loadingStart, init:local, data.getItem, loadingStop, gameplayStart`, demo rewarded `adStarted, adFinished` (T02); portal Preview/QA tool after upload |

## B. Haulerang-specific rules
| # | Item | Source | Status | Evidence |
|---|---|---|---|---|
| 10 | Progress saved with the Data module (read before write); corrupt saves recover; in-flight haul/streak never saved | sdk/data | ✅ (T02, T11–T13) | E02b, E17, `npm test` save |
| 11 | Restricted keys: no Escape / Ctrl+W; layout-independent keys; Space/arrows don't scroll; no context menu | [quality: Restricted Keys](https://docs.crazygames.com/requirements/quality/) | ✅ input layer (T03) | E03 stub + `npm test` key map; "held from OUT does not catch" part with T05 |
| 12 | Daily basket / orders / wind of the day correct across reloads and the UTC day change | — | ✅ (T16) | E16, E23, `npm test` retention (23:59/00:00 UTC, strip gaps, orders purity/reroll/pay once) |
| 13 | 60 FPS at 1920×1080 with a full haul stack; Chromebook-class smoothness; no GC spikes | technical | ✅ headless (T15); real Chromebook at M6 | E24_biome1…6 (60 s soak each), E21b, E24m1, `npm run bench` |
| 14 | Midgame only when RUN_SUMMARY opens after a miss; not in the first 3 min / before run 3; never on navigation buttons; **never on a summary offering Fetch** ("midgame or rewarded-to-continue, not both") | ads: Video ads; [midgame pacing](https://docs.crazygames.com/resources/midgame-ads-pacing/) | ✅ (T14) | E06, E07 |
| 15 | Ad lifecycle: spinner blocks input until `adFinished`/`adError`; mute only on `adStarted`; reward only on `adFinished`; `adError` per code (`adsDisabled`, `unfilled`, `adblock`, `adCooldown`, `other`) | [sdk/video-ads](https://docs.crazygames.com/sdk/video-ads/) | ✅ (T14) | E05, E08–E10, E12 |
| 16 | `muteAudio` respected and takes priority over the in-game toggle | sdk/game: Game Settings | ✅ (T10) | E12; `npm test` mute truth table |
| 17 | Mobile layout from `systemInfo.device.type`, not touch detection; `user-select:none`; iOS audio resumes on touch | technical: Device & browser | ✅ emulated (T10 E12b, T13 E13); real phone at M6 | E13, 👁 phone |
| 18 | `happytime()` only on first retrieval of relics 1–5 | sdk/game: Happy time ("use sparingly") | ✅ adapter + game (T02, T08) | `npm test` adapter happytime + Progress (first retrieval only); main calls `happytime('relicN')` only from `onProgress` with a relic; E20s/E20 `happytime:refused:pb` |
| 19 | `reportGameCompletedPercentage` 20/40/60/80/100 monotonic, re-reported on load; `setGameContext` on summary/workshop | sdk/game | ✅ completion (T08), context (T14) | Progress 20→100 once each, adapter monotonic, E20s boot `completion:40`; `setGameContext` on RUN_SUMMARY/WORKSHOP, cleared on READY (T11, E22) |
| 20 | Rewarded not required to progress (`noAds` bot reaches 100 % within target) | ads: Rewarded ("poorly designed levels…") | ⬜ | `npm run balance` noAds |
| 21 | Rewarded offers not too frequent: Double Run ≤ 1 per 3 runs; Fetch first per session then 300 s cooldown with visible timer; one rewarded per summary | ads: Placement and frequency; "out of lives" rule | ✅ (T14) | E05, E06, unit AdRules |
| 22 | Name and look not easily confused with another game | [quality: Is your game unique?](https://docs.crazygames.com/requirements/quality/) | ⬜ | ORIGINALITY_REPORT.md + re-check log in listing |
| 23 | Covers: 3 sizes, title only, no borders/icons/"Play"; 2 preview videos 15–20 s, ≤ 50 MB, no sound, first frame = cover | [game covers](https://docs.crazygames.com/requirements/game-covers/) | ⬜ | STORE_ASSETS_PLAN checks |
| 24 | Catch fairness: judged in ticks to hand; arrival ghost shows the real outcome; catch assist setting available | PRD §6 | ⬜ | `npm test` catch judge, E15 |

## C. Submission settings (developer portal)
- Upload `release/*.zip` as **HTML5**, `index.html` at the zip root.
- Progress save: **"Yes, using the Data module from the CrazyGames SDK"** (otherwise `dataModuleDisabled`).
- Orientation: landscape (the platform asks players to rotate; no in-game lock).
- Mobile: yes. Languages: English (+ Korean if D3).
- Use the Preview/QA tool before submitting; then Basic Launch (ads disabled, ≥ 7 days and ≥ 500 plays or 21 days; metrics since 2026-11-23: average playtime, D1 retention, conversion, **CTR**) → Full Launch.

## D. Other checks run
(Fill in during T18: bot results, soak numbers, real-device notes.)

## E2E suite runtime
- 2026-12-15 (T15): 42/42 cases green in 10 `ONLY=` chunks, total 1,035 s wall (E24 soaks 6 × 63 s, E09 163 s).
