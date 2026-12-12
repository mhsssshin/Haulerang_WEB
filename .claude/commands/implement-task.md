---
description: Implement one task card end to end (usage: /implement-task T07)
---
Implement task **$ARGUMENTS** of Haulerang.

1. Read `AGENTS.md` fully, then `docs/tasks/$ARGUMENTS-*.md`, then every document listed under its *Inputs* (the design reference is `docs/PRD_v2.md`; never implement from `docs/PRD.md` or `docs/archive/`).
2. Check `Depends on`: every listed task must have `Status: done` in its card. If not, stop and report which.
3. Write a short plan (files to add/change, tests to write). Write the tests listed under *Tests to add/update* first.
4. Implement. Respect sim purity (no Math.random/time/DOM in `src/game/sim/**`), tick-based input and catch judging, budgets and CrazyGames rules in AGENTS.md. Numbers go in `src/game/data/*`, strings in `locales.ts`.
5. Run `npm run typecheck && npm test`. If the task touches UI/SDK and e2e exists: `npm run build && npm run test:e2e` (chunk with `ONLY=` if commands are time-limited). If it touches `data/`, `sim/` or `meta/` and balance exists: `npm run balance`.
6. Tick each acceptance criterion only when a test or screenshot proves it; write the evidence next to it.
7. Update the docs named in the card (BALANCE / DATA_SCHEMAS / ARCHITECTURE / QA_CHECKLIST) if behaviour or numbers changed. Set the card `Status: done` and update its row in `docs/MILESTONES.md`.
8. Commit with Conventional Commits and `Task: $ARGUMENTS` in the body.
9. Report: summary, test counts and timings, deviations from the card and why, open questions.
