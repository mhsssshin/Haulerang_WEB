---
description: Run the full CrazyGames QA pass and update docs/QA_CHECKLIST.md with evidence
---
1. Re-fetch these pages and note any requirement that changed since 2026-12-12 (say so if a page can't be fetched): requirements/ads, requirements/technical, requirements/gameplay, requirements/quality, requirements/game-covers, sdk/video-ads, sdk/game, sdk/data, resources/basic-launch-metrics (all under https://docs.crazygames.com/).
2. `npm run typecheck && npm test && npm run balance && npm run build && npm run release`.
3. `npm run test:e2e` in chunks (`ONLY='^E0'`, `ONLY='^E1'`, `ONLY='^E2'`), collect `tests/e2e-report.json`.
4. Review screenshots in `docs/screens/` at every QA size for overlap, clipping, readability at DPR 1 (numbers ≥ 24 px, body ≥ 18 px), haul-stack legibility, arrival ghost visibility, PEGI-12 content.
5. Update every row of `docs/QA_CHECKLIST.md`: Status (✅/👁/⏳/❌) and Evidence (test ids, screenshot paths, numbers). Fill section D with soak and bot numbers.
6. Report ❌ rows first with the failing evidence and a proposed fix. Never mark ✅ anything you did not run.
