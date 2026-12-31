# CLAUDE.md

**Read `AGENTS.md` first — it is the canonical rule set for this repo and applies to Claude Code in full.**
This file only adds Claude-specific workflow notes. Game: **Haulerang** (boomerang launch & catch). Design: `docs/PRD_v2.md`.

@AGENTS.md

## Workflow for Claude Code
1. Pick the next task with status `todo` in `docs/MILESTONES.md` (ordered; respect `Depends on`).
2. Read the task card in `docs/tasks/`, then the doc sections it lists under *Inputs*.
3. Plan in a short checklist, write the tests the card lists first, then implement.
4. Run `npm run typecheck && npm test` (and `npm run balance` when the task touches it). e2e, after `npm run release`: daily work = `npm run test:e2e:smoke` + `ONLY=<changed feature> npm run test:e2e`; the full `WORKERS=4 npm run test:e2e` only right before a release or a store review. `SHOTS_ON=1` when a screenshot is the evidence (AGENTS.md §7).
5. Update docs named in the card, set the card's `Status:` to `done`, commit with Conventional Commits + `Task: Txx`.
6. Report: what changed, test results (numbers), anything left open — never claim a check passed without running it.

## Slash commands (in `.claude/commands/`)
- `/implement-milestone M2` — the remaining tasks of a milestone, in order.
- `/implement-task T07` — one task card end to end.
- `/balance-check` — run the bots and compare against `docs/BALANCE.md` §7.
- `/qa-pass` — full QA checklist with evidence.
- `/release` — build, zip, verify limits, refresh covers/videos and the listing.

## Things Claude tends to get wrong here
- Judging the catch by pixel distance or milliseconds: judge by **ticks to hand** (`x / |vx|`) against `goodTicks`/`perfectTicks`.
- Treating a held button after the turn as a catch: catches need a **new press edge** in RETURN.
- Computing the arrival ghost by advancing the real state: use `sim/Predict` on a **clone**.
- Spawning objects around the camera: spawn by the boomerang's world x (chunks of 1,000 px).
- Saving the haul or streak "for safety": they must die with the tab (PRD §7.1, ARCHITECTURE §4).
- Requesting a midgame when the summary offers Fetch, or when opening the Workshop: both forbidden.
- Calling `happytime()` for PBs or PERFECT catches: only first relic retrievals.
- Muting on `requestAd`: mute on `adStarted` only. Binding `Escape`: forbidden.
- Long-running commands: the sandbox may cap a command at ~2 minutes; split e2e with `ONLY=`.
