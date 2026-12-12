# 0001 — Pivot from SlingBot (v1) to Haulerang (v2, boomerang launch & catch)
- Status: accepted
- Date: 2026-12-12

## Context
The v1 concept (rubber robot slung into the sky; slam, glide, speed barriers, orbit) overlapped the core of
Wrecking Launch, Nana to the Moon and Burrito Bison on CrazyGames, and its name collided with Poki's "Slingbot"
(`docs/PRD_ANALYSIS.md` §3.1). CrazyGames screens for uniqueness (quality guidelines) and, since 2026-11-23,
scores Basic Launch on cover CTR as well. The owner approved a redesign: "throw a boomerang far; the reward is
only locked in when you catch it on return — distance + catch skill", keeping the "one more throw" launch &
upgrade loop, the stack and the platform.

## Decision
- Concept: boomerang launch & catch with five signature mechanics — Bank-on-Catch, Stretch & Spin budget,
  Heavy Haul, Hot Hand streak, Relic Fetch gates (`docs/PRD_v2.md` §1.3; survey in `docs/ORIGINALITY_REPORT.md`).
- Name: **Haulerang**; IDs `haulerang`, save key `haulerang_save_v1`; suggested repo name `Haulerang_WEB`
  (the repository rename is done by the owner on GitHub).
- `docs/PRD_v2.md` is canonical. `docs/PRD.md` stays verbatim as history; `docs/PRD_v1.1.md` moved to `docs/archive/`.
- Stack, budgets, CrazyGames rules, determinism approach and test layers are unchanged in spirit; all
  gameplay-specific docs, data schemas, balance and task cards were rewritten.

## Consequences
- v1 task cards (incl. the optional T09b Re-Sling) are removed; new cards T01–T19 follow `docs/MILESTONES.md`.
- New determinism-sensitive pieces: catch judged in ticks to hand; arrival ghost via `Predict` on a cloned state;
  daily systems keyed to an injected UTC day.
- Open owner decisions moved to `docs/PRD_v2.md` §17 (D1–D7).
