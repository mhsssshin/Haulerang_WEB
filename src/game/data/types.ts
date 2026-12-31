// Content data types (docs/DATA_SCHEMAS.md). Ids live in ./ids.ts. World units: px, px/s, y up, ground y = 0;
// durations in ticks (60/s) unless named …Sec.
import type { BiomeId, ModelId, TrailId, UpgradeId, WindOfDayIdT } from './ids';

export interface TickInput {
  pressed: boolean;   // press began this tick (press edge)
  released: boolean;  // press ended this tick
  down: boolean;      // held at the end of this tick
  /** E7: the item button was pressed this tick (fires the queue's front item; not the catch) */
  use?: boolean;
  /** E7 ⑤: the swap control was pressed this tick (front ↔ next, Swap unlocked) */
  swap?: boolean;
}

export interface Tuning {
  pxPerM: 10;
  hand: { x: 0; y: number };
  windPeriodTicks: number;
  perfectThreshold: number; perfectMul: number;
  s0Base: number; s0PerPower: number;
  minPowerFrac: number;
  streakV0Step: number; streakV0Cap: number;
  stretchTurnMul: number; stretchDecayMul: number;
  stallSpin: number; stallFallVy: number; stallDragMul: number;
  arcK: number; arcCapPx: number; returnArcMul: number; returnPullMul: number; returnMinFallVy: number; returnSettlePx: number;
  sagK: number; outSagMul: number;
  kTrack: number;
  maxVy: number; maxVx: number;
  /** flight steps per tick in RETURN */
  returnRate: number;
  passMarginPx: number; passTicks: number; whiffLockTicks: number;
  catchCamTicks: number; catchCamScale: number;
  assist: { autoCatchThrows: number; autoCatchTicks: number; wideThrows: number; wideMul: number; settingMul: number };
  throwCapTicks: number;
  chunkLengthPx: number;
  maxActiveObjects: number;
  noHazardBeforeM: number;
  /** upward kick (px/s, scaled like a gust) of the double bend, and the spin it needs */
  kinkLiftVy: number; kinkMinSpin: number;
  /** Bouncy: upward speed off the ground; Windrider: gusts that still add speed per throw; Phantom: how far out (px) the
   *  loop swings and the spin it restarts with; Twins: weave speed (rad per tick) */
  bounceVy: number; windRideMax: number; loopPx: number; loopSpin: number; twinRate: number;
  /** Froggy: lift and forward push (share of v0) of a hop; Clover: 1 item in N is lucky; Snowflake: items that still speed it up */
  hopVy: number; hopV0: number; luckyOneIn: number; snowMax: number;
  /** gusts: × (1 + gustFarMul) at gustFarPx and beyond (the camera zooms out), capped at gustMaxVy; they die out
   *  gustReturnDecayMul × faster on the way home; a downdraft fades to nothing between these two heights */
  gustFarMul: number; gustFarPx: number; gustMaxVy: number; gustReturnDecayMul: number; windRideLiftMul: number; gustCushionPx: readonly [number, number];
  /** E22: on the way home a lift fades out inside this distance of the hand */
  gustReturnCushionPx: number;
  slowMo: { relicScale: number; relicRealSec: number };
}

export type StatKey =
  | 'armSpeed' | 'turnPull' | 'spinDecay' | 'hover' | 'cdx'
  | 'goodTicks' | 'perfectTicks' | 'reachPx' | 'pickupRadiusPx' | 'massMul';
export type StatSpec = { stat: StatKey; from: number; to: number } | { stat: StatKey; table: readonly number[] };
export interface UpgradeDef {
  id: UpgradeId;
  /** locked (while at level 0) until this upgrade has a level */
  requires?: UpgradeId;
  nameKey: string;
  maxLevel: number;
  /** round(base × (lv + 1)^exp × geo^lv); from level `lateFrom` on each level grows by `lateGeo` instead of `geo` */
  cost: { base: number; exp: number; geo: number; lateFrom: number; lateGeo: number };
  stats: readonly StatSpec[];
  icon: string;
}
/** cosmetic trail (PRD §8: no stats); unlock 'order' = an order reward (T16 binds the orders) */
export interface TrailDef { id: TrailId; nameKey: string; unlock: 'order' | null; colors: string[] }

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
export interface WindOfDayDef {
  id: WindOfDayIdT;
  nameKey: string;
  mods: Partial<{ v0Mul: number; gustMul: number; coinMul: number; sagMul: number; fruitValueMul: number }>;
  /** C3: the day's one-line goal for this wind (paid once per UTC day, coins = rewardFraction × cheapest next) */
  goal: WindGoalDef;
}
export type WindGoalMetric = 'catches' | 'streak' | 'itemsOneThrow';
export interface WindGoalDef { metric: WindGoalMetric; target: number; textKey: string }
export type RelicStat = 'sag' | 'v0' | 'reach' | 'coins' | 'spinDecay';
export interface RelicDef {
  id: import('./ids').RelicId;
  atM: number;
  completionPct: 20 | 40 | 60 | 80 | 100;
  /** permanent bonus once retrieved */
  bonus: { stat: RelicStat; mul: number };
  nameKey: string;
}
export type BiomeWindKind = 'none' | 'gusts' | 'seaBands' | 'updraftColumns';
export interface BiomePalette { skyTop: string; skyBottom: string; far: string; mid: string; near: string; ground: string; accent: string }
export interface BiomeCore {
  id: BiomeId; nameKey: string; startM: number; endM: number | null; coinMul: number; sagMul: number;
  relic: RelicDef | null;
  /** gusts: spawned gust zones (strength = impulse px/s); seaBands: ±strength px/s² in seeded 50 m bands;
   *  updraftColumns: seeded columns (one per chunk) that hold sag × updraft for their width */
  wind: { kind: BiomeWindKind; strength: number };
  palette: BiomePalette;
  spawn: SpawnTable;
}
export interface SpawnTable {
  /** expected count per 100 m chunk (BALANCE §4.2) */
  perChunk: Partial<Record<ObjectKind, number>>;
  /** heights: [HAND.y + min, HAND.y + maxFrac × arc(x)] */
  bandAboveHandPx: [number, number];
  /** goldenAcorn ≤ 1 per 2 chunks */
  rare?: Partial<Record<ObjectKind, { maxPerChunks: number }>>;
  /** IMPROVEMENTS E15: fruit laid out in lines and arcs of `size` (their own hash, after the scattered loot) */
  clusters?: ClusterSpec;
}
export interface ClusterSpec {
  /** expected clusters per 100 m chunk */
  perChunk: number;
  /** a cluster is one kind, picked from this list (repeat a kind to weight it) */
  kinds: ObjectKind[];
  /** fruit per cluster [min, max] and the gap between centres (px) */
  size: [number, number];
  gapPx: number;
}
export type ObjectEffect =
  | { type: 'haul' }
  | { type: 'spinAdd'; amount: number }
  | { type: 'sagMul'; mul: number; ticks: number; liftVy: number }
  | { type: 'vxMul'; mul: number }
  | { type: 'gust'; vyImpulse: number; decaySec: number }
  | { type: 'relic' }
  | { type: 'item' };
export interface ObjectDef {
  kind: ObjectKind;
  /** 'band' = a vertical strip (gust zone): any height inside ±radiusPx of x */
  shape: 'circle' | 'band';
  radiusPx: number;
  coins: number;
  mass: number;
  effect: ObjectEffect;
  hazard: boolean;
  stacksOnBlade: boolean;
}

/** IMPROVEMENTS B1: a one-time distance marker between relics, paid once when a caught throw first passes it */
export interface MilestoneDef {
  atM: number;
  coins: number;
}

export interface EconomyDef {
  /** the first upgrade's entry price while no upgrade is bought (BALANCE §6b) */
  starter: { id: UpgradeId; price: number };
  coinPerM: number; pbPerM: number; mistyMul: number;
  catchMul: { perfect: number; good: number };
  clutch: { spinBelow: number; mul: number };
  /** scale on distance + pocket coins */
  haulMul: number;
  /** catch combo multipliers by catches in a row before this one */
  combo: readonly number[];
  firstCatchMin: number;
  tailwind: { v0Mul: number; throws: number; priceFraction: number; priceMin: number };
  fetch: { recoverFraction: number; minDroppedAbs: number; minDroppedFraction: number; priceFraction: number; priceMin: number; cooldownSec: number };
  doubleRun: { minRunBank: number; skipRuns: number };
  basket: { fraction: number; perStreakDay: number; maxStreakDays: number };
  midgame: { minSessionSec: number; minRunsFirstSession: number };
}

export interface Loadout {
  levels: Record<UpgradeId, number>;
  model: ModelId;
  streak: number;          // consecutive catches before this throw (this run)
  tailwind: boolean;
  windOfDay: WindOfDayIdT;
  relics: import('./ids').RelicId[];
  bestM: number;
  throwIndex: number;      // lifetime, drives assist
  treasure?: boolean;      // the first treasure rides on this throw (meta/Treasure)
  assistSetting: boolean;
  /** E7 ①: the Launch Pad item that rides out at the front of the queue (null/absent: none) */
  startItem?: import('./items').ItemId | null;
  /** E7 ⑤: Swap unlocked (front ↔ next in flight) */
  swap?: boolean;
  /** E25: unused items snagged on the last throw's way home, queued behind startItem */
  carry?: import('./items').ItemId[];
  /** E28: the mid-game run event on for this throw */
  event?: import('./events').RunEventId | null;
}

export type ObjectKindT = ObjectKind;
export type ObjectKind = 'apple' | 'pear' | 'melon' | 'gem' | 'goldenAcorn' | 'whirlFeather' | 'updraftRing'
  | 'dandelionCloud' | 'kiteString' | 'gustZone' | 'relic' | 'star' | 'comet' | 'capsule' | 'planetGem';
export interface HaulItem { kind: ObjectKind; coins: number; effMass: number; atM: number; leg: 'out' | 'return'; treasure?: true }
export interface ThrowResult {
  seed: number;
  endReason: 'caught' | 'ground' | 'stall' | 'passed' | 'cap';
  caught: boolean;
  quality?: 'perfect' | 'good';
  clutch: boolean;
  distanceM: number;
  perBiomeM: Record<import('./ids').BiomeId, number>;
  haul: HaulItem[];
  relic?: import('./ids').RelicId;
  perfectThrow: boolean;
  stretchTicks: number;
  spinAtEnd: number;
  ticks: number;
  /** IMPROVEMENTS E17: the altitude tier this throw reached (0..8) */
  tier?: number;
  missDetail?: { sagPx: number; reachPx: number; ticksToHand?: number; whiffTicksToHand?: number };
}

/** E8: a break wall on the out leg (data/walls.ts) */
export interface WallDef {
  id: 'fence' | 'clouds' | 'glass';
  atM: number;
  /** smashed only if the blade would still fly at least this far past it (vx² / 2·turnAcc) */
  minRemM: number;
}
