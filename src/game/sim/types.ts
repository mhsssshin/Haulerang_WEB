// Sim state and I/O (DATA_SCHEMAS sim I/O, ARCHITECTURE §3.2). ThrowState is plain data: cloneable for Predict,
// hashable for determinism tests, never holds functions or references into data tables.
import type { Loadout, TickInput, HaulItem, ObjectKind } from '../data/types';
import type { ItemId } from '../data/items';
import type { SlotSymbol } from '../data/slot';
import type { Reels, SlotMatch } from './Slot';
import type { ReturnTrace } from './Lift';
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
  /** model behaviours (data/models.ts); 0 / false = none */
  kinkV0: number; bounces: number; fruitMul: number; twinPx: number; windRide: number; rocketV0: number; loopBack: boolean;
  hops: number; shield: boolean; luckyMul: number; snowV0: number; homing: number;
  /** relic bonus on the sag (Grandma's Kite) */
  sagMul: number;
  massMul: number;     // counterweight × model.massMul
  v0Mul: number;       // tailwind × wind of the day
  streakMul: number;   // 1 + min(0.03·streak, 0.30)
}

export interface ThrowState {
  seed: number;
  stats: ResolvedStats;
  /** E28: the run event this throw is flown in (spawns, bank); null = a plain throw */
  event: import('../data/events').RunEventId | null;
  throwIndex: number; /** this throw carries the first treasure */ treasure: boolean; assistSetting: boolean; relics: RelicId[]; windOfDay: WindOfDayIdT;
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
  /** E13: the power slot's reels (null = the classic hold-and-release wind-up, kept for physics tests) */
  reels: Reels | null;
  p: number; perfect: boolean; v0: number;
  x: number; y: number; vx: number; vy: number;
  s: number; m: number; maxX: number;
  stretching: boolean; stretchTicks: number;
  /** horizontal wind acceleration px/s² from the biome (T08); 0 until then */
  windAx: number;
  endReason: EndReason | null;
  quality: CatchQuality | null;
  turned: boolean;
  /** IMPROVEMENTS E21: world x of the latest turn home (0 before it): where the drawn return curve starts */
  turnX: number;
  /** E21/E23: the glide home traced at that turn (null before it); never mutated, so clones share it */
  home: ReturnTrace | null;
  /** per-throw use of the model behaviours */
  kinked: boolean; bounced: number; rocketed: boolean; looped: boolean; windRides: number; hopped: number; snowed: number;
  /** E8: walls smashed this throw (the next one is WALLS[wallsBroken]) */
  wallsBroken: number;
  /** E10: ground bouncer saves used this throw */
  padsUsed: number;
  /** E7: the active-item queue (front fires first) and the timed effects running */
  queue: ItemId[];
  /** E25: parallel to queue: true = snagged on the way home, so it carries to the next throw if still unused */
  kept: boolean[];
  /** IMPROVEMENTS E17: the highest drawn height of this throw (world px) and its tier index (0..8) */
  maxAltPx: number;
  tier: number;
  /** E7 ⑤: the front and the next item may trade places (Swap unlocked) */
  canSwap: boolean;
  magnetTicks: number;
  /** E14: the rocket's sustained burn (ticks left, way out only) */
  rocketTicks: number;
  /** E24: feather sag relief, tri-split clones and the Midas shield (ticks left); the shield's ground save; auto-reel armed */
  featherTicks: number;
  trisplitTicks: number;
  midasTicks: number;
  midasSave: boolean;
  autoReel: boolean;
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
  | { type: 'throw'; p: number; perfect: boolean; v0: number; s0: number; match?: SlotMatch; mul?: number }
  | { type: 'reelStop'; i: number; sym: SlotSymbol }
  | { type: 'stretchStart' } | { type: 'stretchEnd' }
  | { type: 'turn'; distanceM: number }
  | { type: 'wall'; index: number; broke: boolean; needPct: number }
  | { type: 'pad'; x: number; kind: 'cushion' | 'cart' }
  | { type: 'itemGet'; item: ItemId; lost: boolean }
  | { type: 'itemUse'; item: ItemId }
  | { type: 'itemSwap'; front: ItemId }
  | { type: 'tier'; tier: number }
  /** model behaviours firing: second bend, ground bounce, rocket, second chance */
  | { type: 'kink' } | { type: 'bounce' } | { type: 'rocket' } | { type: 'loop' }
  /** hop in the air, hazard shrugged off, lucky item */
  | { type: 'hop' } | { type: 'block' } | { type: 'lucky' }
  | { type: 'stall' }
  /** a bird or a branch met on the way out: hit, slipped past by holding, or blocked (shield, rocket) */
  | { type: 'obstacle'; kind: 'bird' | 'branch'; outcome: 'hit' | 'dodge' | 'block'; x: number }
  | { type: 'snag'; kind: ObjectKind; coins: number; leg: 'out' | 'return'; treasure?: true }
  | { type: 'hazard'; kind: ObjectKind }
  /** the boomerang was thrown up (+1) or down (−1) by a gust zone, updraft ring or updraft column at world x */
  | { type: 'gust'; sign: 1 | -1; x: number }
  | { type: 'relicSnag'; id: RelicId }
  | { type: 'caught'; quality: CatchQuality; clutch: boolean; assisted: boolean }
  | { type: 'whiff'; ticksToHand: number; inReach: boolean }
  | { type: 'missed'; reason: Exclude<EndReason, 'caught'> };
