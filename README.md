# SlingBot — Bounce to Orbit (working title)

> **Status: pre-development.** This repo holds the design, rules and plan only — no game source yet.
> 상태: **개발 전 단계.** 기획·규칙·작업 계획만 있고 게임 코드는 아직 없습니다.

## 한국어
CrazyGames용 HTML5 런치 & 업그레이드 물리 액션 게임입니다. 고무 시험 로봇을 슬링 캐논으로 쏘아 올리고,
슬램(탭)·글라이드(홀드)로 가속해 4개의 Test Barrier를 부수고 우주 궤도까지 날아갑니다.
TypeScript + Vite + Canvas 2D + Web Audio + CrazyGames HTML5 SDK v3.

이 저장소는 **AI 코딩 에이전트(Claude Code, Codex, Copilot 등)가 바로 개발을 시작할 수 있게** 준비되어 있습니다.

### 에이전트로 시작하기
1. 먼저 `docs/PRD_ANALYSIS.md` §8의 **미결 질문(O1~O9)** 에 답하세요. 특히 O1(게임 이름 — Poki에 동명 "Slingbot" 존재), O2(시그니처 메카닉), O3(언어). 답이 없으면 문서의 기본값으로 진행합니다.
2. 에이전트에게: "`AGENTS.md`를 읽고 `docs/MILESTONES.md`의 첫 todo 태스크(T01)부터 진행해." 
   - Claude Code: `/implement-task T01` 또는 `/implement-milestone M0` (`.claude/commands/`)
   - 그 외 에이전트: `AGENTS.md` → 태스크 카드 순서대로
3. 마일스톤마다 `npm test`, (M4부터) `npm run test:e2e`, (M5부터) `npm run balance` 결과를 확인하세요.
4. 출시 전 `/qa-pass` → `/release`. CrazyGames 업로드와 포털 설정은 직접 하셔야 합니다(`docs/QA_CHECKLIST.md` §C).

## English
An HTML5 launch-and-upgrade physics action game for CrazyGames: sling a rubber test robot into the sky,
slam (tap) and glide (hold) to keep speed, smash four Test Barriers and bounce all the way to orbit.
Stack: TypeScript, Vite, Canvas 2D, Web Audio, CrazyGames HTML5 SDK v3 — zero runtime dependencies.

### Start with an agent
1. Answer the open questions in `docs/PRD_ANALYSIS.md` §8 (O1 name, O2 signature mechanic, O3 languages, …). Defaults apply otherwise.
2. Tell your agent: *"Read AGENTS.md, then implement the first `todo` task in docs/MILESTONES.md (T01)."*
   Claude Code users can run `/implement-task T01` or `/implement-milestone M0`.
3. Each task card has acceptance criteria and tests; a task is done only when they pass (AGENTS.md §8).

## Doc map
| File | What it is |
|---|---|
| `AGENTS.md` | **Canonical rules for every coding agent**: stack, architecture rules, coding standards, budgets, CrazyGames rules, testing, Definition of Done, forbidden things, commit conventions |
| `CLAUDE.md` | Claude Code entry (imports AGENTS.md + workflow notes) |
| `.github/copilot-instructions.md` | Short version for GitHub Copilot |
| `.claude/commands/` | Reusable prompts: implement-task, implement-milestone, balance-check, qa-pass, release |
| `docs/PRD.md` | Original PRD v1.0 (verbatim, never edited) |
| `docs/PRD_ANALYSIS.md` | 분석(한국어): strengths, contradictions, risks (originality, ads, scope, determinism, perf, PEGI), numbers to balance, proposals, open questions |
| `docs/PRD_v1.1.md` | Improved PRD (Korean) with every change marked `【v1.1 변경/추가】` |
| `docs/ARCHITECTURE.md` | Module layout, tick data flow, state machines, save schema, SDK adapter contract |
| `docs/DATA_SCHEMAS.md` | TypeScript interfaces for all content data + validation rules |
| `docs/BALANCE.md` | Every number: physics, barriers, payout, upgrade costs, targets, launch-sim bot method |
| `docs/MILESTONES.md` + `docs/tasks/` | M0–M6 plan as agent-sized task cards (goal, inputs, deliverables, acceptance, tests) |
| `docs/TEST_PLAN.md` | Node sim suite, determinism matrix, e2e list (E00–E24), balance, release checks |
| `docs/QA_CHECKLIST.md` | CrazyGames QA items with sources, status and evidence columns |
| `docs/STORE_ASSETS_PLAN.md` | Covers, preview videos (storyboard + deterministic recording), listing |
| `docs/adr/` | Architecture/owner decision records |

## Planned commands (created by task T01 — they do not exist yet)
`npm run dev` · `npm run typecheck` · `npm test` · `npm run balance` · `npm run build` · `npm run test:e2e` · `npm run release` · `npm run covers` · `npm run preview_video`
