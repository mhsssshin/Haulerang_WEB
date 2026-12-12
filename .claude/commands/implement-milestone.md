---
description: Work through the remaining tasks of a milestone in order (usage: /implement-milestone M2)
---
Implement milestone **$ARGUMENTS**.

1. Open `docs/MILESTONES.md`, find the $ARGUMENTS section and its exit criteria.
2. For each task row with status `todo` (in table order, respecting `Depends on`), run the full `/implement-task <ID>` procedure from `.claude/commands/implement-task.md`. One task = one commit (or a few logical commits). Do not mix tasks in one commit.
3. Skip `T09b` unless `docs/PRD_v1.1.md` / an ADR records that the owner chose O2 = Re-Sling; if not chosen, set it to `wontdo` with a one-line reason.
4. After the last task, verify the milestone exit criteria explicitly (run the commands, attach numbers/screenshot paths) and update the milestone section with a short "Exit check" note.
5. If any task fails its acceptance criteria after a reasonable attempt, stop, leave the card `doing` with a "Blocked:" note, and report instead of continuing.
