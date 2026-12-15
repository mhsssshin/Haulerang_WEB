# Milestones — Haulerang

Ordered plan. Each milestone ends in a working, committed build. Task cards live in `docs/tasks/`; an agent takes the first `todo` card whose dependencies are `done`.
Status values: `todo` · `doing` · `done`.

> Before M0: the owner may answer the open decisions in `docs/PRD_v2.md` §17 (D1 name, D2 Fetch rate, D3 languages, D4 art). Defaults apply otherwise; they stay cheap to change until M3 (name/save key/locales) and T14 (Fetch).

## M0 — Scaffold & platform plumbing
**Exit criteria:** Clean clone builds, tests run, SDK adapter + save layer exist.

| Task | Title | Depends on | Status |
|---|---|---|---|
| [T01](tasks/T01-project-scaffold-tooling-and-test-harness.md) | Project scaffold, tooling and test harness | — | done |
| [T02](tasks/T02-crazygames-adapter-real-stub-and-savemanager.md) | CrazyGames adapter (real + stub) and SaveManager | T01 | done |

## M1 — Deterministic throw & catch core (playable slice)
**Exit criteria:** One click → throw, stretch, return, catch; determinism matrix green at 30–240 Hz; safe-throw sweep passes.

| Task | Title | Depends on | Status |
|---|---|---|---|
| [T03](tasks/T03-engine-stage-and-tick-quantised-input.md) | Engine, stage and tick-quantised input | T01 | done |
| [T04](tasks/T04-sim-wind-up-throw-and-outbound-flight-pull-stretch-spin-stall.md) | Sim: wind-up, throw and outbound flight (pull, stretch, spin, stall) | T03 | done |
| [T05](tasks/T05-sim-return-glide-line-and-sag-catch-judge-miss-rules-and-the-determini.md) | Sim: return, glide line and sag, catch judge, miss rules — and the determinism suite | T04 | done |
| [T06](tasks/T06-vertical-slice-renderer-and-hud.md) | Vertical slice renderer and HUD | T05 | done |

## M2 — World: objects, biomes, relics, juice, audio
**Exit criteria:** All 5 biomes + Jet Stream, relic gates, misty zones, haul stack visuals, full FX and SFX; still deterministic.

| Task | Title | Depends on | Status |
|---|---|---|---|
| [T07](tasks/T07-seeded-chunk-spawner-objects-pickup-and-haul-mass.md) | Seeded chunk spawner, objects, pickup and haul mass | T05 | done |
| [T08](tasks/T08-biomes-relic-gates-misty-zones-pb-flag-and-wind-of-the-day.md) | Biomes, relic gates, misty zones, PB flag and wind of the day | T07 | done |
| [T09](tasks/T09-render-polish-haul-stack-biome-art-trails-fx-and-camera.md) | Render polish: haul stack, biome art, trails, FX and camera | T08 | done |
| [T10](tasks/T10-procedural-audio-and-mute-model.md) | Procedural audio and mute model | T06 | done |

## M3 — Meta: economy, Run Summary, Workshop, save, locales, mobile
**Exit criteria:** The full loop READY → THROW → CATCH/MISS → SUMMARY → WORKSHOP persists across reloads on desktop and mobile layouts.

| Task | Title | Depends on | Status |
|---|---|---|---|
| [T11](tasks/T11-economy-bank-on-catch-streak-runs-and-the-run-summary.md) | Economy: bank-on-catch, streak, runs and the Run Summary | T08 | done |
| [T12](tasks/T12-workshop-upgrades-boomerang-models-and-trails.md) | Workshop: upgrades, boomerang models and trails | T11 | done |
| [T13](tasks/T13-save-integration-locales-pause-settings-mobile-layout.md) | Save integration, locales, pause/settings, mobile layout | T12 | done |

## M4 — CrazyGames SDK, ads & QA hardening
**Exit criteria:** Every ad/QA rule enforced and proven by e2e; screenshots at all QA sizes.

| Task | Title | Depends on | Status |
|---|---|---|---|
| [T14](tasks/T14-ads-sdk-events-and-qa-safety-rules.md) | Ads, SDK events and QA safety rules | T13 | done |
| [T15](tasks/T15-e2e-suite-completion-and-responsive-screenshots.md) | E2E suite completion and responsive screenshots | T14 | done |

## M5 — Retention & balance
**Exit criteria:** Daily basket, orders, wind of the day; bots hit every BALANCE §7 target.

| Task | Title | Depends on | Status |
|---|---|---|---|
| [T16](tasks/T16-retention-daily-basket-orders-wind-of-day-ui-contextual-hints.md) | Retention: daily basket, orders, wind-of-day UI, contextual hints | T14 | done |
| [T17](tasks/T17-balance-bots-and-tuning.md) | Balance bots and tuning | T16 | in progress (11/19, see BALANCE §7a) |

## M6 — Release & store assets
**Exit criteria:** Upload-ready zip, covers, videos, listing, QA evidence.

| Task | Title | Depends on | Status |
|---|---|---|---|
| [T18](tasks/T18-release-build-performance-soak-qa-evidence.md) | Release build, performance soak, QA evidence | T15, T17 | todo |
| [T19](tasks/T19-store-assets-covers-preview-videos-listing.md) | Store assets: covers, preview videos, listing | T18 | todo |

## Critical path
T01 → T03 → T04 → T05 → T07 → T08 → T11 → T12 → T13 → T14 → T16 → T17 → T18 → T19. T02, T06, T09, T10, T15 can run in parallel once their dependencies are done (separate branches; they touch different modules).

## What changed from the v1 plan
| v1 (SlingBot) | v2 (Haulerang) |
|---|---|
| T04–T05 launcher gauge, slam/glide/rocket | T04–T05 wind-up, outbound pull/stretch/spin/stall, glide line + sag, ticks-to-hand catch |
| T07 six bounce objects + combo | T07 haul objects with mass, helpers, hazards on both legs |
| T08 speed barriers + ORBIT | T08 relic gates + misty zones + wind of the day |
| T09b Re-Sling (optional) | removed — the signature mechanics are core (PRD §1.3) |
| T11 payout + settlement | T11 bank-on-catch, streak, Run Summary with cause line |
| T16 crate + missions | T16 basket + orders + wind-of-day UI |
