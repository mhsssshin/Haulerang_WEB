---
description: Run the Haulerang balance bots and compare against docs/BALANCE.md §7 targets
---
1. If `npm run balance` is still the placeholder (T17 not done), say so and stop.
2. Run `BALANCE_REPORT_ONLY=1 npm run balance` and read `tests/balance-report.json`.
3. Produce one table per profile (casual, reasonable, skilled, noAds, ads): minutes and throws to relics 1–5 and to all-max, catch rate (overall and by biome), median run length, throw duration p50/p95, max ticks (must be < 5,400), next-goal gap p95, miss reasons (ground / stall / passed / whiff), ad offers/accepts — each next to its BALANCE.md §7 target with ✅/❌. Also report the "safe throw" sweep (Arm 0–12) result.
4. For each ❌, propose the smallest single-knob change from BALANCE.md §6 "Knobs" (`geo`, biome `coinMul`, `streak.cap`, `sagK`/base `H`, `goodTicks` table) with from → to and the reason.
5. If $ARGUMENTS contains `apply`: apply one change at a time, rerun with seeds 1..50, keep it only if it fixes misses without breaking passes; update BALANCE.md tables and `src/game/data/*` together; commit `docs(balance): …` with before/after report lines in the body. Otherwise only report.
6. Never weaken a target without stating the evidence and asking the owner.
