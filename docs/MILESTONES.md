# Milestones

Ordered plan. Each milestone ends in a working, committed build. Task cards live in `docs/tasks/`; an agent takes the first `todo` card whose dependencies are `done`.
Status values: `todo` · `doing` · `done` · `wontdo` (only T09b may be `wontdo`, depending on owner decision O2).

> Before M0: the owner should answer the open questions in `docs/PRD_ANALYSIS.md` §8 (at least O1 name, O2 signature mechanic, O3 languages). Defaults are used if not answered; they are cheap to change until M3 (name/save key) and M2 (O2).

## M0 — Scaffold & platform plumbing
**Exit criteria:** Clean clone builds, tests run, SDK adapter + save layer exist.

| Task | Title | Depends on | Status |
|---|---|---|---|
| [T01](tasks/T01-project-scaffold-tooling-and-test-harness.md) | Project scaffold, tooling and test harness | — | todo |
| [T02](tasks/T02-crazygames-adapter-real-stub-and-savemanager.md) | CrazyGames adapter (real + stub) and SaveManager | T01 | todo |

## M1 — Deterministic launch & bounce core (playable slice)
**Exit criteria:** One click → a flight you can slam/glide in; determinism matrix green at 30–240 Hz.

| Task | Title | Depends on | Status |
|---|---|---|---|
| [T03](tasks/T03-engine-stage-and-tick-quantised-input.md) | Engine, stage and tick-quantised input | T01 | todo |
| [T04](tasks/T04-sim-launcher-gauge-and-ballistic-flight.md) | Sim: launcher gauge and ballistic flight | T03 | todo |
| [T05](tasks/T05-sim-slam-glide-rocket-caps-and-the-determinism-suite.md) | Sim: slam, glide, rocket, caps — and the determinism suite | T04 | todo |
| [T06](tasks/T06-vertical-slice-renderer-and-hud.md) | Vertical slice renderer and HUD | T05 | todo |

## M2 — World: objects, biomes, barriers, juice, audio
**Exit criteria:** All 5 biomes, 4 barriers, 6 objects, full juice and SFX; still deterministic.

| Task | Title | Depends on | Status |
|---|---|---|---|
| [T07](tasks/T07-seeded-chunk-spawner-six-objects-collisions-combo.md) | Seeded chunk spawner, six objects, collisions, combo | T05 | todo |
| [T08](tasks/T08-biomes-test-barriers-pb-flag-orbit.md) | Biomes, Test Barriers, PB flag, ORBIT | T07 | todo |
| [T09](tasks/T09-render-polish-parallax-fx-speed-lines-altitude-arrow.md) | Render polish: parallax, FX, speed lines, altitude arrow | T08 | todo |
| [T09b](tasks/T09b-only-if-owner-chooses-o2-re-sling-sling-anchors.md) | (Only if owner chooses O2 = Re-Sling) Sling anchors | T08 | todo |
| [T10](tasks/T10-procedural-audio-and-mute-model.md) | Procedural audio and mute model | T06 | todo |

## M3 — Meta: settlement, garage, save, locales, mobile
**Exit criteria:** The full loop LAUNCH → FLIGHT → SETTLEMENT → GARAGE persists across reloads on desktop and mobile layouts.

| Task | Title | Depends on | Status |
|---|---|---|---|
| [T11](tasks/T11-economy-and-settlement-screen.md) | Economy and settlement screen | T08 | todo |
| [T12](tasks/T12-garage-upgrades-and-skins.md) | Garage: upgrades and skins | T11 | todo |
| [T13](tasks/T13-save-integration-locales-pause-settings-mobile-layout.md) | Save integration, locales, pause/settings, mobile layout | T12 | todo |

## M4 — CrazyGames SDK, ads & QA hardening
**Exit criteria:** Every ad/QA rule enforced and proven by e2e; screenshots at all QA sizes.

| Task | Title | Depends on | Status |
|---|---|---|---|
| [T14](tasks/T14-ads-sdk-events-and-qa-safety-rules.md) | Ads, SDK events and QA safety rules | T13 | todo |
| [T15](tasks/T15-e2e-suite-completion-and-responsive-screenshots.md) | E2E suite completion and responsive screenshots | T14 | todo |

## M5 — Retention & balance
**Exit criteria:** Daily crate + missions; bots hit every BALANCE target.

| Task | Title | Depends on | Status |
|---|---|---|---|
| [T16](tasks/T16-retention-daily-crate-missions-contextual-hints.md) | Retention: daily crate, missions, contextual hints | T14 | todo |
| [T17](tasks/T17-launch-sim-balance-bots-and-tuning.md) | Launch-sim balance bots and tuning | T16 | todo |

## M6 — Release & store assets
**Exit criteria:** Upload-ready zip, covers, videos, listing, QA evidence.

| Task | Title | Depends on | Status |
|---|---|---|---|
| [T18](tasks/T18-release-build-performance-soak-qa-evidence.md) | Release build, performance soak, QA evidence | T15, T17 | todo |
| [T19](tasks/T19-store-assets-covers-preview-videos-listing.md) | Store assets: covers, preview videos, listing | T18 | todo |

## Critical path
T01 → T03 → T04 → T05 → T07 → T08 → T11 → T12 → T13 → T14 → T16 → T17 → T18 → T19. T02, T06, T09, T10, T15 can run in parallel with the path once their dependencies are done (separate branches; they touch different modules).

## Mapping to the original PRD milestones
| PRD v1.0 | v1.1 |
|---|---|
| M1 Launch & Bounce Core | M0 + M1 (+ squash/stretch in T06) |
| M2 5 Biomes & Gate Smash | M2 |
| M3 Garage Meta & Skins | M3 |
| M4 SDK v3 & QA Hardening | M4 + M6 (zip in T18) |
| — | M5 Retention & balance (new) |
| — | M6 Store assets (new) |
