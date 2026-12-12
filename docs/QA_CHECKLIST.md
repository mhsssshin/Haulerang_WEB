# CrazyGames QA checklist

Status legend: ⬜ not yet checked · ✅ verified automatically · 👁 verified by review · ⏳ only checkable on CrazyGames after upload · ❌ failing.
Fill the **Evidence** column with a test id (TEST_PLAN.md) and/or a screenshot path. Requirements re-verified
against docs.crazygames.com on 2026-12-12; re-check the linked pages before submission.

## A. Original PRD §9.2 items (kept verbatim in meaning)
| # | Item | Source | Status | Evidence |
|---|---|---|---|---|
| 1 | Initial download ≤ 20 MB (mobile homepage), total ≤ 250 MB, ≤ 1,500 files, relative paths only | [technical](https://docs.crazygames.com/requirements/technical/) | ⬜ | `npm run release` summary, E19 |
| 2 | Same angle/power at 60 Hz and 144 Hz (and 30/165/240 + jitter) → identical distance and bounce trajectory | [gameplay: Consistent Physics](https://docs.crazygames.com/requirements/gameplay/) | ⬜ | `npm test` determinism matrix |
| 3 | At 821×462, 907×510, 1920×1080, 800×450 (+1216×684, 1080×607) distance meter, slam slots, modals don't overlap or clip; text legible at DPR 1 | gameplay: Readable Content | ⬜ | E14, E22, E13, docs/screens/ |
| 4 | One click in; slam bounce and first Bolts felt within 10 s | gameplay: Full requirements (≤ 1 click) | ⬜ | E01, E02 |
| 5 | No custom fullscreen button, external game links, app-store links | gameplay: Fullscreen, No Cross-Promotion | ⬜ | E19 |
| 6 | English UI by default (locale fallback), PEGI 12 cartoon robot theme | gameplay: Language, Suited for minors | ⬜ | E11, 👁 screenshots |
| 7 | AdBlock and Basic Launch (ads off): no freeze, no dead buttons | [ads: Basic Launch, Adblockers](https://docs.crazygames.com/requirements/ads/) | ⬜ | E08, E09, E10 |
| 8 | Rewarded offers: non-ad option (`CLAIM 1×`, `LAND (KEEP RESULT)`) same size/font/colour, shown immediately; video icon; never during flight | ads: Reward UI | ⬜ | E04, E05, E06, E16 |
| 9 | Preview/QA tool logs `loadingStart/Stop`, `gameplayStart/Stop`, `requestAd`, `SDK.data` without errors | [SDK game](https://docs.crazygames.com/sdk/game/), [data](https://docs.crazygames.com/sdk/data/) | ⬜ | E20 (local) + ⏳ portal |

## B. Added in v1.1
| # | Item | Source | Status | Evidence |
|---|---|---|---|---|
| 10 | Progress saved with the Data module (read before write; no local-only saves on CrazyGames); corrupt saves recover | sdk/data | ⬜ | E02b, E17, `npm test` save |
| 11 | Restricted keys: no Escape / Ctrl+W bindings; layout-independent keys; Space/arrows don't scroll; no context menu | [quality: Restricted Keys](https://docs.crazygames.com/requirements/quality/) | ⬜ | E03 |
| 12 | Daily crate / missions work across reloads and UTC day change | — | ⬜ | E16, E23 |
| 13 | Performance: 60 FPS at 1920×1080, Chromebook-class smoothness, no GC spikes | technical: Chromebook 4 GB | ⬜ | E24, `npm run bench` |
| 14 | Midgame only at the settlement transition, not in the first 3 min / before flight 3, never on navigation buttons, never combined with SECOND WIND | ads: Video ads; [midgame pacing](https://docs.crazygames.com/resources/midgame-ads-pacing/) | ⬜ | E07, E06 |
| 15 | Ad lifecycle: spinner blocks input until `adFinished`/`adError`; mute only on `adStarted`; reward only on `adFinished`; `adError` handled per code (`adsDisabled`, `unfilled`, `adblock`, `adCooldown`, `other`) | [sdk/video-ads](https://docs.crazygames.com/sdk/video-ads/) | ⬜ | E05, E08–E10, E12 |
| 16 | `muteAudio` setting respected and takes priority over the in-game toggle | sdk/game: Game Settings | ⬜ | E12 |
| 17 | Mobile controls shown from `systemInfo.device.type`, not touch detection; `user-select:none`; iOS audio resumes on touch | technical: Device & browser | ⬜ | E13, 👁 phone test |
| 18 | `happytime()` only on first Barrier 1–4 break and first ORBIT | sdk/game: Happy time ("use sparingly") | ⬜ | E20 call log, unit test |
| 19 | `reportGameCompletedPercentage` 20/40/60/80/100 monotonic; `setGameContext` set on settlement | sdk/game | ⬜ | E20 |
| 20 | Rewarded not required to progress (no-ads bot reaches ORBIT within target) | ads: Rewarded ("poorly designed levels…") | ⬜ | `npm run balance` noAds |
| 21 | Rewarded offers not too frequent (2× ≤ 1 per 3 flights; SECOND WIND cooldown timer shown) | ads: Placement and frequency | ⬜ | E05, E06, unit AdRules |
| 22 | Game name/iconography not easily confused with another game (see PRD_ANALYSIS O1) | quality: Is your game unique? | ⬜ | 👁 name search log |
| 23 | Covers: 3 sizes, title only, no borders/icons/"Play"; 2 preview videos 15–20 s, no sound, first frame = cover | [game covers](https://docs.crazygames.com/requirements/game-covers/) | ⬜ | STORE_ASSETS_PLAN checks |

## C. Submission settings (developer portal)
- Upload `release/*.zip` as **HTML5**, `index.html` at the zip root.
- Progress save: **"Yes, using the Data module from the CrazyGames SDK"** (otherwise `dataModuleDisabled`).
- Orientation: landscape (PRD default O4) — the platform asks players to rotate; no in-game lock needed.
- Mobile: yes. Languages: English (+ Korean if O3).
- Use the Preview/QA tool before submitting; then Basic Launch (ads disabled, 7–21 days, ≥ 500 plays; metrics: avg playtime, D1, conversion, CTR) → Full Launch.

## D. Other checks run
(Fill in during T18: bot results, soak numbers, real-device notes.)
