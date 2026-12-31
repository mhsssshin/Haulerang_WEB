// Catch judge (PRD §6): time-based, so fast and slow returns are equally fair. Judged on a new press (press edge)
// in RETURN; a button held since OUT never catches. Assist rules (§6.2) for the first throws and the setting.
import { TUNING } from '../data/tuning';
import type { ThrowState, CatchQuality } from './types';

/** played ticks until the boomerang reaches the hand x (negative once it has passed): x / (|vx| per tick), a tick on
 *  the way home being returnRate flight steps */
export function ticksToHand(st: ThrowState): number {
  return (st.x - TUNING.hand.x) / (Math.max(Math.abs(st.vx), 1) * TUNING.returnRate / 60);
}
export function inReach(st: ThrowState): boolean { return Math.abs(st.y - TUNING.hand.y) <= st.stats.reachPx; }

export interface CatchWindow { goodTicks: number; perfectTicks: number; perfectAllowed: boolean; autoCatch: boolean }

/** Effective window for this throw: first 10 throws ×2, the assist setting ×1.5 and no PERFECT. */
export function catchWindow(st: ThrowState): CatchWindow {
  const a = TUNING.assist;
  let good = st.stats.goodTicks;
  if (st.throwIndex < a.wideThrows) good *= a.wideMul;
  if (st.assistSetting) good *= a.settingMul;
  return { goodTicks: good, perfectTicks: st.stats.perfectTicks, perfectAllowed: !st.assistSetting, autoCatch: st.throwIndex < a.autoCatchThrows };
}

export type Judgement = { result: CatchQuality; ticksToHand: number } | { result: 'whiff'; ticksToHand: number; inReach: boolean };

/** Judge a press right now. */
export function judgeCatch(st: ThrowState): Judgement {
  const t = ticksToHand(st), reach = inReach(st), w = catchWindow(st);
  if (reach && t >= -TUNING.passTicks && t <= w.goodTicks) {
    const perfect = w.perfectAllowed && Math.abs(t) <= w.perfectTicks;
    return { result: perfect ? 'perfect' : 'good', ticksToHand: t };
  }
  return { result: 'whiff', ticksToHand: t, inReach: reach };
}

/** Tutorial auto-catch: throws 0–2 catch themselves at ticksToHand ≤ 2 (before the pass tolerance runs out). */
export function autoCatchDue(st: ThrowState): boolean {
  if (!catchWindow(st).autoCatch) return false;
  const t = ticksToHand(st);
  return t <= TUNING.assist.autoCatchTicks && t >= -TUNING.passTicks;
}
