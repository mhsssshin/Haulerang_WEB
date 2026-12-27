// Arrival prediction on a clone (PRD §6.1 ghost, bots). Never touches the original state.
import { TUNING } from '../data/tuning';
import { stepThrow, isOver } from './Flight';
import { ticksToHand } from './Catch';
import type { ThrowState, TickInput, EndReason } from './types';

const IDLE: TickInput = { pressed: false, released: false, down: false };

export function cloneThrow(st: ThrowState): ThrowState {
  return { ...st, stats: { ...st.stats }, relics: [...st.relics], snagged: [...st.snagged], haul: st.haul.map((h) => ({ ...h })), queue: [...st.queue], kept: [...st.kept] };
}

export interface Prediction {
  /** height when the boomerang reaches the hand x (or where the clone stopped) */
  arrivalY: number;
  /** ticks from now until arrival (or until the clone stopped) */
  ticks: number;
  /** arrival inside reach */
  willReach: boolean;
  /** true when it got to the hand x within maxTicks */
  arrived: boolean;
  /** if the clone ended (ground/stall/passed/cap/auto-catch) before arriving */
  endReason: EndReason | null;
  sagPx: number;
}

/** Run a clone with no input for ≤ maxTicks until it reaches the hand x. */
export function predictArrival(st: ThrowState, maxTicks = 120): Prediction {
  const c = cloneThrow(st);
  let n = 0;
  const arrivedNow = (): boolean => (c.phase === 'RETURN' || c.phase === 'CAUGHT') && ticksToHand(c) <= 0;
  while (n < maxTicks && !isOver(c) && !arrivedNow()) { stepThrow(c, IDLE); n++; }
  const arrived = arrivedNow() || c.endReason === 'caught';
  return {
    arrivalY: c.y, ticks: n, arrived,
    willReach: arrived && Math.abs(c.y - TUNING.hand.y) <= c.stats.reachPx,
    endReason: c.endReason, sagPx: c.sagPx,
  };
}
