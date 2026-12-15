# T14 — Ads, SDK events and QA safety rules

- **Milestone:** M4
- **Depends on:** T13
- **Status:** done

## Goal
Full ad matrix and SDK lifecycle per PRD §12–§13 with every QA safeguard.

## Inputs (read first)
- docs/PRD_v2.md §12, §13
- docs/ARCHITECTURE.md §3.3, §6
- AGENTS.md §6
- https://docs.crazygames.com/requirements/ads/ (re-check)

## Deliverables
- `sdk/AdFlow.ts` + spinner; `meta/AdRules.ts` pure gating
- Midgame on RUN_SUMMARY enter: ≥ 180 s session, ≥ run 3 in the first session, not when Fetch is offered
- Rewarded: Fetch! (dropped haul ≥ max(60, 0.25 × cheapestNext); first per session then 300 s cooldown with a visible timer; coin alternative + "Leave it"), Double Run (only when no Fetch; run total ≥ 100; not in last 2 runs), Tailwind (Workshop), Basket 2× (from T16, stub button until then)
- Equal-size/style rows; video icon + "Ad" + reward text; adsUnavailable → disabled buttons with a note; coin alternatives stay enabled
- happytime whitelist, completion %, setGameContext on RUN_SUMMARY/WORKSHOP

## Acceptance criteria
- [x] No rewarded button exists in READY/WINDUP/FLIGHT/CAUGHT (DOM query every 10 ticks of a throw)
- [x] Reward only on adFinished; adError grants nothing and shows the right note per code
- [x] Midgame is never requested on a summary that shows Fetch, nor on Workshop/settings/pause/orders/basket
- [x] `?adsdisabled=1`: after the first error no clickable ad button anywhere; Fetch-with-coins still works; full loop playable for 10 runs
- [x] Equal size: ad and non-ad buttons in each modal have identical bounding boxes (±1 px) and font
- [x] Real-SDK local run call order: loadingStart, init, data.getItem, loadingStop, gameplayStart … gameplayStop, requestAd:rewarded, adStarted, adFinished, gameplayStart

## Tests to add/update
- sim: AdRules table
- e2e: E04–E10, E19, E20

## Definition of Done
Per AGENTS.md §8: every acceptance criterion shown by a test or screenshot, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T14`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.

## Notes (T14)
- Basket 2×: the basket UI arrives in T16; its rewarded twin is built there with the same `adButton` helper (no dead stub button on screen meanwhile).
- Evidence: `npm test` ad rules + ad flow; e2e E04–E10, E17 (Tailwind twin equal size), E19, E20 (real SDK: gameplayStop → requestAd:rewarded → adStarted → adFinished → gameplayStart).
