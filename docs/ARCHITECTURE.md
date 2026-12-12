# Architecture

Interfaces and pseudocode only — no implementation lives in this repo yet. Types referenced here are
defined in `docs/DATA_SCHEMAS.md`; numbers in `docs/BALANCE.md`.

## 1. Module layout (target)

```text
index.html                      SDK v3 <script> first in <head>; #stage canvas; DOM layer for HUD buttons/modals
vite.config.ts                  base './', outDir dist, assetsInlineLimit 0, target es2019
src/
  main.ts                       boot: loadingStart → SDK.init → Save.load → Locale → Engine.start → loadingStop
  config.ts                     GAME_ID, SAVE_KEY, FIXED_DT, MAX_FRAME_DT, HOLD_TICKS, PX_PER_M, feature flags (reSling, locales)
  core/
    Engine.ts                   RAF loop, fixed-step accumulator, tick-rate scale (slow-mo), interpolation alpha
    Stage.ts                    16:9 letterbox, ResizeObserver + visualViewport + DPR checks, backing-store cap, safe area
    InputManager.ts             pointer/keyboard/touch → InputEvent queue (tick-stamped at consumption)
    AudioManager.ts             Web Audio synth SFX, master gain, mute sources (sdk, user, ad), iOS resume
    SaveManager.ts              load/migrate/sanitize/save via StorageBackend (SDK.data | localStorage | memory)
    rng.ts                      mulberry32, hash32 (pure; also used by sim)
  sdk/
    CrazyGamesAdapter.ts        the only module touching window.CrazyGames (contract §6)
    AdFlow.ts                   spinner/freeze/mute choreography around adapter.requestAd
  game/
    sim/                        PURE — runs in Node; no DOM/SDK/time/Math.random
      types.ts                  SimState, BotState, WorldObject, FlightResult, TickInput
      FlightPhysics.ts          integrate(), groundContact(), slam(), glide(), rocket(), caps
      Launcher.ts               gauge phase from tick, launch velocity from upgrades + PERFECT
      ChunkSpawner.ts           chunkContent(seed, chunkIndex, levels) → ObjectSpawn[]; pool bookkeeping
      Collisions.ts             circle-vs-object tests, barrier check, combo window
      Flight.ts                 createFlight(seed, loadout) / stepFlight(state, input) / isOver(state)
      ReSling.ts                (only if owner picks O2 = Re-Sling) anchor latch/pendulum/release
    meta/
      Economy.ts                payout(result, levels), upgradeCost(id, lv), dynamic prices
      Progress.ts               unlocks, skins, barrier firsts, completion %, milestones
      Missions.ts               mission pool, progress from FlightResult/events, rotation (seeded by day)
      Daily.ts                  daily crate (UTC day key), streak display
      AdRules.ts                pure ad-gating rules (midgame allowed?, 2× frequency, SECOND WIND eligibility/cooldown)
    data/                       typed constants (DATA_SCHEMAS.md)
      biomes.ts objects.ts upgrades.ts skins.ts missions.ts tuning.ts locales.ts
    Game.ts                     app state machine (§3), wires sim ↔ render ↔ UI ↔ SDK ↔ save
  render/
    SkyRenderer.ts              parallax per biome, ground, objects, barrier, PB flag, orbit curve
    BotRenderer.ts              squash & stretch, skins, glider, rocket flame
    Camera.ts                   follow + dynamic zoom 1.0→0.55, look-ahead, shake (render-only)
    Fx.ts                       particles (pooled ≤300), speed lines, shockwave, debris
    Hud.ts                      distance, next-barrier bar, speed km/h, slam slots, bolts, rockets, altitude arrow
  ui/
    Overlay.ts                  DOM modal host, focus/keyboard nav, equal-size button rows
    Settlement.ts Garage.ts Pause.ts DailyCrate.ts Missions.ts Toasts.ts Spinner.ts
  testing/
    hooks.ts                    window.__sb (only with ?test=1): state, step(n), setSeed, sdk.calls, forceAd…
tests/
  sim_entry.ts run_sim_tests.mjs      node suite (determinism, physics, spawner, economy, save, purity)
  balance_entry.ts balance.mjs bots/  launch-sim bots + report
  e2e.mjs serve.mjs                   Playwright vs dist/
scripts/
  zip_release.mjs make_covers.mjs cover_entry.ts record_preview.mjs encode_preview.sh
```

Dependency direction (enforced by review + purity test):
`data` ← `sim` ← `meta` ← `Game` → `render`, `ui`, `core`, `sdk`. `sim` imports only `data`, `config`, `core/rng`.

## 2. Frame / tick data flow

```text
RAF(now)
  frameDt = min(now - last, MAX_FRAME_DT)
  acc += frameDt * tickRateScale          // slow-mo: 0.25 during barrier break; 0 while paused/ad
  while acc >= FIXED_DT:
      input = InputManager.drainForTick(tickIndex)   // events → TickInput (pressed, released, heldTicks, rocket)
      events = Flight.step(simState, input)          // pure; returns SimEvent[] (bounce, pop, ring, barrierBreak…)
      Game.onSimEvents(events)                       // audio, fx, missions progress, happytime rules
      acc -= FIXED_DT; tickIndex++
  alpha = acc / FIXED_DT
  Render.draw(simState, prevSimState, alpha, camera)
```

- `TickInput` is the only way the player affects the sim. A recorded `TickInput[]` + `flightSeed` +
  `Loadout` reproduces a flight exactly (used by determinism tests, balance bots, preview recording).
- `InputManager` attributes a press to the tick in which it is drained; tap/hold resolution:

```text
on press: pressTick = t; holdState = PENDING
each tick while PENDING: if t - pressTick >= HOLD_TICKS → holdState = GLIDING (emit glideStart)
on release: if PENDING → emit tap (slam) ; if GLIDING → emit glideEnd
(Re-Sling, if enabled: at the moment PENDING→GLIDING, if an anchor is within range → LATCHED instead)
```

## 3. State machines

### 3.1 App (Game.ts)
```text
BOOT ──► LAUNCHER ──launch──► FLIGHT ──over──► SETTLEMENT ──launch again──► LAUNCHER
            ▲  │                 │  ▲                │  ▲   └─garage──► GARAGE ──back/launch──► LAUNCHER
            │  └─garage─► GARAGE  │  └─resume─ PAUSED  │  └ SECOND WIND (rewarded/bolts) ──► FLIGHT (continued)
            └────────────────────┘                    └─ daily crate / missions panels (modal, no state change)
Any state ──ad requested──► AD_BLOCKING (spinner) ──adFinished/adError──► previous state
```
| State | gameplay event | Sim | Ads allowed |
|---|---|---|---|
| LAUNCHER | start | gauge ticking | none |
| FLIGHT | start | running | none |
| PAUSED | stop | frozen | none |
| SETTLEMENT | stop | frozen | midgame on enter (rules), rewarded 2×, SECOND WIND |
| GARAGE | stop | frozen | rewarded SUPER ROCKET, daily 2× |
| AD_BLOCKING | stop | frozen | — |

Rule: the adapter's `setPlaying(bool)` is idempotent; `Game` calls it on every state entry.

### 3.2 Flight phases (sim)
```text
GAUGE ─(launch input)─► AIRBORNE ⇄ GROUND_ROLL
AIRBORNE: sub-modes {free, slamming, gliding, rocketing, latched(ReSling)}
  slamming: vy = max(vy, SLAM_DIVE_VY); ends on contact (bounce with slam restitution) or object hit
  gliding:  gravity × glideMul; thermals apply; ends on release or contact
  rocketing: 72 ticks of +ROCKET_VX; can overlap free/gliding
BARRIER check at x crossing barrier.xPx: vx >= threshold → BREAK (event, slow-mo) else BOUNCED → OVER(reason='barrier')
OVER when: ground contact && |vx| < 15 for 30 ticks | barrier fail | tick >= 7200 (120 s)
```

### 3.3 Ad flow (AdFlow.ts)
```text
IDLE → REQUESTED (spinner on, input blocked, sim frozen, gameplayStop)
REQUESTED → PLAYING on adStarted (audio muted by 'ad' source)
REQUESTED|PLAYING → DONE(ok=true) on adFinished → grant reward (rewarded only), toast
REQUESTED|PLAYING → DONE(ok=false, code) on adError | 60 s guard
  code ∈ {adsDisabled, adblock} → adsUnavailableForSession = true (rewarded buttons disabled + note)
  code ∈ {unfilled, other, timeout} → toast "Ad unavailable — try again later"
  code = adCooldown (midgame) → silently continue
DONE → IDLE (spinner off, unmute 'ad', restore previous state)
```

## 4. Save schema (key `SAVE_KEY` = `slingbot_save_v1`, JSON, schema `v: 1`)
```ts
interface SaveV1 {
  v: 1;
  bolts: number;                       // integer ≥ 0
  bestDistanceM: number;               // ≥ 0
  bestBiome: 1|2|3|4|5;
  barriersBroken: [boolean, boolean, boolean, boolean];   // first-break flags (drive happytime + completion %)
  orbitReached: boolean;
  upgrades: Record<UpgradeId, number>; // clamped 0..maxLevel
  skins: { owned: SkinId[]; equipped: SkinId };
  rockets: number;                     // consumable, 0..9
  flights: number;                     // total flights (drives ad gating, hint gating)
  hintsSeen: HintId[];
  missions: { active: MissionState[]; completedIds: MissionId[]; rerollDay?: string };
  daily: { lastClaimDay: string | null; streak: number };   // 'YYYY-MM-DD' UTC
  settings: { muted: boolean; locale: 'auto' | LocaleId };
  stats: { perfectLaunches: number; slams: number; ringsTotal: number; glideMTotal: number };
}
```
- `load()`: read → `JSON.parse` in try → `migrate(raw)` (unknown/older `v` → current) → `sanitize()` (types, clamps, unknown ids dropped) → defaults for missing fields. Corrupt → defaults (never throw to the player).
- `save()`: debounced 300 ms in-game (the SDK debounces 1 s itself), immediate on settlement confirm / purchase / unload-ish events (`visibilitychange` hidden).
- Backend selection: adapter environment `crazygames` | `local` → `SDK.data`; else `localStorage`; if both fail → in-memory (game still playable).
- Size guard: `JSON.stringify(save).length ≤ 16384` (assert in tests).

## 5. Rendering & layout
- Logical canvas 1280×720; backing store = CSS size × min(DPR, cap) — cap so backing ≤ 2560×1440.
- World→screen: camera center follows bot with look-ahead `vx × 0.25 s`, zoom `lerp(1.0, 0.55, clamp(speedNorm·0.6 + altNorm·0.4))` smoothed.
- DOM overlay for modals/buttons (crisp text at DPR 1, equal-size button rows via shared CSS class). Canvas HUD for distance/speed bars (fonts ≥ 24 px for numbers *on screen*, measured at 821×462).
- Offscreen caches (parallax layers, bot skins) rebuilt on `contextlost`/resize/visibility.

## 6. CrazyGames SDK adapter contract
```ts
type AdType = 'midgame' | 'rewarded';
type AdErrorCode = 'adsDisabled' | 'unfilled' | 'adblock' | 'adCooldown' | 'other' | 'timeout' | 'busy';
type SdkEnv = 'crazygames' | 'local' | 'disabled' | 'stub';

interface CrazyGamesAdapter {
  init(): Promise<void>;                 // race SDK.init() vs 9 s; env crazygames|local → real, else stub; ?nosdk → stub
  readonly env: SdkEnv;
  readonly calls: readonly string[];     // call log for tests/QA (init:env, loadingStart, gameplayStart, requestAd:rewarded, adStarted…)

  // game module
  loadingStart(): void; loadingStop(): void;
  setPlaying(on: boolean): void;         // idempotent wrapper over gameplayStart/Stop
  happytime(reason: 'barrier1'|'barrier2'|'barrier3'|'barrier4'|'orbit'): void;  // adapter refuses other reasons
  reportCompletion(pct: 20|40|60|80|100): void;   // reportGameCompletedPercentage, monotonic
  setContext(ctx: Record<string, string|number>): void; clearContext(): void;
  readonly muteAudio: boolean;           // SDK setting
  onSettingsChange(fn: (s: { muteAudio: boolean }) => void): void;

  // user module
  readonly locale: string;               // systemInfo.locale || navigator.language || 'en'
  readonly deviceType: 'desktop'|'tablet'|'mobile';

  // ads
  readonly adsUnavailable: boolean;      // true after adsDisabled/adblock or hasAdblock()
  requestAd(type: AdType, hooks: { onStart?(): void; done(ok: boolean, code?: AdErrorCode): void }): void;
    // done() exactly once; ok=true only on adFinished; always passes adError to the SDK; 60 s guard

  // data module (via SaveManager's StorageBackend)
  storage(): { getItem(k: string): string|null; setItem(k: string, v: string): void; removeItem(k: string): void };
}
```
Stub behaviour (dev/QA flags): `?nosdk=1` stub with working fake ads (1.4 s; `?adfast=1` 0.4 s);
`?adfail=1` → `unfilled`; `?adblock=1` → `hasAdblock()` true + `adblock`; `?adsdisabled=1` → `adsDisabled`;
`?muteAudio=true` → setting; `?device=mobile|tablet|desktop` → systemInfo.device.type (stub only). Real SDK on `localhost` runs in `local` mode (demo ads, Data module always on).

## 7. Event → side-effect table (Game.onSimEvents)
| SimEvent | Audio | FX | Meta |
|---|---|---|---|
| launch{perfect} | cannon (+shock) | shockwave | stats.perfectLaunches |
| bounce{surface, slam} | boing pitch by speed | squash, dust | combo reset if plain ground |
| pop / ring / pad / capsule | pop / chime / boing / crate | particles, +bolts text | combo++, mission progress |
| barrierBreak{n} | shatter | slow-mo 0.35 s @0.25, debris | first? → happytime + completion |
| barrierFail{need, had} | thud | camera shake | settlement feedback |
| pbPassed | fanfare | NEW RECORD banner | (no happytime) |
| orbit | choir sweep | slow-mo, stars | first? → happytime + 100% |
| over{reason} | — | — | build FlightResult → settlement |
