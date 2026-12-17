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

Owner decisions on the PRD open questions (D1–D7 in `docs/PRD_v2.md` §17) are also recorded here as ADRs
(e.g. `0002-d2-fetch-recovery-rate.md`) and then folded into `docs/PRD_v2.md`.

## Index
- [0001 — Pivot from SlingBot (v1) to Haulerang (v2)](0001-v2-boomerang-pivot.md) — accepted, 2026-12-12
- [0002 — Painted raster art, baked offline and inlined](0002-painted-raster-art.md) — accepted, 2026-12-17
- [0003 — Boot screen, async SDK tag and bundled fonts](0003-boot-screen-and-bundled-fonts.md) — accepted, 2026-12-17
