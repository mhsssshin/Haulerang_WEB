# T17 — Balance bots and tuning

- **Milestone:** M5
- **Depends on:** T16
- **Status:** in progress — harness done, 11/19 targets; 4 open design questions in BALANCE §7a

## Goal
Implement the five bot profiles on the real sim + meta, assert every BALANCE §7 target, and tune until green.

## Inputs (read first)
- docs/BALANCE.md §6–§8
- docs/TEST_PLAN.md §4

## Deliverables
- `tests/balance_entry.ts`, `tests/balance.mjs`, `tests/bots/{casual,reasonable,skilled}.ts` (+ noAds/ads policies)
- Report `tests/balance-report.json` with every metric in BALANCE §8; `BALANCE_REPORT_ONLY=1` mode
- Tuning commits that change `data/*` + BALANCE.md together with before/after lines

## Acceptance criteria
- [ ] All §7 targets pass for seeds 1..50 (11/19 — BALANCE §7a); [x] report hash identical across two runs (`b629d593c8cc727f`)
- [ ] No throw reaches 5,400 ticks in any profile (late throws still can — BALANCE §7a item 2)
- [x] `npm run balance` < 90 s (23 s, 8 worker threads)

## Tests to add/update
- balance: full suite

## Definition of Done
Per AGENTS.md §8: every acceptance criterion shown by a test or screenshot, `npm run typecheck` + `npm test` green (plus e2e/balance where they exist), docs updated, Conventional Commit with `Task: T17`, this card's Status set to `done`.

## Out of scope
Anything not listed under Deliverables. Do not start the next card in the same commit.
