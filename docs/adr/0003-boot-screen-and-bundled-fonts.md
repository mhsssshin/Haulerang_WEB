# 0003 — Boot screen, async SDK tag and bundled fonts
- Status: accepted
- Date: 2026-12-17

## Context
Owner request: a loading bar that never stands still (fewer players lost at boot), reworked modals, a game font and clearer
first throws. The blocking SDK script in `<head>` kept the page blank until it had arrived, and all text used system fonts.

## Decision
- `#boot` in `index.html` is drawn by HTML and CSS alone, pictures included (data URIs from `src/assets/boot`, filled in by
  `vite.config.ts`). Its bar moves by CSS transforms, so it also moves while the main thread is busy. It slows down towards
  the end but never stops; it shows activity, not a measured percentage. `finishBoot()` completes and removes it.
- The SDK tag stays first in `<head>` but is `async`; the adapter waits for its load or error (9 s limit) before `init()`.
- Two OFL fonts, subset to the glyphs in use by `npm run fonts` and inlined: Fredoka (Latin, entry chunk) and Jua (Hangul, lazy
  chunk, Korean only). `npm test` fails when a locale string uses a glyph the subset lacks. No font request leaves the page.
- `Game.coach` names the step for the first five throws: the three auto-catch throws and the first real ones after them.

## Consequences
- First `gameplayStart` still within the 3 s budget of E25 (Korean, the heavier case, is what the test machine runs); the
  reduced art set was compressed further to pay for the fonts.
- E27 checks that the bar moves before the game script has arrived, even with a hanging SDK request.
- Run Summary causes are plain words plus a tip; the numbers stay in `Cause.params`.
