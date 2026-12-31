# Architecture — Haulerang

Interfaces and pseudocode only — no implementation lives in this repo yet. Types are in `docs/DATA_SCHEMAS.md`;
numbers in `docs/BALANCE.md`; design in `docs/PRD_v2.md`.

## 1. Module layout (target)

```text
index.html                      SDK v3 <script> first in <head>; #stage canvas; #ui DOM layer for buttons/modals
vite.config.ts                  base './', outDir dist, assetsInlineLimit 0, target es2019, no sourcemaps
src/
  main.ts                       boot: loadingStart → SDK.init → Save.load → Locale → Engine.start → loadingStop
  config.ts                     GAME_ID='haulerang', GAME_TITLE='Haulerang', SAVE_KEY='haulerang_save_v1',
                                FIXED_DT, MAX_FRAME_DT, HOLD_TICKS, PX_PER_M, features {locales, banner:false}
  core/
    Engine.ts                   RAF loop, fixed-step accumulator, render tick-rate scale (catch cam, relic slow-mo, hit-stop), alpha
    Stage.ts                    16:9 letterbox, ResizeObserver + visualViewport + DPR, backing-store cap, safe area
    InputManager.ts             pointer/keyboard/touch → event queue → TickInput at tick boundaries (KeyboardEvent.code); own edges `use` (item slot) and `swap` (next slot / KeyS)
    AudioManager.ts             Web Audio synth, master gain, mute sources {sdk, user, ad}, iOS resume on touchend/click
                                (T10: context created on the first gesture — no autoplay warning; `adMuteHooks` wraps ad
                                hooks so `ad` is on only adStarted→done; voices in `audio/Sfx.ts`; toggle `ui/MuteButton.ts` + KeyM)
    SaveManager.ts              load/save via StorageBackend (SDK.data | localStorage | memory), debounce, size guard
    saveSchema.ts               SaveV1 defaults / migrate / sanitize (pure)
    rng.ts                      mulberry32, hash32 (pure; used by sim)
    dayKey.ts                   UTC 'YYYY-MM-DD' from an injected clock (pure function of a timestamp)
  sdk/
    CrazyGamesAdapter.ts        the only module touching window.CrazyGames (contract §6)
    SdkStub.ts sdkTypes.ts      URL-flag stub (?nosdk …) and the SDK v3 subset both implement
    AdFlow.ts                   spinner / freeze / mute choreography around adapter.requestAd
  game/
    sim/                        PURE — runs in Node; imports only data, config, core/rng
      types.ts                  ThrowState, Phase, TickInput, SimEvent, ThrowResult
      WindUp.ts                 power(tick), perfect?, v0(loadout, p), s0(p)
      Flight.ts                 createThrow(seed, loadout) / stepThrow(state, input): SimEvent[] / isOver
      Horizontal.ts             turnAcc, stretch, drag, wind; spin decay; stall
      GlideLine.ts              arc, sag, yTarget, vertical tracking, gusts
      Catch.ts                  ticksToHand, judgeCatch(state, levels) → perfect|good|whiff, assist
      ChunkSpawner.ts           chunkContent(seed, chunkIndex, ctx) → ObjectSpawn[] ; pool bookkeeping
      Pickup.ts                 circle vs object, haul add (mass × massMul), helper/hazard effects, relic
      Slot.ts                   E13 power slot: reelsFor(seed), matchOf, payOf (WINDUP = 24 ticks of reels when the throw has them)
      Items.ts                  E7 active items: FIFO queue of 3, itemFor(seed, id), useItem, swapItems (Swap: front ↔ next), pickupRadius (magnet / mega)
      Predict.ts                predictArrival(state, levels, maxTicks) on a cloned state (used by render ghost + bots)
    meta/
      Economy.ts                bank(result, ctx), upgradeCost(id, lv), dynamic prices
      Run.ts                    streak, run totals, run end, PB, next relic / next distance marker (B1)
      Goals.ts                  READY goal card (A2): next relic or marker in metres, next Arm Power level in coins
      Progress.ts               relics, biome unlocks, models, completion %, best distance
      Orders.ts                 order pool, daily selection (seeded by day key, gated by stage + a starter before relic 2 — C1), progress reducers
      Daily.ts                  basket, login streak, wind of the day (seeded by day key)
      WindGoal.ts               wind-of-the-day goal (C3): progress per throw, paid once per UTC day
      Codex.ts                  E11 first finds: discover(save, result) — caught haul kinds + retrieved relics, one-off bonus
      AdRules.ts                pure gating: midgame allowed?, Fetch eligible?, Double Run eligible?, cooldowns
    data/                       typed constants (DATA_SCHEMAS.md)
      tuning.ts biomes.ts objects.ts upgrades.ts models.ts trails.ts orders.ts windOfDay.ts economy.ts locales.ts
      milestones.ts (B1 distance markers) dailyStrip.ts (C2 strip gifts)
    Game.ts                     app state machine (§3), wires sim ↔ render ↔ ui ↔ sdk ↔ save
  render/
    Art.ts                      painted art store: decode / install a set, draw atlas sprites (ADR 0002)
    artLite.ts artLiteDeep.ts artFull.ts  WebP data URIs: half size atlas + biomes 1–2 (entry chunk), half size biomes 3–6 and full size (lazy chunks, A3); only main.ts imports them
    atlas.ts                    generated frame table (scripts/art/build.py)
    Coach.ts                    first-throws coach: three steps, power gauge (always on in WINDUP), closing catch ring, "keep it" bubble
    WorldRenderer.ts            baked sky, painted parallax strips per biome, ground, relic post, PB flag, misty overlay
    ThrowerRenderer.ts          Pip as a cut-out rig: body, tail, 4 faces, sleeve + glove; idle/wind-up/throw/catch/whiff/miss poses
    Items.ts ObjectRenderer.ts  pickups and hazards from the atlas
    BoomerangRenderer.ts        spinning V, spin blur by s, wobble by sag, haul stack (≤ 12 + "+N"), trail
    Camera.ts                   follows boomerang out and back, zoom 1.0 → 0.35 by distance or drawn height (E1), keeps hand in frame on return, shake
    (E5) WorldRenderer: space sky once the ground is out of view (baked night + starfield steps, curved Earth, planet, moon)
    (E6 teaser) deep in space a turning black hole with a NEXT? badge (render only: no sim, no balance)
    SlotReels.ts                E13 the 3-reel panel over Pip (blur → thunk stops → gold matches, fades after launch)
    ItemQueueHud.ts             E7 the item queue bottom left (front slot = the touch item button), ItemIcons.ts icons + capsule
    LootHud.ts                  E12 the pocket: haul as icon × count chips + weight bar top right (blade stays clean, load aura)
    PipCam.ts                   E4 Pip's live reaction cam (bottom right, canvas-drawn, 6 moods: fly/boost/combo/heavy/cheer/miss)
    Altitude.ts                 E1 display altitude: altY(x, y) = y + liftPx(x)·clamp(y / hand.y) — a 45° launch, a high swing, a dive home;
                                the sim's glide line is untouched (balance, Predict, determinism), boomerang and loot share the mapping
    Forecast.ts WindStreams.ts  today's wind and the route ahead (badge popover data, footer arrow); soft flowing streams for the sea wind and columns
    Fx.ts                       pooled particles ≤ 300: snag pops, catch ring, coin burst, dropped-haul scatter
    Hud.ts                      distance, haul (grey, locked) vs wallet (gold), spin ring, streak badge, relic bar, arrival ghost + reach band
  ui/
    BootScreen.ts               finishes and removes #boot (the boot screen itself is HTML + CSS in index.html, up before any script)
    icons.ts                    inline SVG icons of the panels
    Overlay.ts                  DOM modal host, focus/keyboard nav, equal-size button rows (shared CSS class)
    RunSummary.ts Workshop.ts LaunchPad.ts (E7 ①⑤: start item + Swap, from the Workshop) BoomerangShop.ts (buy / equip + relic powers, own READY button) Pause.ts Settings.ts DailyBasket.ts Orders.ts Toasts.ts Spinner.ts
    Codex.ts (E11 silhouette codex panel: found in colour, the rest silhouettes, the mystery locked; READY button from 3 throws)
    WindBadge.ts                READY bottom left: today's-wind badge and its popover (effect, route marks, tip); goals and session time sit in Orders.ts
    Leaderboard.ts              ranking (ADR 0004): Run Summary line "Post this run's best throw? [Post] [Skip]", Top 20 panel with Distance / Best Throw tabs (READY button), nickname form beside the Top 10
    rankingEntry.ts leaderboard.css  lazy chunk loaded after the first frame: creates Leaderboard + RankingUi, injects the CSS (no runtime imports from the entry)
  leaderboard.ts                optional Supabase leaderboard: GET Top 20 / POST one row, 3.5 s abort, never throws; nickname/score cleaning; PostLedger (once per run), BestPosts (lock per board and score); single-throw boards only
  testing/
    hooks.ts                    window.__hr (only with ?test=1): state, step(n), stepExact(n) (store recording: pauses not counted), setSeed, giveCoins, setLevels, teleportBiome, render.stage / render.cover (store covers: fixed camera, pose, no HUD), sdk.calls, sdk.firstStartMs, forceAd…
tests/
  sim_entry.ts run_sim_tests.mjs        node suite (determinism, physics, catch, spawner, economy, save, purity)
  balance_entry.ts balance.mjs bots/    balance bots + report
  e2e.mjs serve.mjs                     Playwright vs dist/
scripts/
  zip_release.mjs record_store.mjs encode_preview.mjs check_store.mjs
  art/                                  Python: build.py (game art → src/assets), covers.py (store covers)
```

Dependency direction: `data` ← `sim` ← `meta` ← `Game` → `render`, `ui`, `core`, `sdk`.
`sim` imports only `data`, `config`, `core/rng`. `render` may call `sim/Predict` on a **clone** (read-only).

## 2. Frame / tick data flow

```text
RAF(now)
  frameDt = min(now - last, MAX_FRAME_DT)
  acc += frameDt * renderTickScale     // 1.0; 0.6 catch cam; 0.3 relic slow-mo; 0 during hit-stop/pause/ad
  while acc >= FIXED_DT:
      input  = InputManager.drainForTick(tickIndex)      // TickInput {pressed, released, down}
      events = Game.step(input)                          // READY/WINDUP handled in sim too (power is tick-based)
      Game.onSimEvents(events)                           // audio, fx, orders progress, bank, happytime rules
      acc -= FIXED_DT; tickIndex++
  alpha = acc / FIXED_DT
  Render.draw(simState, prevSimState, alpha, camera, ghost = Predict(clone(simState)) when RETURN)
```
- Biome wind (T08, `sim/Wind.ts`): sea bands set `windAx`, updraft columns set `updraftTicks` and lift in OUT, both from the throw
  seed and world x; `GlideLine.glideEnv` = biome `sagMul` × wind-of-the-day `sagMul`. `meta/Progress.applyThrowProgress`
  retrieves the carried relic only on a catch (next biome, models, completion) and keeps the PB; `Game` passes the
  result to `main`, which alone calls `happytime('relicN')` / `reportCompletion` through the adapter. The wind of the day
  (`windOfDayFor(dayKey)`) enters the sim only through `Loadout.windOfDay`.
- Pickup (T07): the boomerang is a circle of `pickupRadiusPx` swept along its path each tick (no tunnelling at
  3,000 px/s). `ChunkSpawner.chunkCached` memoises the pure `chunkContent` (bounded map) — the state keeps only
  `snagged` ids and the `haul`, so clones and hashes stay small. `createThrow(seed, loadout, { world: false })` gives an
  empty world for physics unit tests and the BALANCE "no haul" sweep.
- Tick assignment (T03): raw events keep their `timeStamp`; each tick gets the real-time instant where it ends
  (`frameNow − acc / renderTickScale`) and drains every event before it — so the TickInput sequence depends only on
  the input timeline, not on the refresh rate (unit-tested at 30/60/144/165/240 Hz + jitter with `tests/lib/fakeRaf.ts`).
- A recorded `TickInput[]` + `throwSeed` + `Loadout` reproduces a throw exactly.
- Hold/tap resolution at READY: press → WINDUP immediately (power counts from that tick); release → THROW with `p(tick)`. Released before `HOLD_TICKS` still throws (weak).
- In OUT, `down` = stretch. Catch uses `pressed` only (new press edge) in RETURN.
- Order inside one flight tick (T05): horizontal → break wall (E8, out leg: smash or rebound) → turn/stall → glide line (ground contact: an E10 pad leaps once a throw) → ground → (RETURN) catch judge on a press
  edge → tutorial auto-catch → passed → cap. `ticksToHand = x / (|vx| / 60)` is in ticks (PRD §6.1 writes it per
  tick); it is judged on the state after this tick's motion.

## 3. State machines

### 3.1 App (Game.ts)
```text
BOOT ─► READY ─press─► WINDUP ─release─► FLIGHT(OUT→RETURN) ─caught─► CAUGHT(36 ticks) ─► RUN_SUMMARY (streak+1)
          │                                   └─ground/stall/passed/cap─► MISSED ─► RUN_SUMMARY
          │        RUN_SUMMARY ─"Throw again"─► READY (after a catch: same run; after a miss: new run)
          │        RUN_SUMMARY ─rewarded "Save streak" (after a miss)─► READY (same run)  ·  ─"Workshop"─► WORKSHOP
          └─Workshop button─► WORKSHOP (ends run, streak 0) ─► READY
Any ─pause (P, button, visibility hidden)─► PAUSED ─► previous
Any ─ad requested─► AD_BLOCKING (spinner) ─adFinished/adError/timeout─► previous
Modal panels (Orders, Daily Basket, Settings) open from READY/WORKSHOP without changing app state except gameplay stop.
```
| State | gameplay event | Sim | Ads allowed |
|---|---|---|---|
| READY / WINDUP | start | ticking (wind-up) | none |
| FLIGHT / CAUGHT | start | running | **none** |
| RUN_SUMMARY | stop | frozen | miss: rewarded streak save, or midgame on enter (AdRules) when no save is on offer; catch: none |
| WORKSHOP | stop | frozen | rewarded Tailwind, Basket 2× |
| PAUSED / AD_BLOCKING | stop | frozen | — |
`adapter.setPlaying(bool)` is idempotent; `Game` calls it on every state entry.

M1 slice (T06, `src/game/Game.ts`): READY → WINDUP → FLIGHT → CAUGHT (36 ticks) → READY, and MISSED (90 ticks,
cause callout) → READY until the Run Summary exists (T11). Presses during CAUGHT/MISSED are ignored. Hit-stop is
counted in rendered frame time (4 × FIXED_DT) so `?manual=1` stepping sees it too. One-shot hints (`hintsSeen`):
`holdToWind` until the first press, `releaseToThrow` until the first launch, `tapToCatch` on the first return only.

Run Summary (2027-01-01): every throw ends on it; it closes by its buttons only (Space after 1200 ms, `ui/QuickRetry.ts`).
`Game.rescue()` restores the run as it stood before the miss (once a session, streak > 0, not the Daily Run, not a
Midas throw); the run ends only when a miss summary is left without it. Fetch / Double Run are no longer offered
(`AdRules` still has their rules).

T11 implementation: `Game` banks in `finish()` before `applyThrowProgress` (PB bonus and misty zones use the state the
throw was flown in); `meta/Run.ts` holds the run (streak, bank, best streak; never saved); a miss → MISSED (60 ticks of
scatter) → RUN_SUMMARY with `Game.summary` (cause line from `missDetail`, next relic, affordable upgrades). The DOM
panels (`ui/Panels.ts`) call `throwAgain()` / `openWorkshop()` / `closeWorkshop()`; `onStateChange` drives
`gameplayStart/Stop` and `setGameContext` / `clearGameContext` in `main.ts`.

### 3.2 Throw phases (sim)
```text
WINDUP ─release─► OUT ─vx ≤ 0─► RETURN ─press & judge ok─► CAUGHT
  OUT: stretch while down; s ≤ stallSpin → STALL ─y ≤ 0─► MISSED(stall)
  OUT/RETURN: y ≤ 0 → MISSED(ground)
  RETURN: x < −passMarginPx → MISSED(passed); press & judge fail → whiff lock 15 ticks
  any: ticks ≥ throwCapTicks → MISSED(cap)
```

### 3.3 Ad flow (AdFlow.ts)
```text
IDLE → REQUESTED (spinner on, input blocked, sim frozen, gameplayStop)
REQUESTED → PLAYING on adStarted (mute source 'ad')
REQUESTED|PLAYING → DONE(ok) on adFinished → grant reward (rewarded only) + toast
REQUESTED|PLAYING → DONE(fail, code) on adError | 60 s guard
  adsDisabled | adblock → adsUnavailableForSession = true (rewarded buttons disabled + note, no popup)
  unfilled | other | timeout → toast "Ad unavailable — try again later"
  adCooldown (midgame) → continue silently
DONE → IDLE (spinner off, unmute 'ad', restore state)
```
Implemented (T14): `sdk/AdFlow.ts` (state machine above, `ui/AdUi.ts` spinner + toast) and `game/meta/AdRules.ts`
(pure gating: `summaryOffer` = Fetch if dropped ≥ max(60, 0.25 × cheapest next), else Double Run if run bank ≥ 100 and
no offer in the last 2 runs; `fetchAdCooldownSec` = first per session free, then 300 s; `midgameAllowed` = ≥ 180 s,
≥ run 3 in a first session, never with Fetch). `main.ts` requests a midgame only from the RUN_SUMMARY entry. Midgame
errors are always silent; rewarded `adCooldown` is silent too. `setGameContext` on RUN_SUMMARY/WORKSHOP sends
`{screen, bestM, biome, relics, <upgrade levels>, streakBest}` (PRD §13).

### 3.4 Daily systems (T16)
- Boot: `visitDay(daily, day)` (login strip: +1 per consecutive day, −1 cell per missed day, cap 7) and
  `ensureOrdersDay(orders, day)` (3 orders from a shuffle seeded by the day key only; one free reroll swaps the
  unfinished ones for the next picks). `day` is the UTC key (`?day=` in test builds).
- Daily basket: a returning player (`throwsTotal > 0`) sees it at boot when unclaimed today; it is a READY overlay
  (input blocked, gameplay events deferred until it closes); Claim / rewarded 2× twin.
- Orders: `Game.finish` → `applyOrderThrow` (ThrowResult, perfect streak, run bank) → `payOrder` once (coins
  0.4 × cheapest next, or the order trail; an owned trail pays coins) → `onOrders` toast. Orders panel = READY overlay
  (gameplayStop, never an ad).
- Contextual hints (one on screen at a time, each once, saved in `hintsSeen`): holdToStretch (OUT past 40 m), relic
  (relic within 900 px ahead), misty (in a misty biome), heavyHaul (MISSED after a sag > reach miss).

## 4. Save schema (key `haulerang_save_v1`, JSON, `v: 2`)
```ts
interface SaveV1 {
  v: 2;
  coins: number;                              // integer ≥ 0
  bestM: number;                              // ≥ 0
  relics: RelicId[];                          // retrieved (drives biomes, models, completion %, happytime firsts)
  upgrades: Record<UpgradeId, number>;        // clamped 0..max
  models: { owned: ModelId[]; equipped: ModelId };
  trails: { owned: TrailId[]; equipped: TrailId };
  tailwindThrowsLeft: number;                 // 0..3
  throwsTotal: number; runsTotal: number;     // assist gating, ad gating
  hintsSeen: HintId[];
  lastVisitMs: number | null;                 // C5: last time the player was here (UTC ms); null on older saves
  offlinePending: number;                     // C5: orchard coins waiting for the one-tap claim on READY
  orders: { day: string | null; active: OrderState[]; rerolledToday: boolean };
  daily: { lastBasketDay: string | null; loginStreak: number; lastSeenDay: string | null;
           dailyRunDay: string | null;                                    // C3: the day the Daily Run was started (one try a day)
           windGoal: { day: string | null; progress: number; done: boolean } };  // C3: today's wind goal
  settings: { muted: boolean; locale: 'auto' | LocaleId; catchCam: boolean; assist: boolean };
  stats: { catches: number; perfects: number; misses: number; bestStreak: number; bestRunBank: number; bestThrowCoins: number; stretchTicks: number };
  quest: { done: number; bestM: number };   // UPU 2 summary goals (DATA_SCHEMAS)
  growth: { level: number; xp: number; gems: number; perks: Record<PerkId, number> };  // BALANCE §5b; a v1 save gets level 1
  summarySeen: boolean;   // FIRST FLIGHT! is the first summary ever; missing → runsTotal > 0
}
```
- `load()`: read → `JSON.parse` in try → `migrate(raw)` → `sanitize()` (types, clamps, unknown ids dropped, equipped ∈ owned) → defaults. Corrupt → defaults, never throw to the player.
- `save()`: debounced 300 ms; immediate on catch bank, run end, purchase, claim, `visibilitychange` hidden. The SDK debounces 1 s itself.
- Backend: adapter env `crazygames` | `local` → `SDK.data`; else `localStorage`; both fail → memory.
- Size guard: `JSON.stringify(save).length ≤ 16384` (test).
- The in-flight haul is **never** saved (closing the tab mid-throw = the haul was not caught). Streak is not saved (a reload ends the run).

## 5. Rendering & layout

**Display altitude (IMPROVEMENTS E1, 2026-12-27).** The throw reads as a ~45° climb, a wide swing at the turn and a
diagonal dive home, and the camera rides up and down (zooming out with height). This is a render-space mapping,
`render/Altitude.altY(x, y)`, applied to everything in the air: the boomerang, loot, relic posts, trails and effects.
The sim keeps its glide line, so pickups, catches, balance (hash unchanged) and replays are exactly as tuned. The lift
fades out below hand height, so the ground stays at y = 0 and a sagging blade still visibly hits it. While high, the
hills sink by parallax, clouds stream down and the sky deepens in four baked steps (a per-frame full-screen tint halved
the frame rate in E24). Near the turn (`turnFactor`) the blade is drawn up to 45 % bigger with a white swoosh ribbon,
and the `turn` event adds a wind ring, sparks and a swish.
- Logical canvas 1280×720; backing store = CSS size × min(DPR, cap) so backing ≤ 2560×1440.
- Camera: OUT follows the boomerang with look-ahead; zoom `lerp(1.0, 0.35, clamp(maxX / 2500 px…))` smoothed; RETURN eases back so that the hand is on screen once `ticksToHand ≤ 90`.
- The arrival ghost + reach band are drawn at the hand during RETURN (from `Predict` on a cloned state, ≤ 120 ticks, at most every 6 ticks to save CPU).
- DOM overlay for modals and buttons (crisp text at DPR 1, equal-size button rows via one CSS class). Canvas HUD numbers ≥ 24 px on screen at 821×462.
  T11–T13: `ui/Panels.ts` (Run Summary, READY Workshop button), `ui/Workshop.ts`, `ui/BoomerangShop.ts`, `ui/Pause.ts` (pause button + PAUSED
  overlay), `ui/Settings.ts` (sound, catch cam, assist, language), `ui/MuteButton.ts`; all buttons from `ui/dom.ts`
  (stopPropagation on pointerdown, blur after click). `#ui` gets `hr-mobile` from the SDK device type (never touch
  detection): 56 px round buttons bottom-right, clear of Pip and the HUD. Language switch relabels everything live.
  Tab hidden: save flush, input released, engine + audio frozen, no SDK call; visible: the gap is skipped.
- Offscreen caches (parallax, Pip, boomerang models, item sprites) rebuilt on `contextlost`/resize/visibility. Every frame starts from a cleared opaque canvas.
  T09: `WorldRenderer` caches one far-silhouette tile per biome (`invalidate()` on contextrestored / resize / tab
  visible; `rebuilds` counter for E21); sky gradient per biome under the camera; mid layer and near props (each prop
  takes the biome at its own x) with parallax; boundary signs, PB flag, misty fog.
- `render/Items.ts` draws every item kind (world objects and the stack); `BoomerangRenderer` skewers up to 12 items
  (3 per arm, two layers, upright) and a "+N" tag; a loaded blade is drawn ≥ 34 px.
- `render/Fx.ts`: one pool of 300 particles (oldest reused when full) — snag pop, hazard puff, PERFECT/catch ring,
  coin stream to the wallet, dropped-haul scatter on a miss, stall sputter, petal/sparkle trails; the rainbow trail
  is a ribbon of recent positions. Fed from sim events in `Renderer.onEvents`; never writes sim state.
- Relic retrieval: render 0.3× for 0.8 s real (`TUNING.slowMo`, main loop) + ribbon banner. Hit-stop still wins.

## 6. CrazyGames SDK adapter contract
```ts
type AdType = 'midgame' | 'rewarded';
type AdErrorCode = 'adsDisabled' | 'unfilled' | 'adblock' | 'adCooldown' | 'other' | 'timeout' | 'busy';
type SdkEnv = 'crazygames' | 'local' | 'disabled' | 'stub';
type HappyReason = 'relic1' | 'relic2' | 'relic3' | 'relic4' | 'relic5';

interface CrazyGamesAdapter {
  init(): Promise<void>;                 // race SDK.init() vs 9 s; ?nosdk → stub
  readonly env: SdkEnv;
  readonly calls: readonly string[];     // call log for tests/QA
  loadingStart(): void; loadingStop(): void;
  setPlaying(on: boolean): void;         // idempotent gameplayStart/Stop
  happytime(reason: HappyReason): void;  // refuses any other reason; each reason at most once per save
  reportCompletion(pct: 20 | 40 | 60 | 80 | 100): void;  // monotonic
  setContext(ctx: Record<string, string | number>): void; clearContext(): void;
  readonly muteAudio: boolean;
  onSettingsChange(fn: (s: { muteAudio: boolean }) => void): void;
  readonly locale: string;               // systemInfo.locale || navigator.language || 'en'
  readonly deviceType: 'desktop' | 'tablet' | 'mobile';
  readonly adsUnavailable: boolean;      // after adsDisabled/adblock or hasAdblock()
  readonly offline: boolean;             // SDK.game.isOfflineMode (after init): the leaderboard sends nothing
  requestAd(type: AdType, hooks: { onStart?(): void; done(ok: boolean, code?: AdErrorCode): void }): void;
  restoreHappy(done: HappyReason[]): void;  // relics retrieved in earlier sessions (no second happytime)
  restoreCompletion(pct): void;          // re-report the saved completion once on load
  storage(): { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
}
```
`loadingStart()` is logged at boot and forwarded to the SDK once `init()` has finished (the SDK accepts calls only
after init). `pickBackend()` probes with the save read itself, so boot reads the Data module exactly once
(`loadingStart, init:local, data.getItem, loadingStop, gameplayStart` — e2e E20).
Stub flags: `?nosdk=1` (fake ads 1.4 s; `?adfast=1` 0.4 s) · `?adfail=1` unfilled · `?adblock=1` · `?adsdisabled=1` · `?muteAudio=true` · `?device=mobile|tablet|desktop`. The real SDK on localhost runs in `local` mode (demo ads, Data module on).

## 7. Event → side-effect table (Game.onSimEvents)
| SimEvent | Audio | FX | Meta |
|---|---|---|---|
| windTick{p} | rising hum | arm pull pose | — |
| throw{perfect} | whoosh (+chime) | release burst | stats |
| stretchStart/End | pitch drop / rise | trail flattens | stats.stretchTicks |
| snag{kind} | thunk / pop | item flies onto blade, +coins (grey) | orders progress |
| gust{sign, x} | rising / falling wind burst | streaks, the column flares and fades, shake | — |
| hazard{kind} | puff / twang | spin ring flash | — |
| turn{distanceM} | doppler swap | distance stamp on world | PB flag check |
| relicSnag{id} | bell | relic glow | — |
| stall | sputter | wobble | — |
| caught{quality, clutch} | slap (+chord) | ring, hit-stop 4 ticks, coin stream to wallet | bank, streak+1, save; relic? → unlock + happytime + completion |
| whiff | swish | glove swipe | — |
| missed{reason} | thud | dropped-haul scatter | run end → RUN_SUMMARY (cause line from `missDetail`) |
