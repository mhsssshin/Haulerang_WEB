---
description: Run the launch-sim bots and compare against docs/BALANCE.md targets
---
1. If `npm run balance` is still the placeholder (T17 not done), say so and stop.
2. Run `BALANCE_REPORT_ONLY=1 npm run balance` and read `tests/balance-report.json`.
3. Produce a table per profile (casual, reasonable, skilled, noAds, ads): flights and minutes to Barrier 1–4 and ORBIT, all-upgrades time, flight duration p50/p95, max ticks, next-goal gap p95, ad offers/accepts — each next to its BALANCE.md §7 target with ✅/❌.
4. For each ❌, propose the smallest single-knob change (which constant in `src/game/data/*`, from → to) and why, using the levers listed in BALANCE.md §6 ("Why geo", alternative knob).
5. If $ARGUMENTS contains `apply`: apply one change at a time, rerun, keep it only if it improves the misses without breaking passes; update BALANCE.md tables and commit `docs(balance): …` with before/after lines in the body. Otherwise only report.
6. Never weaken a target to make it pass without stating the evidence and asking the owner.
