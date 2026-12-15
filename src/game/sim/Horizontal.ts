// Horizontal motion (PRD §5.4): turn pull toward the hand ∝ spin / mass, stretch, drag, wind; spin decay; stall.
import { TUNING } from '../data/tuning';
import { FIXED_DT } from '../../config';
import type { ThrowState } from './types';

export function turnAcc(st: ThrowState, stretch: boolean): number {
  // BALANCE §4 returnPullMul: the way home pulls harder and ignores the haul's mass (late throws ≤ 45 s, no 90 s cap);
  // the out leg, so the distance, is unchanged. Haul still costs height (sag) on the way back.
  if (st.phase === 'RETURN') return st.stats.turnPull * st.s * TUNING.returnPullMul;
  // haul weakens the turn with diminishing effect (√m): a heavy haul goes a little further, not twice as far (no cap hits)
  return (st.stats.turnPull * st.s / Math.sqrt(st.m)) * (stretch ? TUNING.stretchTurnMul : 1);
}

/** One tick of OUT/RETURN horizontal motion and spin burn. */
export function stepHorizontal(st: ThrowState, stretch: boolean): void {
  const dt = FIXED_DT;
  st.vx += (-turnAcc(st, stretch) - st.stats.cdx * st.vx + st.windAx) * dt;
  st.vx = Math.max(-TUNING.maxVx, Math.min(TUNING.maxVx, st.vx));
  st.x += st.vx * dt;
  if (st.x > st.maxX) st.maxX = st.x;
  st.s = Math.max(0, st.s - st.stats.spinDecay * (stretch ? TUNING.stretchDecayMul : 1) * st.m * dt);
}

/** STALL: no pull, no glide; falls at stallFallVy with tripled drag. */
export function stepStall(st: ThrowState): void {
  const dt = FIXED_DT;
  st.vx += (-st.stats.cdx * TUNING.stallDragMul * st.vx + st.windAx) * dt;
  st.x += st.vx * dt;
  if (st.x > st.maxX) st.maxX = st.x;
  st.vy = TUNING.stallFallVy;
  st.y += st.vy * dt;
}
