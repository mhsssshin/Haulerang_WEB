---
description: Implement one task card end to end (usage: /implement-task T07)
---
Implement task **$ARGUMENTS** of this repo.

1. Read `AGENTS.md` fully, then `docs/tasks/$ARGUMENTS-*.md`, then every document listed under its *Inputs*.
2. Check `Depends on`: every listed task must have `Status: done` in its card. If not, stop and report which.
3. Write a short plan (files to add/change, tests to write). Write the tests listed under *Tests to add/update* first.
4. Implement. Respect the sim purity rule, budgets and CrazyGames rules in AGENTS.md. Put numbers in `src/game/data/*` and strings in `locales.ts`.
5. Run `npm run typecheck && npm test`. If the task touches UI/SDK and e2e exists: `npm run build && npm run test:e2e` (chunk with `ONLY=` if commands are time-limited). If it touches `data/`, `sim/` or economy and balance exists: `npm run balance`.
6. Tick every acceptance criterion in the card only when a test or screenshot proves it; note the evidence next to it.
7. Update docs named in the card (BALANCE/DATA_SCHEMAS/ARCHITECTURE/QA_CHECKLIST) if behaviour or numbers changed. Set the card `Status: done` and update its row in `docs/MILESTONES.md`.
8. Commit with Conventional Commits and `Task: $ARGUMENTS` in the body.
9. Report: summary, test counts and timings, any deviation from the card and why, open questions.
