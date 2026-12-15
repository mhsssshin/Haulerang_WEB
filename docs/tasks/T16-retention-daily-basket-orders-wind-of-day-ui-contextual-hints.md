# T16 — Retention: daily basket, orders, wind-of-day UI, contextual hints

- **Milestone:** M5
- **Depends on:** T14
- **Status:** done

## Goal
Daily return hooks and onboarding hints, all keyed to the injected UTC day.

## Inputs (read first)
- docs/PRD_v2.md §10
- docs/DATA_SCHEMAS.md OrderDef, WindOfDayDef
- docs/BALANCE.md §5 (dynamic prices)

## Deliverables
- `meta/Daily.ts` (basket amount with login streak, 7-day strip that loses 1 day per missed day), `meta/Orders.ts` (pool ≥ 15, 3 per day seeded by day key, one free reroll, progress reducers from SimEvents/ThrowResult)
- `ui/DailyBasket.ts` (claim 1× / 2× Ad equal size), `ui/Orders.ts`, wind-of-the-day chip on READY
- Contextual hints once each: holdToStretch (first throw ≥ 40 m), heavyHaul (first miss with sag > reach), relic (first relic in view), misty (first misty entry)

## Acceptance criteria
- [x] Basket claimable once per UTC day (`?day=` injected); streak strip rules pass across gaps
- [x] Orders: same day → same three orders on two devices (pure); progress persists; completion toast; reward granted once
- [x] Hints show once and are saved in `hintsSeen`

## Tests to add/update
- sim: daily/orders reducers with injected days (23:59/00:00)
- e2e: E16, E23

## Definition of Done
Per AGENTS.md §8: every acceptance criterion shown by a test or screenshot, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T16`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.

## Notes (T16)
- Wind-of-the-day chip on READY already existed (HUD footer, T08).
- Basket 2× is the Basket rewarded twin deferred from T14 (same `adButton` helper).
- Evidence: `npm test` retention (daily/orders reducers with 23:59/00:00 UTC keys, hints once); e2e E16, E23; `docs/screens/basket_1280x720.png`, `orders_1280x720.png`.
- e2e saves that start with `throwsTotal > 0` mark today's basket as claimed so older cases are not covered by the boot basket.
