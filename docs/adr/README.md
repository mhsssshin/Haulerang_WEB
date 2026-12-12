# Architecture Decision Records

Any change to the fixed stack in `AGENTS.md` §2 (a new dependency, audio files, WebGL, a framework) or to
a rule in `AGENTS.md` needs an ADR here first.

File name: `NNNN-short-title.md` (e.g. `0001-add-howler.md`). Template:

```
# NNNN — Title
- Status: proposed | accepted | superseded by NNNN
- Date: YYYY-MM-DD
## Context
What problem, which constraint (size budget, CrazyGames rule, performance).
## Decision
What we do.
## Consequences
Size/perf impact, tests added, docs updated.
```

Owner decisions on the PRD open questions (O1–O9 in `docs/PRD_ANALYSIS.md` §8) are also recorded here
as ADRs (e.g. `0002-o2-signature-mechanic.md`) and then folded into `docs/PRD_v1.1.md`.
