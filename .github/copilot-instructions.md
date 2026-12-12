# Copilot instructions (short version — full rules in /AGENTS.md)

Project: **Haulerang**, an HTML5 boomerang launch-and-upgrade game for CrazyGames: throw far, snagged loot weighs the boomerang down, only what you catch on the return is banked. TypeScript (strict) + Vite (`base: './'`) + Canvas 2D + Web Audio + CrazyGames SDK v3. Zero runtime deps. Design: `docs/PRD_v2.md`; numbers: `docs/BALANCE.md`; types: `docs/DATA_SCHEMAS.md`; modules: `docs/ARCHITECTURE.md`.

Must:
- `src/game/sim/**` is pure and deterministic: no DOM/window/Canvas/SDK, no `Math.random`/`Date`/`performance.now`. Fixed step `1/60`, inputs consumed at tick boundaries, tap vs hold by tick count (`HOLD_TICKS = 9`). Seeded `mulberry32`. Spawning keyed to the boomerang's world x. y is up, ground y = 0, hand (0,120).
- Catch = new press edge in RETURN, judged by ticks to hand (`x/|vx|`) vs `goodTicks`/`perfectTicks` and `|y − hand.y| ≤ reach`. Never by ms or px.
- Arrival ghost via `sim/Predict` on a cloned state. Haul and streak are never saved.
- All SDK use via `src/sdk/CrazyGamesAdapter.ts`; all saves via `src/core/SaveManager.ts` (`SDK.data` on CrazyGames, key `haulerang_save_v1`).
- Strings only in `src/game/data/locales.ts`; numbers only in `src/game/data/*` / `src/config.ts`.
- Ads: midgame only when RUN_SUMMARY opens after a miss (not first 3 min, not before run 3, never with Fetch on the same summary, never on nav buttons). Rewarded never during READY/FLIGHT; video icon + "Ad"; equal-size non-ad option shown immediately; reward only on `adFinished`; mute only on `adStarted`; spinner until `adFinished`/`adError`; after `adsDisabled`/`adblock` disable rewarded buttons with a note.
- `happytime()` only on first retrieval of relics 1–5.
- Never bind Escape or Ctrl/Cmd+W; use `KeyboardEvent.code`; preventDefault Space/arrows. No external URLs/links, no fullscreen button, no analytics.
- Add/adjust tests with every change (`npm test`, `npm run balance`, `npm run test:e2e`). Conventional Commits with `Task: Txx`.
- Never edit `docs/PRD.md` (v1 history). Never copy code from other repos.
