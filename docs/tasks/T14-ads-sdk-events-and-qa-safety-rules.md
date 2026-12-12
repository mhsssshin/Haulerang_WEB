# T14 — Ads, SDK events and QA safety rules

- **Milestone:** M4
- **Depends on:** T13
- **Status:** todo

## Goal
Full ad matrix and SDK lifecycle per PRD §5/§8 with every QA safeguard.

## Inputs (read first)
- docs/PRD_v1.1.md §5, §8
- docs/ARCHITECTURE.md §3.3, §6
- AGENTS.md §6
- https://docs.crazygames.com/requirements/ads/ (re-check)

## Deliverables
- `sdk/AdFlow.ts` + spinner; midgame on settlement enter with gating (≥ 180 s session, ≥ 3 flights first session, skip when SECOND WIND offered)
- Rewarded: 2× BOLTS (frequency rule), SUPER ROCKET in garage (dynamic bolt price), SECOND WIND on settlement (15 % rule, first per session then 300 s cooldown with visible timer), daily-crate 2× (from T16; stub button until then)
- Equal-size/style button rows; video icon + 'Ad' + reward text; adsUnavailable → disabled buttons with note
- happytime whitelist, completion %, setGameContext on settlement

## Acceptance criteria
- [ ] No rewarded button exists in FLIGHT state (DOM query in e2e every 10 ticks of a flight)
- [ ] Reward granted only on adFinished; adError grants nothing and shows the right note per code
- [ ] `?adsdisabled=1`: no clickable ad button anywhere after the first error; the game is fully playable
- [ ] Equal size: ad and non-ad buttons in each modal have identical bounding boxes (±1 px) and font
- [ ] SDK call order in the real-SDK local run: loadingStart, init, data.getItem, loadingStop, gameplayStart … gameplayStop, requestAd:rewarded, adStarted, adFinished, gameplayStart

## Tests to add/update
- e2e: E05–E10 ads matrix, E19 no links/fullscreen/external URLs, E20 SDK call log

## Definition of Done
Per AGENTS.md §8: acceptance criteria shown by tests/screenshots, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T14`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
