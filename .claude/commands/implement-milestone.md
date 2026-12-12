---
description: Work through the remaining tasks of a milestone in order (usage: /implement-milestone M2)
---
Implement milestone **$ARGUMENTS** of Haulerang.

1. Open `docs/MILESTONES.md`, find the $ARGUMENTS section and its exit criteria.
2. For each task row with status `todo` (table order, respecting `Depends on`), run the full `/implement-task <ID>` procedure from `.claude/commands/implement-task.md`. One task = one commit (or a few logical commits). Never mix tasks in one commit.
3. If a card depends on an owner decision (`【미결 Dx】` in `docs/PRD_v2.md` §17) that is still open, implement the documented default and keep it switchable in data/config; note it in the report.
4. After the last task, verify the milestone exit criteria explicitly (run the commands, attach numbers / screenshot paths) and add a short "Exit check" note under the milestone in `docs/MILESTONES.md`.
5. If any task fails its acceptance criteria after a reasonable attempt, stop, leave the card `doing` with a "Blocked:" note, and report instead of continuing.
