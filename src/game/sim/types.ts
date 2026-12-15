// Sim state and I/O (DATA_SCHEMAS sim I/O, ARCHITECTURE §3.2). ThrowState is plain data: cloneable for Predict,
// hashable for determinism tests, never holds functions or references into data tables.
import type { Loadout, TickInput, HaulItem, ObjectKind } from '../data/types';
import type { RelicId, WindOfDayIdT } from '../data/ids';

export type { Loadout, TickInput };
export type Phase = 'WINDUP' | 'OUT' | 'RETURN' | 'STALL' | 'CAUGHT' | 'MISSED';
export type EndReason = 'caught' | 'ground' | 'stall' | 'passed' | 'cap';
export type CatchQuality = 'perfect' | 'good';

/** Loadout resolved into the numbers the flight model reads (upgrade levels + model modifiers). */
export interface ResolvedStats {
  armSpeed: number; armMul: number;
  turnPull: number;    // × model.turnMul
  spinDecay: number;   // × model.decayMul
  hover: number; cdx: number;
  goodTicks: number; perfectTicks: number; reachPx: number;
  pickupRadiusPx: number;
  massMul: number;     // counterweight × model.massMul
  v0Mul: number;       // tailwind × wind of the day
  streakMul: number;   // 1 + min(0.03·streak, 0.30)
}

export interface ThrowState {
  seed: number;
  stats: ResolvedStats;
  throwIndex: number; assistSetting: boolean; relics: RelicId[]; windOfDay: WindOfDayIdT;
  /** false = empty world (physics unit tests, BALANCE "no haul" sweeps) */
  world: boolean;
  /** ids of objects already snagged this throw (they never come back) */
  snagged: number[];
  haul: HaulItem[];
  /** relic carried this throw (retrieved only if caught) */
  relic: RelicId | null;
  /** objects in the pool around the boomerang this tick, and the max this throw (budget ≤ 120) */
  activeObjects: number; maxActiveObjects: number;
  phase: Phase;
  /** ticks since createThrow (WINDUP included) */
  tick: number;
  /** ticks since launch (cap counts these) */
  flightTicks: number;
  windTicks: number;
  p: number; perfect: boolean; v0: number;
  x: number; y: number; vx: number; vy: number;
  s: number; m: number; maxX: number;
  stretching: boolean; stretchTicks: number;
  /** horizontal wind acceleration px/s² from the biome (T08); 0 until then */
  windAx: number;
  endReason: EndReason | null;
  quality: CatchQuality | null;
  turned: boolean;
  /** T05: catch judge + vertical */
  whiffLock: number;
  sagPx: number;
  gustVy: number;
  updraftTicks: number;
  lastTicksToHand: number | null;
  /** ticks to hand at the last whiffed catch press (> 0 early, < 0 late); null if no tap */
  whiffTicksToHand: number | null;
}

export type SimEvent =
  | { type: 'windTick'; p: number }
  | { type: 'throw'; p: number; perfect: boolean; v0: number; s0: number }
  | { type: 'stretchStart' } | { type: 'stretchEnd' }
  | { type: 'turn'; distanceM: number }
  | { type: 'stall' }
  | { type: 'snag'; kind: ObjectKind; coins: number; leg: 'out' | 'return' }
  | { type: 'hazard'; kind: ObjectKind }
  | { type: 'relicSnag'; id: RelicId }
  | { type: 'caught'; quality: CatchQuality; clutch: boolean; assisted: boolean }
  | { type: 'whiff'; ticksToHand: number; inReach: boolean }
  | { type: 'missed'; reason: Exclude<EndReason, 'caught'> };
