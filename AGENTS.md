# AGENTS.md — rules for every coding agent in this repo

This file is the single source of truth for how code is written here. `CLAUDE.md` and
`.github/copilot-instructions.md` point to it. If a task card, prompt or comment disagrees with this
file, this file wins; if this file disagrees with `docs/PRD_v2.md` on *game design*, the PRD wins and
you note it in your PR. Numbers come from `docs/BALANCE.md` and `docs/DATA_SCHEMAS.md`.

Project: **Haulerang** — an HTML5 boomerang launch-and-upgrade game for **CrazyGames** (desktop + mobile web,
landscape 16:9). Throw far, snag loot that weighs the boomerang down, and only what you **catch** on the
return is banked. Never hard-code the title outside `src/config.ts`.
Status: **M6 done, balance 19/19** (2026-12-18, `docs/BALANCE.md` §7b; T17 design defaults in §7a). Next: real-device pass, owner review, upload.

---

## 1. Read before you write
1. `docs/PRD_v2.md` (design, Korean) — `【미결 Dx】` items are defaults until the owner decides; implement the default, keep it switchable in data/config.
2. `docs/ARCHITECTURE.md` (modules, state machines, save schema, SDK contract)
3. `docs/DATA_SCHEMAS.md` (types for all content data) and `docs/BALANCE.md` (every number)
4. Your task card in `docs/tasks/` and `docs/TEST_PLAN.md`
5. `docs/QA_CHECKLIST.md` before you call anything done

History, do not implement: `docs/PRD.md` (original v1.0 SlingBot PRD — **never edit**), `docs/archive/PRD_v1.1.md`,
the v1 sections of `docs/PRD_ANALYSIS.md`. Why the concept changed: `docs/PRD_ANALYSIS.md` §0-A and `docs/ORIGINALITY_REPORT.md`.

## 2. Stack (fixed — do not add to it without an ADR in `docs/adr/`)
- TypeScript 5 (`strict: true`, `noUncheckedIndexedAccess: true`), ES2019 target.
- Vite 6, `base: './'`, output `dist/`, `assetsInlineLimit: 0`, no sourcemaps in release.
- Rendering: HTML5 **Canvas 2D** only. DOM is allowed for modals/HUD buttons. No WebGL, no game framework, no physics library.
- Audio: Web Audio API, procedural synthesis (no audio files unless an ADR says so).
- CrazyGames HTML5 SDK v3 via `<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js">` at the top of `<head>` (`async`, ADR 0003) — the only external script.
- Optional leaderboard (ADR 0004): GET/POST to `https://waevdbksckdgdnazmtkl.supabase.co/rest/v1/leaderboards` (`game_slug` `haulerang`), only from `src/leaderboard.ts`, only on CrazyGames or the owner's portal `mhsssshin.github.io` (`OWN_SITES`) and online, and a POST only after the player types a nickname and presses Post. The only other request allowed.
- Dev/test tooling: Node 20+, `esbuild` (bundle sim for node tests), Playwright + Chromium, ffmpeg (preview video), Python 3 + numpy/OpenCV/Pillow (`scripts/art/`: in-game art, covers and font subsets, dev only, ADR 0002/0003).
- Runtime dependencies: **zero**. Dev dependencies: only the tools above.

## 3. Architecture rules (full map in ARCHITECTURE.md)
- `src/game/sim/**` is a **pure, deterministic simulation**: no DOM, `window`, Canvas, audio, SDK, `Math.random`, `Date`, `performance.now`, `setTimeout`. It must run in Node. A grep test enforces this.
- One fixed step: `FIXED_DT = 1/60`, accumulator capped at `MAX_FRAME_DT = 0.05`. State advances only in `stepThrow(state, input)`.
- Input is queued and consumed **at tick boundaries**. Tap vs hold by **tick counts** (`HOLD_TICKS = 9`). Wind-up power is a function of ticks held. **Catch uses the press edge only** and is judged in **ticks to hand**, never pixels or milliseconds.
- Randomness: `mulberry32(throwSeed)`; chunk content = pure function of `(throwSeed, chunkIndex, ctx)`. Spawning is keyed to the **boomerang's world x**, never the camera.
- Catch cam, relic slow-mo and hit-stop change how many ticks the renderer consumes per real second — never `FIXED_DT`, never sim behaviour.
- Render reads sim state + alpha; it never writes sim state. The arrival ghost uses `sim/Predict` on a **cloned** state. Juice lives in render only.
- The in-flight haul and the streak are never persisted (a reload mid-throw = not caught).
- Data lives in `src/game/data/*.ts` as typed constants matching `docs/DATA_SCHEMAS.md`. No magic numbers in systems.
- All SDK calls go through `src/sdk/CrazyGamesAdapter.ts`. Nothing else touches `window.CrazyGames`.
- All persistence goes through `src/core/SaveManager.ts` (schema-versioned, migrating, sanitizing). Save key `haulerang_save_v1` from `config.ts`.
- Units: 1 m = 10 px, **y up, ground y = 0**, hand at (0, 120). Store and simulate in px and px/s.

## 4. Coding standards
- Small modules (< ~400 lines). Named exports, no default exports. No classes in `sim/` (plain data + functions).
- No `any` (use `unknown` + narrowing). No non-null `!` in sim code. No floating promises (`void` them explicitly).
- Names: `camelCase` functions/vars, `PascalCase` types, `SCREAMING_SNAKE` constants; files `PascalCase.ts` for one-main-thing modules, `camelCase.ts` for data.
- Comments explain *why* with a reference (`// PRD §6.1, QA #2`).
- Player-visible strings only in `src/game/data/locales.ts` (EN required; KO per PRD D3).
- `npm run typecheck` at zero errors and zero warnings.

## 5. Performance & size budgets (fail the task if exceeded)
| Budget | Limit |
|---|---|
| Initial download (before first `gameplayStart`) | ≤ 2 MB target, hard ≤ 20 MB |
| Files in `dist/` | ≤ 30 (hard limit 1,500) |
| First `gameplayStart` after load (local, cold) | ≤ 3 s |
| Sim step (incl. pickup checks) | ≤ 0.3 ms avg (Node bench, `npm run bench`) |
| `Predict` (120 ticks on a clone) | ≤ 1.5 ms, run at most every 6 ticks |
| Frame (update + render) | ≤ 8 ms avg at 1920×1080, 60 FPS sustained; no GC spikes > 4 ms in a 60 s soak |
| Active world objects | ≤ 120 (pooled); particles ≤ 300 |
| Canvas backing store | ≤ 2560×1440 physical pixels |
| Save JSON | ≤ 16 KB (Data module limit is 1 MB) |
Rebuild offscreen caches after context loss / visibility change / resize. Every frame starts from a cleared opaque canvas.

## 6. CrazyGames rules (verified against docs.crazygames.com on 2026-12-12 — re-check if in doubt)
- Land in gameplay immediately: the title **is** the READY screen; ≤ 1 click to the first throw.
- `gameplayStart` on READY/FLIGHT entry and on every resume; `gameplayStop` on RUN_SUMMARY/WORKSHOP/PAUSED/ad. Only on state change. Not on tab blur (the platform does that).
- `loadingStart/Stop` around boot.
- `happytime()` only on the **first retrieval of relic 1–5**. Nothing else (not PBs, not PERFECT, not orders).
- `reportGameCompletedPercentage`: 20/40/60/80/100 on relics 1–5; re-report the saved value on load. `setGameContext` on RUN_SUMMARY/WORKSHOP.
- Midgame: request only when RUN_SUMMARY opens after a miss; not in the first 180 s of a session; not before run 3 of the first session; **never on a summary that offers Fetch**; never on a navigational button (Workshop, settings, pause, orders, basket). The SDK paces frequency (`adCooldown` → continue).
- Rewarded: never during READY/WINDUP/FLIGHT/CAUGHT; video icon + "Ad"; the non-ad option is the same size/font/colour and visible immediately; reward only on `adFinished`; always pass `adError`; one rewarded offer per summary (Fetch has priority over Double Run); Fetch cooldown 300 s with a visible timer.
- Ad lifecycle: spinner blocks input from request until `adFinished`/`adError`; freeze sim; mute **only** on `adStarted`; restore after; 60 s guard.
- `adsDisabled` (Basic Launch) / `adblock` / `hasAdblock()==true` → rewarded buttons disabled with an "Ads unavailable" note for the session; coin alternatives still work; no popups; no dead buttons.
- `muteAudio` setting wins over the in-game toggle (`addSettingsChangeListener`).
- Locale from `SDK.user.systemInfo.locale`, fallback English. Mobile UI from `systemInfo.device.type`, never touch detection.
- Save via `SDK.data` on `crazygames`/`local`; localStorage only when the SDK is unavailable. Read before write.
- No custom fullscreen button, external links, cross-promotion, app-store links, other ad networks, analytics/trackers.
- Keys: never bind `Escape` or `Ctrl/Cmd+W`. Use `KeyboardEvent.code`. `preventDefault` on Space/arrows. `user-select:none`, `touch-action:none`, block `contextmenu`.
- iOS: resume `AudioContext` on `touchend`/`click`.
- PEGI 12: cartoon, no violence; nothing living is hit by the boomerang.
- Relative paths only (`./`). `index.html` at the zip root.

## 7. Testing requirements (details in `docs/TEST_PLAN.md`)
Every task adds or updates tests. A task is not done if its tests are missing.
- `npm test` — Node, sim bundled with esbuild: determinism across 30/60/144/165/240 Hz + jitter, physics and catch unit tests, spawner purity, economy/save tests, sim-purity grep. < 60 s.
- `npm run balance` — bots (`casual`, `reasonable`, `skilled`, `noAds`, `ads`) play the real sim through the economy; writes `tests/balance-report.json`; asserts BALANCE.md §7.
- `npm run test:e2e` — Playwright against `dist/` with URL flags (`?nosdk=1`, `?test=1`, `?manual=1`, `?adfail=1`, `?adblock=1`, `?adsdisabled=1`, `?muteAudio=true`, `?device=mobile`, `?seed=N`, `?day=YYYY-MM-DD`). `npm run release` first (E26 boots `release/index.html`).
- **Which e2e run:** everyday work = `npm run test:e2e:smoke` **plus** `ONLY=<cases of the changed feature> npm run test:e2e`. The full suite (`WORKERS=4 npm run test:e2e`) only right before a release or a store review.
- `WORKERS` (default 4) cases run at once; `WORKERS=1` is strictly one after another. Wall-clock cases (frame budgets, load time, audio gain) always run alone at the end.
- Screenshots: a normal run saves only failed cases (`tests/e2e-fail/`, ignored by git). `SHOTS_ON=1` writes the evidence set to `docs/screens/`; `SHOTS=<dir>` writes it elsewhere. A task that needs a screenshot as proof runs its cases with `SHOTS_ON=1`.
- In sandboxes with a 2-minute command limit, run e2e in chunks (`ONLY='^E0[1-5]' npm run test:e2e`).
- Test hooks are exposed as `window.__hr` **only** with `?test=1`.

## 8. Definition of Done (per task)
1. Acceptance criteria in the task card all met, each shown by a test or a screenshot.
2. `npm run typecheck`, `npm test` pass; `npm run test:e2e:smoke` and `ONLY=<affected cases> npm run test:e2e` (§7); `npm run balance` once it exists (M5+).
3. Budgets in §5 respected (`npm run release` prints size/file count once it exists).
4. No new player-visible strings outside locales; EN complete.
5. Docs updated if behaviour, numbers, data shape or SDK usage changed (`BALANCE.md`, `DATA_SCHEMAS.md`, `ARCHITECTURE.md`, `QA_CHECKLIST.md` status column).
6. One commit per task (or a few logical ones), Conventional Commits; task card status set to `done`.

## 9. Forbidden
- Editing `docs/PRD.md`. Implementing anything from v1 (slam, glide, rocket, test barriers, Boing-Bot).
- Any network request other than the SDK script and the leaderboard of ADR 0004 (no UPDATE/DELETE, no other slug, no automatic post). Any analytics, tracking, CDN fonts.
- `Math.random`/time APIs in `src/game/sim/**`; variable-dt physics; physics in render; judging catches in ms or px.
- Rewarded buttons on READY/FLIGHT; midgame on Workshop/settings/pause/orders/basket buttons or in the first 3 minutes; midgame and Fetch on the same summary.
- Muting on ad *request*; rewarding on `adError`; clickable ad buttons that do nothing.
- Saving the in-flight haul or streak.
- Binding Escape; custom fullscreen; external links; `<a href>` to anything.
- Absolute asset paths; runtime references outside `dist/`.
- Outback / Aboriginal motifs in art (PRD §14).
- Copying source code from other repos (including the owner's EchoHeist / ChromaFrontier / BistroEmpire) — re-implement from the docs; patterns are fine, code is not.
- Committing `node_modules/`, `dist/`, `release/`, frame dumps or secrets.
- Weakening a test to make it pass. If a target is wrong, change `BALANCE.md` with the evidence and say so in the commit.

## 10. Commits & branches
- Conventional Commits: `feat(sim): spin decay and stall`, `feat(catch): ticks-to-hand judge`, `fix(ads): no midgame with fetch`, `test(e2e): equal-size fetch buttons`, `docs(balance): retune sagK`.
- Scopes: `sim`, `catch`, `world`, `render`, `audio`, `input`, `meta`, `save`, `sdk`, `ads`, `ui`, `i18n`, `build`, `test`, `balance`, `docs`, `store`.
- Reference the task ID in the body: `Task: T07`.
- Default: branch `task/T07-short-name` + draft PR; work on `main` only if the owner asks. Never force-push `main`.

## 11. Handy commands (created in T01; until then they do not exist)
```bash
npm install
npm run dev            # http://localhost:5173 (real SDK runs in "local" mode on localhost)
npm run typecheck
npm test               # node: determinism, physics, catch, spawner, economy, save, purity
npm run bench          # sim step + Predict timing
npm run balance        # bots → tests/balance-report.json
npm run build          # tsc --noEmit + vite build → dist/
npm run test:e2e:smoke # 12 core e2e cases, no screenshots unless one fails
npm run test:e2e       # full Playwright suite vs dist/ (release first; WORKERS, ONLY, SHOTS_ON — §7)
npm run release        # build + scripts/zip_release.mjs → release/*.zip, checks CrazyGames limits
npm run art            # repaint src/assets + atlas.ts (Python, ADR 0002)
npm run fonts -- <Fredoka.ttf> <Jua.ttf>  # re-subset the UI fonts after adding Korean text (ADR 0003)
npm run covers         # illustrated store covers (Python)
npm run preview_video  # deterministic frame capture → ffmpeg → store_assets/*.mp4
```
URL flags (dev/QA only): `?nosdk=1` stub SDK · `?test=1` expose `window.__hr` · `?manual=1` frames advanced by tests ·
`?adfast=1` 0.4 s fake ads · `?adfail=1` · `?adblock=1` · `?adsdisabled=1` · `?seed=N` fixed throw seed ·
`?day=YYYY-MM-DD` fixed UTC day (daily systems) · `?muteAudio=true` · `?device=mobile` · `?lb=on` (with `?test=1`) leaderboard online against a mock (ADR 0004).
