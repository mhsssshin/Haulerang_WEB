// IMPROVEMENTS E21: the way home is *drawn* on a y = 2^x curve, from the drawn height of the turn down to the glove.
// The sim's glide line stays as it was (balance, Predict, determinism): only where things are drawn changes. At the
// turn the glide home is traced once on a clone; every drawn point at x is then moved by (curve − traced height), so
// the blade follows the curve from any turn height, loot moves with it, and anything new (a gust, a heavier haul)
// still shows as a bump off the curve.
import { TUNING } from '../data/tuning';
import { drawnAlt, liftPx } from './Lift';
import { stepThrow, isOver } from './Flight';
import { cloneThrow } from './Predict';
import type { ThrowState, TickInput } from './types';

/** how sharply the way home bends, the k of the 2^x curve */
export const RETURN_EXP_K = 3;
const IDLE: TickInput = { pressed: false, released: false, down: false };

/** share of the turn's height left when a share `share` of the way home is still to fly (1 at the turn, 0 at the hand) */
export function returnShape(share: number): number {
  return (2 ** (RETURN_EXP_K * Math.max(0, Math.min(1, share))) - 1) / (2 ** RETURN_EXP_K - 1);
}

/** the traced glide home: world x (falling) and sim height, turn first */
export interface ReturnTrace { turnX: number; xs: number[]; ys: number[] }

/** Trace the glide home of a throw that has just turned: a clone in empty air with no input. Never touches `st`. */
export function traceReturn(st: ThrowState): ReturnTrace {
  const c = cloneThrow(st);
  c.world = false; c.throwIndex = Number.MAX_SAFE_INTEGER; // no new loot or gusts, and no assisted catch to stop it early
  const out: ReturnTrace = { turnX: st.turnX, xs: [c.x], ys: [c.y] };
  for (let n = 0; n < TUNING.throwCapTicks && c.phase === 'RETURN' && !isOver(c) && c.x > TUNING.hand.x; n++) {
    stepThrow(c, IDLE);
    out.xs.push(c.x); out.ys.push(c.y);
  }
  return out;
}

/** the traced height at x (held at the ends; a clone that ended short of the hand holds its last height) */
export function traceY(t: ReturnTrace, x: number): number {
  let lo = 0, hi = t.xs.length - 1;
  if (x >= (t.xs[lo] ?? 0)) return t.ys[lo] ?? 0;
  if (x <= (t.xs[hi] ?? 0)) return t.ys[hi] ?? 0;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((t.xs[mid] ?? 0) > x) lo = mid; else hi = mid;
  }
  const x0 = t.xs[lo] ?? 0, x1 = t.xs[hi] ?? 0, y0 = t.ys[lo] ?? 0, y1 = t.ys[hi] ?? 0;
  return x0 === x1 ? y1 : y1 + (y0 - y1) * (x - x1) / (x0 - x1);
}

/** the curve itself at x: from the drawn height of the turn to the traced arrival height (hand height less the sag) */
export function returnCurve(t: ReturnTrace, x: number): number {
  const peak = (t.ys[0] ?? 0) + liftPx(t.turnX), end = traceY(t, TUNING.hand.x);
  return end + (peak - end) * returnShape(x / t.turnX);
}

/** drawn height of a sim point on the way home. The offset equals the lift at the turn (no jump) and is 0 at the hand
 *  (drawn = sim, where catches are judged); it fades out towards the ground, higher up when it is negative, so
 *  heights keep their order and the ground stays the ground. */
export function returnAlt(x: number, y: number, handY: number, t: ReturnTrace): number {
  if (t.turnX <= 0) return drawnAlt(x, y, handY);
  const off = returnCurve(t, x) - traceY(t, x);
  return y + off * Math.max(0, Math.min(1, y / Math.max(handY, -1.1 * off)));
}
