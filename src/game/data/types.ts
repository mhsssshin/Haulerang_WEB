// Content data types (docs/DATA_SCHEMAS.md). Ids live in ./ids.ts. World units: px, px/s, y up, ground y = 0;
// durations in ticks (60/s) unless named …Sec.
import type { BiomeId, ModelId, TrailId, UpgradeId, WindOfDayIdT } from './ids';

export interface TickInput {
  pressed: boolean;   // press began this tick (press edge)
  released: boolean;  // press ended this tick
  down: boolean;      // held at the end of this tick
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
  arcK: number; arcCapPx: number; returnArcMul: number; returnPullMul: number;
  sagK: number; outSagMul: number;
  kTrack: number;
  maxVy: number; maxVx: number;
  passMarginPx: number; passTicks: number; whiffLockTicks: number;
  catchCamTicks: number; catchCamScale: number;
  assist: { autoCatchThrows: number; autoCatchTicks: number; wideThrows: number; wideMul: number; settingMul: number };
  throwCapTicks: number;
  chunkLengthPx: number;
  maxActiveObjects: number;
  noHazardBeforeM: number;
  slowMo: { relicScale: number; relicRealSec: number };
}

export type StatKey =
  | 'armSpeed' | 'turnPull' | 'spinDecay' | 'hover' | 'cdx'
  | 'goodTicks' | 'perfectTicks' | 'reachPx' | 'pickupRadiusPx' | 'massMul';
export type StatSpec = { stat: StatKey; from: number; to: number } | { stat: StatKey; table: readonly number[] };
export interface UpgradeDef {
  id: UpgradeId;
  nameKey: string;
  maxLevel: number;
  cost: { base: number; exp: number; geo: number };
  stats: readonly StatSpec[];
  icon: string;
}
/** cosmetic trail (PRD §8: no stats); unlock 'order' = an order reward (T16 binds the orders) */
export interface TrailDef { id: TrailId; nameKey: string; unlock: 'order' | null; colors: string[] }

export interface ModelDef {
  id: ModelId;
  nameKey: string;
  unlock: { relic: import('./ids').RelicId } | null;
  mods: Partial<{ armMul: number; turnMul: number; decayMul: number; massMul: number }>;
  palette: { body: string; edge: string };
}
export interface WindOfDayDef {
  id: WindOfDayIdT;
  nameKey: string;
  mods: Partial<{ v0Mul: number; gustMul: number; coinMul: number; sagMul: number; fruitValueMul: number }>;
}
export interface RelicDef {
  id: import('./ids').RelicId;
  atM: number;
  completionPct: 20 | 40 | 60 | 80 | 100;
  unlocksModel?: ModelId;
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
}
export type ObjectEffect =
  | { type: 'haul' }
  | { type: 'spinAdd'; amount: number }
  | { type: 'sagMul'; mul: number; ticks: number }
  | { type: 'vxMul'; mul: number }
  | { type: 'gust'; vyImpulse: number; decaySec: number }
  | { type: 'relic' };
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

export interface EconomyDef {
  coinPerM: number; pbPerM: number; mistyMul: number;
  catchMul: { perfect: number; good: number };
  clutch: { spinBelow: number; mul: number };
  streak: { step: number; cap: number };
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
  assistSetting: boolean;
}

export type ObjectKindT = ObjectKind;
export type ObjectKind = 'apple' | 'pear' | 'melon' | 'gem' | 'goldenAcorn' | 'whirlFeather' | 'updraftRing'
  | 'dandelionCloud' | 'kiteString' | 'gustZone' | 'relic';
export interface HaulItem { kind: ObjectKind; coins: number; effMass: number; atM: number; leg: 'out' | 'return' }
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
  missDetail?: { sagPx: number; reachPx: number; ticksToHand?: number; whiffTicksToHand?: number };
}
