# Copilot instructions (short version — full rules in /AGENTS.md)

Project: HTML5 launch-and-upgrade physics game for CrazyGames. TypeScript (strict) + Vite (`base: './'`) + Canvas 2D + Web Audio + CrazyGames SDK v3. Zero runtime deps. Design: `docs/PRD_v1.1.md`; numbers: `docs/BALANCE.md`; types: `docs/DATA_SCHEMAS.md`; modules: `docs/ARCHITECTURE.md`.

Must:
- `src/game/sim/**` is pure and deterministic: no DOM/window/Canvas/SDK, no `Math.random`/`Date`/`performance.now`. Fixed step `1/60`, inputs consumed at tick boundaries, tap vs hold by tick count (`HOLD_TICKS = 9`). Seeded `mulberry32`. Spawning keyed to bot world X.
- All SDK use via `src/sdk/CrazyGamesAdapter.ts`; all saves via `src/core/SaveManager.ts` (`SDK.data` on CrazyGames, localStorage only without SDK).
- Player-visible strings only in `src/game/data/locales.ts`. Numbers only in `src/game/data/*` / `src/config.ts`.
- Ads: midgame only when the settlement screen opens (not first 3 min, not before flight 3, never on nav buttons). Rewarded never during flight; video icon + "Ad"; equal-size non-ad option shown immediately; reward only on `adFinished`; mute only on `adStarted`; spinner blocks input until `adFinished`/`adError`; after `adsDisabled`/`adblock` disable rewarded buttons with a note.
- `happytime()` only on first Barrier 1–4 break and first ORBIT.
- Never bind Escape or Ctrl/Cmd+W; use `KeyboardEvent.code`; preventDefault Space/arrows.
- No external URLs/links, no fullscreen button, no analytics.
- Add/adjust tests with every change (`npm test`, `npm run balance`, `npm run test:e2e`). Conventional Commits with `Task: Txx`.
- Never edit `docs/PRD.md`. Never copy code from other repos.
