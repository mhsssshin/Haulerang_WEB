# CLAUDE.md

**Read `AGENTS.md` first — it is the canonical rule set for this repo and applies to Claude Code in full.**
This file only adds Claude-specific workflow notes.

@AGENTS.md

## Workflow for Claude Code
1. Pick the next task with status `todo` in `docs/MILESTONES.md` (tasks are ordered; respect `Depends on`).
2. Read the task card in `docs/tasks/`, then the doc sections it lists under *Inputs*.
3. Plan in a short checklist, write tests first where the card lists them, then implement.
4. Run `npm run typecheck && npm test` (and `npm run test:e2e` / `npm run balance` when they exist and the task touches them).
5. Update docs named in the card, set the card's `Status:` to `done`, commit with Conventional Commits + `Task: Txx`.
6. Report: what changed, test results (numbers), anything left open — never claim a check passed without running it.

## Slash commands (in `.claude/commands/`)
- `/implement-milestone M2` — work through the remaining tasks of a milestone in order.
- `/implement-task T07` — one task card end to end.
- `/balance-check` — run the launch-sim bots and compare against `docs/BALANCE.md`.
- `/qa-pass` — run the full QA checklist and update its status column with evidence.
- `/release` — build, zip, verify limits, refresh covers/videos and the listing.

## Things Claude tends to get wrong here
- Using `performance.now()`/ms for tap-vs-hold: use tick counts (`HOLD_TICKS`).
- Spawning objects relative to the camera: spawn relative to the bot's world X.
- Muting on `requestAd`: mute on `adStarted` only.
- Calling `happytime()` on every new record: only first barrier breaks and first ORBIT.
- Binding `Escape` for pause: forbidden on CrazyGames.
- Long-running commands: the sandbox may cap a command at ~2 minutes; split e2e with `ONLY=`.
