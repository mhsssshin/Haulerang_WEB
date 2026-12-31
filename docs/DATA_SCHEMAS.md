# Data schemas — Haulerang

TypeScript interfaces for all content data under `src/game/data/`. Values in comments are the v2.0 starting
values from `docs/BALANCE.md`; when the balance bot retunes them, update both files.
World units: px and px/s (1 m = 10 px), **y up, ground at y = 0**. Durations are **ticks** (60/s) unless named `…Sec`.

```ts
// ───────── ids ─────────
export type BiomeId = 1 | 2 | 3 | 4 | 5 | 6;            // 6 = Jet Stream (endless, no relic)
export type RelicId = 'kite' | 'weathervane' | 'bell' | 'sunCompass' | 'starLantern';
export type ObjectKind =
  | 'apple' | 'pear' | 'melon' | 'gem' | 'goldenAcorn'   // haul (coins + mass)
  | 'whirlFeather' | 'updraftRing'                      // helpers
  | 'dandelionCloud' | 'kiteString' | 'gustZone'        // hazards
  | 'relic';
export type UpgradeId = 'arm' | 'twist' | 'aerofoil' | 'grip' | 'snag' | 'counterweight';
export type ModelId = 'woodie' | 'featherlight' | 'triWing' | 'frog' | 'magnet' | 'shell' | 'bouncy' | 'clover' | 'golden' | 'snowball'
  | 'twins' | 'pigeon' | 'windrider' | 'comet' | 'phantom';   // shop order = price order
export type TrailId = 'none' | 'petals' | 'sparkle' | 'rainbow';
export type WindOfDayId = 'calm' | 'tailwind' | 'gusty' | 'updraft' | 'dew';
export type LocaleId = 'en' | 'ko';
export type HintId = 'holdToWind' | 'releaseToThrow' | 'holdToStretch' | 'tapToCatch' | 'heavyHaul' | 'relic' | 'misty';
export type OrderId = string;                           // stable ids of src/game/data/orders.ts (18: pears5, gems3, perfect3, stretch150 …)
export type CatchQuality = 'perfect' | 'good';
export type EndReason = 'caught' | 'ground' | 'stall' | 'passed' | 'cap';

// ───────── tuning (global flight model, PRD §5) ─────────
export interface Tuning {
  pxPerM: 10;
  hand: { x: 0; y: number };          // y 120
  windPeriodTicks: number;            // 72
  perfectThreshold: number;           // 0.92
  perfectMul: number;                 // 1.15
  s0Base: number; s0PerPower: number; // 0.90, 0.10
  minPowerFrac: number;               // 0.45  (v0 = armSpeed × (0.45 + 0.55·p) …)
  streakV0Step: number; streakV0Cap: number;   // 0.03, 0.15
  stretchTurnMul: number;             // 0.35
  stretchDecayMul: number;            // 3.0
  stallSpin: number;                  // 0.12
  stallFallVy: number;                // -300
  stallDragMul: number;               // 3.0
  arcK: number; arcCapPx: number; returnArcMul: number; returnPullMul: number;   // 0.18, 900, 1.0, 2.0
  returnMinFallVy: number; returnSettlePx: number;   // E20: 240, 2000
  sagK: number; outSagMul: number;    // 180, 0.3
  kTrack: number;                     // 4.0
  maxVy: number; maxVx: number;       // 900, 2550
  returnRate: number;                                               // 2 (flight steps a tick in RETURN)
  passMarginPx: number; passTicks: number; whiffLockTicks: number;  // 120, 3, 15
  catchCamTicks: number; catchCamScale: number;                     // 12, 0.6 (render only)
  assist: { autoCatchThrows: number; autoCatchTicks: number; wideThrows: number; wideMul: number; settingMul: number }; // 3, 2, 15, 2, 1.5
  throwCapTicks: number;              // 5400
  chunkLengthPx: number;              // 1000
  maxActiveObjects: number;           // 120
  noHazardBeforeM: number;            // 40
  gustFarMul: number; gustFarPx: number; gustMaxVy: number;   // 1.2, 2500, 4500
  gustReturnDecayMul: number; windRideLiftMul: number; gustCushionPx: readonly [number, number]; // 3, 6 (E2), [40, 120] (cushion only matters for test fixtures since E2)
  slowMo: { relicScale: number; relicRealSec: number };  // 0.3, 0.8 (render only)
}

// ───────── biomes & relics ─────────
export interface Biome {
  id: BiomeId;
  nameKey: string;                    // 'biome.orchard'
  startM: number; endM: number | null;
  coinMul: number;                    // 0.65, 3.9, 4.2, 7.5, 6.6, 6.6
  sagMul: number;                     // 1 … 0.7 (Cloud Isles, Jet Stream)
  relic: RelicDef | null;             // null for biome 6
  wind: { kind: 'none' | 'gusts' | 'seaBands' | 'updraftColumns'; strength: number };
  palette: { skyTop: string; skyBottom: string; far: string; mid: string; near: string; ground: string; accent: string };
  spawn: SpawnTable;
}
export interface RelicDef {
  id: RelicId;
  atM: number;                        // 95, 290, 680, 1380, 2450 (inside its biome)
                                      // mass: OBJECTS.relic.mass (0.15) — one place for it (T08)
  completionPct: 20 | 40 | 60 | 80 | 100;
  bonus: { stat: 'sag' | 'v0' | 'reach' | 'coins' | 'spinDecay'; mul: number };  // permanent once retrieved; text: relic.<id>.fx
  nameKey: string;
}
export interface SpawnTable {
  perChunk: Partial<Record<ObjectKind, number>>;   // expected count per 100 m chunk (BALANCE §4.2)
  bandAboveHandPx: [min: number, maxFracOfArc: number];  // [-60, 1.0]
  rare?: Partial<Record<ObjectKind, { maxPerChunks: number }>>;  // goldenAcorn ≤ 1 per 2 chunks
}

// ───────── objects ─────────
export interface ObjectDef {
  kind: ObjectKind;
  shape: 'circle' | 'band';           // band = vertical strip ±radiusPx (gust zone), any height (T07)
  radiusPx: number;
  coins: number;                      // apple 1, pear 2, melon 8, gem 15, goldenAcorn 40, others 0
  mass: number;                       // apple 0.005, pear 0.007 (E15), melon 0.060, gem 0.020, acorn 0.030, relic 0.15
  effect:
    | { type: 'haul' }
    | { type: 'spinAdd'; amount: number }                  // feather +0.15, dandelion -0.06
    | { type: 'sagMul'; mul: number; ticks: number; liftVy: number }       // updraft 0.4 for 90
    | { type: 'vxMul'; mul: number }                       // kiteString 0.85
    | { type: 'gust'; vyImpulse: number; decaySec: number }// ±1700, 2.2 (sign from seed)
    | { type: 'relic' };
  hazard: boolean;                    // dandelion, kite string, gust zone: `hazard` event, never before 40 m (T07)
  stacksOnBlade: boolean;             // drawn in the haul stack (haul + relic)
}

// ───────── upgrades & models ─────────
export interface UpgradeDef {
  id: UpgradeId;
  requires?: UpgradeId;               // UPU 1: locked (at level 0) until this one has a level (BALANCE §6b)
  nameKey: string;
  maxLevel: number;
  cost: { base: number; exp: number; geo: number; lateFrom: number; lateGeo: number };  // cost(lv) = round(base × (lv+1)^exp × geo^lv)
  stats: Array<
    | { stat: StatKey; from: number; to: number }   // linear 0..maxLevel
    | { stat: StatKey; table: number[] }           // explicit, length maxLevel + 1
  >;
  icon: string;
}
export type StatKey =
  | 'armSpeed' | 'turnPull'           // arm
  | 'spinDecay'                       // twist
  | 'hover' | 'cdx'                   // aerofoil (H, drag)
  | 'goodTicks' | 'perfectTicks' | 'reachPx'   // grip
  | 'pickupRadiusPx'                  // snag
  | 'massMul';                        // counterweight
export interface ModelDef {
  id: ModelId;
  nameKey: string;
  /** what it does, in a few words (boomerang shop) */
  effectKey: string;
  /** coins; 0 = owned from the start */
  price: number;
  mods: Partial<{
    armMul: number; turnMul: number; decayMul: number; massMul: number; pickupMul: number;
    /** Tri-Wing: at the first turn it springs forward again at this share of v0 */
    kinkV0: number;
    /** Bouncy: ground contacts survived per throw */
    bounces: number;
    /** Goldie: coins of apples, pears and melons */
    fruitMul: number;
    /** Twins: a second blade weaves this far above and below and collects too */
    twinPx: number;
    /** Windrider: every gust lifts and adds this share of v0 */
    windRide: number;
    /** Comet: one press in OUT adds this share of v0 */
    rocketV0: number;
    /** Phantom: a missed return loops round once */
    loopBack: boolean;
    /** Froggy: presses in OUT that hop */
    hops: number;
    /** Shelly: hazards and downdrafts do nothing */
    shield: boolean;
    /** Clover: coins of a lucky item (1 in TUNING.luckyOneIn) */
    luckyMul: number;
    /** Snowflake: share of v0 gained per item on the way out */
    snowV0: number;
    /** Pidge: share of the way to the hand height it corrects per tick on the way home */
    homing: number;
  }>;
}
export interface TrailDef { id: TrailId; nameKey: string; unlock: 'order' | null; colors: string[] }  // T12: 'order' = an order
                                     // reward; T16 names which order grants which trail

// ───────── daily ─────────
// save `daily.distance` (1-C; additive, same save version): the UTC day's best throw and the last played day's before it
export interface DistanceRecord { day: string | null; bestM: number; prevDay: string | null; prevM: number }
export interface WindOfDayDef {
  id: WindOfDayId;
  nameKey: string;
  mods: Partial<{ v0Mul: number; gustMul: number; coinMul: number; sagMul: number; fruitValueMul: number }>;
  // calm {} · tailwind {v0Mul 1.08} · gusty {gustMul 2, coinMul 1.15} · updraft {sagMul 0.8} · dew {fruitValueMul 1.2}
  goal: WindGoalDef;                  // C3: the day's one-line goal, paid once per UTC day
}
export type WindGoalMetric = 'catches' | 'streak' | 'itemsOneThrow';
export interface WindGoalDef { metric: WindGoalMetric; target: number; textKey: string }
// calm catches 5 · tailwind streak 3 · gusty catches 6 · updraft streak 4 · dew itemsOneThrow 4
// reward = max(WIND_GOAL_MIN 20, round(WIND_GOAL_REWARD_FRACTION 0.5 × cheapest next upgrade))
export interface OrderDef {
  id: OrderId;
  textKey: string;                    // locale key with {n}
  metric: 'haulKindOneThrow' | 'perfectStreak' | 'stretchDistanceCaught' | 'gemsOneThrow' | 'clutchCatches'
        | 'catches' | 'distanceCaught' | 'relicRetrieved' | 'runBank';
  kind?: ObjectKind;                  // for haulKindOneThrow
  target: number;
  reward: { coinsFraction: number } | { trail: TrailId };   // coinsFraction × cheapestNext (0.4)
  minBestM?: number;                  // offered only after reaching this distance (C1)
  minRelics?: number;                 // offered only after this many relics (C1: gems ≥ 2, acorn ≥ 4)
}
export interface OrderState { id: OrderId; progress: number; done: boolean; claimed: boolean }

// ───────── distance markers (B1) ─────────
export interface MilestoneDef { atM: number; coins: number }   // data/milestones.ts: 150/60, 200/90, 250/120

// ───────── economy & ads ─────────
export interface EconomyDef {
  coinPerM: number;                   // 0.4
  pbPerM: number;                     // 0.2
  mistyMul: number;                   // 0.25
  catchMul: Record<CatchQuality, number>;   // perfect 1.2, good 1.0
  clutch: { spinBelow: number; mul: number }; // 0.25, 1.25
  haulMul: number;                            // 0.41, on distance + pocket coins
  combo: number[];                            // [1, 2, 3] by catches in a row before this one
  firstCatchMin: number;              // 10 (A1 + UPU 1: ≥ the starter price)
  starter: { id: UpgradeId; price: number };   // arm, 5: the first upgrade while nothing is bought (BALANCE §6b)
  tailwind: { v0Mul: number; throws: number; priceFraction: number; priceMin: number };  // 1.25, 3, 0.35, 120
  fetch: { recoverFraction: number; minDroppedAbs: number; minDroppedFraction: number;
           priceFraction: number; priceMin: number; cooldownSec: number };   // 2.0 (ad pays ×2), 60, 0.25, 0.6, 80, 300
  doubleRun: { minRunBank: number; skipRuns: number };   // 100, 2
  basket: { fraction: number; perStreakDay: number; maxStreakDays: number };  // 0.6, 0.1, 6
  midgame: { minSessionSec: number; minRunsFirstSession: number };           // 180, 3
}

// ───────── locales ─────────
export type LocaleTable = Record<string, string>;            // flat keys: 'hud.haul', 'btn.leaveIt', …
export interface Locales { en: LocaleTable; ko?: LocaleTable } // en must have every key

// ───────── sim I/O ─────────
export interface TickInput {
  pressed: boolean;                   // press began this tick (press edge)
  released: boolean;                  // press ended this tick
  down: boolean;                      // currently held
}
export interface Loadout {
  levels: Record<UpgradeId, number>;
  model: ModelId;
  combo: number;                      // catch combo steps before this throw (reset by a miss or a whiffed press)
  tailwind: boolean;
  windOfDay: WindOfDayId;
  relics: RelicId[];                  // retrieved so far (decides misty zones, relic spawns)
  bestM: number;
  throwIndex: number;                 // lifetime, drives assist
  assistSetting: boolean;
}
export interface HaulItem { kind: ObjectKind; coins: number; effMass: number; atM: number; leg: 'out' | 'return' }
export interface ThrowResult {
  seed: number;
  endReason: EndReason;
  caught: boolean;
  quality?: CatchQuality;
  clutch: boolean;
  distanceM: number;                  // maxX / 10
  perBiomeM: Record<BiomeId, number>;
  haul: HaulItem[];
  relic?: RelicId;                    // carried this throw (retrieved only if caught)
  perfectThrow: boolean;
  stretchTicks: number;
  spinAtEnd: number;
  ticks: number;
  missDetail?: { sagPx: number; reachPx: number; ticksToHand?: number;   // for the summary's cause line
                whiffTicksToHand?: number };   // T11: ttH at the last whiffed tap (> 0 early, < 0 late)
}
```

## Validation rules (enforced by `npm test`)
- Biome `startM` strictly increasing, contiguous (`endM` of b = `startM` of b+1); `relic.atM` inside its biome; relic ids unique; completion 20/40/60/80/100 once each.
- Every `UpgradeDef.stats` table has length `maxLevel + 1`; linear stats have `from ≠ to`; `goodTicks ≥ perfectTicks` at every level.
- Cost strictly increasing per level for every upgrade.
- `massMul` ∈ (0, 1]; `spinDecay` > 0 and non-increasing; `armSpeed` strictly increasing.
- Every locale key used in data exists in `en`; `ko` (if enabled) has the same key set.
- Order ids unique; targets > 0; rewards > 0.
- `JSON.stringify(defaultSave).length ≤ 16384`.

## Summary goals and journey (UPU 2)
- `src/game/data/quests.ts` `QUESTS: { distanceM, coins }[]`, ascending. `meta/Quest.ts` `applyQuestThrow` records the longest throw and pays every goal it reaches, once.
- `save.quest: { done: number; bestM: number }` — goals paid (0..QUESTS.length) and the longest throw, caught or not. A save without it gets `{ done: 0, bestM: 0 }`.
- `src/game/data/journey.ts` `JOURNEY_MARKS_M`: ten ascending distances bounding nine stages (0, relic 1, marker 1, relic 2, wall 3, relic 3, 1000, relic 4, 1900, relic 5 = 2450 m). `meta/Journey.ts` `journeyAt(m)`: each stage is 1/9 of the bar, % rounded down to 0.1.

## Growth and perks (UPU 3, `src/game/data/progression.ts`, `src/game/meta/Progression.ts`)
- `XP`, `GEMS`, `PERKS: Record<'income' | 'xp' | 'cost', { id, nameKey, step, prices }>`; numbers in BALANCE §5b.
- `save.growth: { level, xp, gems, perks }` (save `v: 2`). `sanitize` clamps level 1..999, xp 0..xpToNext(level), gems ≥ 0 and each perk to `prices.length`; a save without it gets the defaults.

## Card categories (UPU 3, `src/game/data/categories.ts`)
- `CATEGORIES: Record<'throw' | 'catch' | 'haul', { nameKey, mark, main, soft, dark }>`, `UPGRADE_CATEGORY`, `PERK_CATEGORY`.
- Card preview numbers: `meta/PreviewFmt.ts` `previewValue(stat, v)` (10 px = 1 m; spin time, lift and item weight as `x` against level 0).

## Break walls (E8, `src/game/data/walls.ts`)
```ts
interface WallDef { id: 'fence' | 'clouds' | 'glass'; atM: number; minRemM: number }
// WALLS = fence 100 m / 12, clouds 250 m / 20, glass 500 m / 30; WALL_BOOST 0; WALL_REBOUND 0.3
// ThrowState.wallsBroken: walls smashed this throw (createThrow sets it to WALLS.length for an empty world)
// SimEvent { type: 'wall'; index; broke; needPct }
```

## Ground bouncers (E10, `src/game/data/bouncers.ts`, `src/game/sim/Bouncers.ts`)
```ts
BOUNCER = { chance: 0.18, lastChunk: 6, minXPx: 300, widthPx: 160, vy: 1900, perThrow: 1 }
type BouncerKind = 'cushion' | 'cart'
bouncerIn(seed, chunk): { x; kind } | null   // hash32('bouncer', seed, chunk): pure, outside the object stream
// ThrowState.padsUsed; SimEvent { type: 'pad'; x; kind }
```

## Codex (E11, `src/game/data/codex.ts`, `src/game/meta/Codex.ts`)
```ts
type CodexId = 'apple' | 'pear' | 'melon' | 'gem' | 'goldenAcorn' | 'star' | 'comet' | RelicId | 'mystery';
interface CodexEntry { id: CodexId; group: 'orchard' | 'sky' | 'relic' | 'mystery'; coins: number; nameKey: string; draw: ObjectKind | 'mystery' }
CODEX: CodexEntry[]  // 7 loot kinds, 5 relics, the mystery (never findable yet);  CODEX_MIN_THROWS = 3 (the button)
// SaveV1 += codex: CodexId[]  — sanitize keeps known ids (not 'mystery'), deduped, ∪ relics (a pre-E11 save loads
// with its retrieved relics found, no bonus); discover(save, result) → { found, coins } after applyThrowProgress
```

## Power slot (E13, `src/game/data/slot.ts`, `src/game/sim/Slot.ts`)
```ts
type SlotSymbol = 'seven' | 'fire' | 'rocket' | 'magnet' | 'star' | 'clover';
interface SlotPay { mul: number; items: readonly ItemId[] }
SLOT = { stopTicks: [8, 16, 24], basePower: 0.92, none: { mul: 1.0, items: [] } }
SLOT_PAIR: Record<SlotSymbol, SlotPay>    // 7 / fire ×1.2; rocket / magnet / star / clover ×1.15 + rocket / magnet / mega / rescue
SLOT_TRIPLE: Record<SlotSymbol, SlotPay>  // 7 ×1.35 + rocket, mega; fire ×1.3 + slowmo; others ×1.2 + two of their item
// ThrowOpts += slot?: boolean (the game, the bots), reels?: [s, s, s] (tests);  ThrowState += reels: Reels | null
// SimEvent += { type: 'reelStop', i, sym };  'throw' += match?: 'none' | 'pair' | 'triple', mul?
```

## Active items (E7, `src/game/data/items.ts`, `src/game/sim/Items.ts`)
```ts
type ItemId = 'rocket' | 'magnet' | 'mega' | 'slowmo' | 'rescue';
ITEMS = { queueMax: 3, capsulesPerChunk: 0.55, capsuleMinXPx: 300, rocketV0: 0.3, rocketVy: 1700, magnetMul: 3, magnetTicks: 150,
          megaMul: 2, megaTicks: 300, slowmoSec: 1.6, rescueVy: 2200, rescueTicks: 120 }
// ObjectKind += 'capsule' (effect { type: 'item' }, no coins, no mass); item = itemFor(seed, id)
// ThrowState += queue: ItemId[], magnetTicks, megaTicks;  TickInput += use?: boolean (the item button edge)
// SimEvent += { type: 'itemGet', item, lost } | { type: 'itemUse', item }
// E14: ITEMS += rocketTicks 150, rocketThrust 60 (E15: 30), rocketHoldVy 450, rescueHoldVy 380; magnetTicks 390, megaTicks 570, rescueTicks 270,
//   slowmoSec 2.5, capsulesPerChunk 1.0;  ThrowState += rocketTicks, rescueTicks (stepItemBuffs each tick)
// E15: SpawnTable += clusters?: { perChunk: 1.4, kinds: ['apple','apple','pear'], size: [5, 8], gapPx: 36 } (own hash 'cluster',
//   after capsules); snag pickupRadiusPx 42 … 114; apple mass 0.005, pear 0.007; Meadows coinMul 3.9; rocketThrust 30
// E7 ①⑤ Launch Pad: ITEM_PRICE: Record<ItemId, number> = { slowmo 400, rescue 700, magnet 900, mega 1800, rocket 5000 }; SWAP_PRICE = 1500
// Loadout += startItem?: ItemId | null (front of the queue from createThrow), swap?: boolean;  ThrowState += canSwap
// TickInput += swap?: boolean (its own edge: tap on the next slot, PC KeyS);  SimEvent += { type: 'itemSwap', front }
// SaveV1 += items: { owned: ItemId[]; equipped: ItemId | null; swap: boolean } — sanitize keeps known ids (deduped),
//   equipped ∈ owned else null; a pre-E7 save loads an empty pad
```

## Space (E5, `src/game/data/space.ts`, `src/game/sim/Lift.ts`)
```ts
SPACE = { altPx: 1500, starsPerChunk: 2.2, firstChunk: 1, cometEvery: 3, marginPx: 60, bandMinPx: 420, bandArcMul: 1.1 }
// ObjectKind += 'star' (coins 7, mass 0.012, r 18) | 'comet' (coins 25, mass 0.03, r 22); both in HAUL_KINDS, not in SPAWN_ORDER
// band (sim y): lo = max(hand + 200, altPx − liftPx(x) + marginPx), hi = max(lo + bandMinPx, hand + arcPx(x) · bandArcMul)
// liftPx moved to sim/Lift.ts (render/Altitude re-exports it): the one formula for drawn height
```

## Reaction cut-in (IMPROVEMENTS E19, `src/render/PipCam.ts`, render only)
```ts
type PipCamMode = 'desktop' | 'land' | 'portrait';           // renderer.mobile / renderer.portrait (main.ts, on resize)
SIZE = { desktop: 340×242, land: 380×272, portrait: 176×126 (no bubble) }, all alpha 1
pipCamBox(mode, buttons)   // bottom-right; right edge 12 px left of the round buttons (DOM-measured), above them in portrait
// E25: the same scale (1) and alpha (1) on every leg — no shrink or fade on RETURN or near the blade
// bubble: one line, 1.0 s (pop 0.15, fade 0.2), top ≥ 390; locales pip.whoa / heavy / nice / yes / space / miss (EN shouts)
```

## Carry-over and sky lane (IMPROVEMENTS E25)
```ts
SaveV1.carryItems: ItemId[]   // ≤ ITEMS.queueMax, default []; written when a throw ends, emptied at the next launch
Loadout.carry?: ItemId[]      // queued behind startItem, cut at queueMax
ThrowState.kept: boolean[]    // parallel to queue: snagged on the way home (carryOver(st, equipped) = those still unused)
Spawn.sky?: true              // sky lane loot (data/space SKY: own hash 'sky', after everything else; none in the mist)
```

## Altitude tiers (IMPROVEMENTS E17, `src/game/data/altitude.ts`)
```ts
type TierId = 'ground' | 'clouds' | 'strato' | 'satellite' | 'moon' | 'mars' | 'jupiter' | 'sun' | 'galaxy';
interface TierDef { id: TierId; altPx: number /* drawn height where it begins */; nameKey: string; sky: readonly [top: string, bottom: string] }
TIERS altPx = [0, 450, 900, 1500, 2300, 3200, 4300, 5700, 7500]   // satellite = SPACE.altPx
BLACK_HOLE_ALT_PX = 8000                                           // E6 teaser fades in over 900 px from here
PLANET_GEMS = { perChunk: 0.35, firstChunk: 3, minAltPx: 2300, maxAltPx: 4300 }  // own hash 'planetGem', after all else
tierAt(altPx): number                                              // 0..8
// sim/Lift.drawnAlt(x, y, handY) = y + liftPx(x)·clamp(y/handY) — render/Altitude.altY uses it
// ThrowState += maxAltPx, tier; SimEvent += { type: 'tier'; tier } (once per new tier); ThrowResult += tier?
// ObjectKind += 'planetGem' (coins 30, mass 0.015, r 20; HAUL_KINDS; codex 'sky', 50)
// SaveV1 += bestTier: number (0..8; a pre-E17 save loads 0); Summary += tier?: { run, best, isNew }
```

## Offline orchard harvest (IMPROVEMENTS C5, `meta/Offline.ts`)
```ts
SaveV1.lastVisitMs: number | null  // stamped at boot, on progress and when the tab is hidden; missing or junk → null
SaveV1.offlinePending: number      // ≥ 0, default 0; added on a visit ≥ 30 min later, zeroed by the claim
OFFLINE = { minMs: 30 min, capMs: 12 h }   // data/economy.ts; the formula is BALANCE §5
```
