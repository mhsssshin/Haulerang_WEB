// Bot policy shape (BALANCE §8). A policy decides from what the player sees: the wind-up meter, the boomerang,
// ticks to hand (the arrival ghost's timing) and its own recent results.
import type { UpgradeId } from '../../src/game/data/ids';

export interface BotMemory {
  /** ticks of stretch the bot currently dares (adapted from its own catches and misses) */
  stretch: number;
  /** last 10 throws: caught? */
  recent: boolean[];
}
export interface Policy {
  name: string;
  /** wind-up ticks held before release (power peaks at 36) */
  /** classic wind-up release tick (unused since the E13 power slot; kept for the policy record) */
  releaseTick(rnd: () => number): number;
  /** catch press offset in ticks to hand (0 = exactly at the hand); null = never press */
  pressOffset(rnd: () => number): number;
  /** chance of an early whiff before the real press */
  whiffChance: number;
  /** stretch adaptation: + after a catch, − after a miss; start delay after launch; cap */
  stretch: { up: number; down: number; delay: number; max: number } | null;
  /** upgrade order at the Workshop */
  shop(levels: Readonly<Record<UpgradeId, number>>, coins: number, mem: BotMemory): UpgradeId | null;
  /** after this many catches in a run with an upgrade affordable, the bot opens the Workshop from READY (ends the run) */
  cashOutAt: number;
  /** stop stretching when the expected arrival sag gets this close to reach (BALANCE §8: 30 px) */
  ghostMarginPx: number;
  /** skilled only (BALANCE §8): every this many stretch ticks, simulate a clone to the hand and stop stretching unless
   *  stretching that much longer still arrives inside reach − ghostMarginPx */
  planEvery?: number;
  /** accepts every rewarded offer the ad rules allow */
  ads: boolean;
}

/** a normal sample (Box–Muller) from a uniform source */
export function normal(rnd: () => number, sd: number): number {
  const u = Math.max(1e-9, rnd()), v = rnd();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) * sd;
}
