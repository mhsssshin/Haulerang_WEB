# Haulerang

> **Status: M6 done (T01–T19), balance 19/19.** Full game with ads/SDK, daily basket and orders, balance bots, release
> zip + single-file build, covers, preview videos and listing (`store_assets/`). Open: real-device pass, owner review of the T17 design defaults (BALANCE §7a).
> 상태: **M6 완료(T01–T19), 밸런스 19/19.** 광고·SDK·데일리·주문·밸런스 봇·릴리스(단일 HTML 포함)·커버·프리뷰 영상·리스팅까지 완료. 남은 것: 실기기 점검, T17에서 정한 기획 기본값 오너 검토(BALANCE §7a).

## 한국어
CrazyGames용 HTML5 부메랑 런치 & 업그레이드 게임입니다. 부메랑을 멀리 던지면 과일과 보물이 날에 꽂혀 쌓입니다.
하지만 **돌아올 때 잡아야만** 은행에 들어가고, 많이 실을수록 무거워져 집으로 데려오기 어려워집니다.
나가는 동안 홀드하면 더 멀리 가지만 스핀을 태우고, 연속으로 잡으면 배수가 쌓입니다. 바이옴 끝의 유물을 잡아 와야 다음 땅이 열립니다.
TypeScript + Vite + Canvas 2D + Web Audio + CrazyGames HTML5 SDK v3, 런타임 의존성 0.
던지기가 끝날 때마다 결산창(거리·코인·랭킹 등록, 실패하면 원인과 광고 구제)이 뜨고, 버튼을 눌러야 다음으로 넘어갑니다.

이 저장소는 **AI 코딩 에이전트(Claude Code, Codex, Copilot 등)가 바로 개발을 시작할 수 있게** 준비되어 있습니다.

### 에이전트로 시작하기
1. 먼저 `docs/PRD_v2.md` §17의 **미결 결정(D1~D7)** 을 확인하세요(이름 확정, Fetch 회수율, 언어, 아트 방식 등). 답이 없으면 기본값으로 진행합니다.
2. 에이전트에게: "`AGENTS.md`를 읽고 `docs/MILESTONES.md`의 첫 todo 태스크(T01)부터 진행해."
   - Claude Code: `/implement-task T01` 또는 `/implement-milestone M0` (`.claude/commands/`)
   - 그 외 에이전트: `AGENTS.md` → 태스크 카드 순서대로
3. 마일스톤마다 `npm test`, (M4부터) `npm run test:e2e`, (M5부터) `npm run balance` 결과를 확인하세요.
4. 출시 전 `/qa-pass` → `/release`. CrazyGames 업로드와 포털 설정은 직접 하셔야 합니다(`docs/QA_CHECKLIST.md` §C).

## English
An HTML5 boomerang launch-and-upgrade game for CrazyGames. Throw far and snag fruit and treasure that stack on the
blade — but only what you **catch on the return** is banked, and every extra item makes the trip home harder.
Hold while it flies out to stretch the throw (burning spin), chain catches for a Hot Hand multiplier, and bring back
each land's heavy relic to open the next one.
Stack: TypeScript, Vite, Canvas 2D, Web Audio, CrazyGames HTML5 SDK v3 — zero runtime dependencies.
Every throw ends on a Run Summary (distance, coins, ranking post; on a miss the cause and a rewarded-ad streak save);
it moves on only by its buttons.

### Start with an agent
1. Check the open decisions in `docs/PRD_v2.md` §17 (D1 name, D2 Fetch rate, D3 languages, …). Defaults apply otherwise.
2. Tell your agent: *"Read AGENTS.md, then implement the first `todo` task in docs/MILESTONES.md (T01)."*
   Claude Code users can run `/implement-task T01` or `/implement-milestone M0`.
3. Each task card has acceptance criteria and tests; a task is done only when they pass (AGENTS.md §8).

## Doc map
| File | What it is |
|---|---|
| `AGENTS.md` | **Canonical rules for every coding agent**: stack, architecture rules, standards, budgets, CrazyGames rules, testing, Definition of Done, forbidden things, commits |
| `CLAUDE.md` | Claude Code entry (imports AGENTS.md + workflow notes) |
| `.github/copilot-instructions.md` | Short version for GitHub Copilot |
| `.claude/commands/` | Reusable prompts: implement-task, implement-milestone, balance-check, qa-pass, release |
| `docs/PRD_v2.md` | **Canonical PRD (Korean)**: core loop, controls, deterministic boomerang flight & return model, catch, economy, upgrades, biomes & relics, daily hooks, monetization, SDK, art/audio, PEGI, KPIs, open decisions |
| `docs/ORIGINALITY_REPORT.md` | Survey of boomerang/launch games (CrazyGames, Poki, stores, Steam, itch), overlap levels, the five signature mechanics, name checks |
| `docs/ARCHITECTURE.md` | Module layout, tick data flow, state machines, save schema, SDK adapter contract, event table |
| `docs/DATA_SCHEMAS.md` | TypeScript interfaces for all content data + validation rules |
| `docs/BALANCE.md` | Every number: throw, stat tables, flight constants, objects, biomes, economy, costs, targets, balance-bot method |
| `docs/MILESTONES.md` + `docs/tasks/` | M0–M6 plan as agent-sized task cards T01–T19 (goal, inputs, deliverables, acceptance, tests) |
| `docs/TEST_PLAN.md` | Node sim suite, determinism matrix, catch-judge tables, e2e list (E00–E24), balance, release checks |
| `docs/QA_CHECKLIST.md` | CrazyGames QA items with sources, status and evidence columns |
| `docs/STORE_ASSETS_PLAN.md` | CTR-focused covers, preview videos (storyboard + deterministic recording), listing |
| `docs/adr/` | Architecture/owner decision records (0001: v2 boomerang pivot) |
| `docs/PRD_ANALYSIS.md` | §0-A why v1 was dropped; the rest is the v1 analysis (history) |
| `docs/PRD.md` | Original v1.0 SlingBot PRD (verbatim, never edited, history only) |
| `docs/archive/PRD_v1.1.md` | v1.1 SlingBot PRD (archived) |

## Identifiers
Game ID `haulerang` · title `Haulerang` (only in `src/config.ts`) · save key `haulerang_save_v1` · test hook `window.__hr` · suggested repo name `Haulerang_WEB`.

## Commands (T01)
Setup: Node ≥ 20, `npm install`, `npx playwright install chromium` (or `CHROME=<path to chrome.exe>`).

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server, http://localhost:5173 (`?nosdk=1` stub SDK, `?test=1` test hooks) |
| `npm run typecheck` | `tsc --noEmit` (strict, `noUncheckedIndexedAccess`) |
| `npm test` | Node suite: sim-purity grep + `tests/**/*.test.ts` bundled with esbuild (`ONLY=<regex>`) → `tests/sim-report.json` |
| `npm run build` | typecheck + `vite build` → `dist/` (relative paths) |
| `npm run test:e2e:smoke` | 12 core e2e cases (everyday check); screenshots only of failures |
| `npm run test:e2e` | Full Playwright Chromium suite against `dist/` (`WORKERS=<n>`, default 4; `ONLY=<regex>`, `REPORT=<path>`) → `tests/e2e-report.json`; `SHOTS_ON=1` → `docs/screens/` |
| `npm run release` | build + `scripts/zip_release.mjs` → `release/haulerang-web-v<version>.zip`; fails on absolute paths, external URLs other than the SDK, > 1,500 files, > 20 MB |
| `npm run bench` | sim timing → `tests/bench-report.json` (placeholder loop until T05) |
| `npm run balance` | 5 bots × 50 seeds on the real sim + economy → `tests/balance-report.json`, asserts BALANCE §7 (~70 s) |
| `npm run covers` · `preview_video` · `store:check` | store covers (illustrated key art; Python with `scripts/art/requirements.txt`) and preview videos from the real game (ffmpeg) |
| `npm run art` | repaints `src/assets/*.webp` and `src/render/atlas.ts` (same Python set, ADR 0002); only needed after editing `scripts/art/` |
