// E28: when a mid-game event is armed, how long it lasts and what the chain event pays. Pure: the game and the balance
// bots share it. Lives in memory only, like the streak — just the coins reach the save.
import { EVENT, EVENT_IDS, type RunEventId } from '../data/events';
import { basketCoins, cheapestNext } from './Economy';
import type { SaveV1 } from '../../core/saveSchema';

export interface RunEvent { id: RunEventId; left: number; catches: number }
export interface EventState {
  current: RunEvent | null;
  /** session ticks so far (the caller counts) */
  ticks: number;
  /** events armed this session */
  fired: number;
  /** runsTotal when the last one was armed; null = none yet */
  lastRun: number | null;
  /** index into EVENT_IDS of the next one; null until the first */
  next: number | null;
}
export function newEventState(): EventState { return { current: null, ticks: 0, fired: 0, lastRun: null, next: null }; }

export interface ArmCtx { runsTotal: number; throwsTotal: number; runThrows: number; daily: boolean }

/** call on every READY; arms an event when one is due */
export function armEvent(e: EventState, c: ArmCtx): RunEventId | null {
  if (e.current || c.daily || c.throwsTotal < EVENT.minThrows) return null;
  if (e.lastRun !== null && c.runsTotal - e.lastRun < EVENT.minRunGap) return null;
  const byRuns = c.runThrows === 0 && c.runsTotal % EVENT.everyRuns === EVENT.everyRuns - 1;
  const byTime = e.fired === 0 && e.ticks >= EVENT.afterTicks;
  if (!byRuns && !byTime) return null;
  const i = e.next ?? Math.floor(c.runsTotal / EVENT.everyRuns) % EVENT_IDS.length;
  const id = EVENT_IDS[i] ?? 'gold';
  e.current = { id, left: EVENT.throws, catches: 0 };
  e.fired++; e.lastRun = c.runsTotal; e.next = (i + 1) % EVENT_IDS.length;
  return id;
}

/** streak steps the throw's event adds to the bank */
export function eventStreakAdd(id: RunEventId | null): number { return id === 'chain' ? EVENT.chain.streakAdd : 0; }

/** a share of the cheapest next upgrade, never over half of today's Daily Basket, never under the floor */
export function chainCoins(s: Pick<SaveV1, 'upgrades' | 'daily'>): number {
  const next = cheapestNext(s.upgrades);
  if (next === null) return EVENT.chain.maxedCoins;
  const cap = Math.floor(basketCoins(s.upgrades, s.daily.loginStreak) / 2);
  return Math.max(EVENT.chain.minCoins, Math.min(cap, Math.round(EVENT.chain.bonusFraction * next)));
}

/** a throw flown with the event ended; returns the chain bonus it earned (0 = none). The caller pays it. */
export function settleEventThrow(e: EventState, flown: RunEventId | null, caught: boolean, s: Pick<SaveV1, 'upgrades' | 'daily'>): number {
  const cur = e.current;
  if (!cur || cur.id !== flown) return 0;
  cur.left--;
  if (caught) cur.catches++;
  if (cur.left > 0) return 0;
  e.current = null;
  return cur.id === 'chain' && cur.catches >= EVENT.throws ? chainCoins(s) : 0;
}
