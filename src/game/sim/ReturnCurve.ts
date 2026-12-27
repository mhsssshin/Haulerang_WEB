// IMPROVEMENTS E21: the way home is *drawn* on a y = 2^x curve, from the drawn height of the turn down to the glove.
// The sim's glide line stays as it was; at the turn the glide home is traced once on a clone (Flight keeps it in
// st.home), and every blade point at x is then moved by (curve − traced height), so the blade follows the curve from any
// turn height and anything new (a gust, a heavier haul) still shows as a bump off the curve. The maths is in ./Lift.
import { TUNING } from '../data/tuning';
import { stepThrow, isOver } from './Flight';
import { cloneThrow } from './Predict';
import type { ReturnTrace } from './Lift';
import type { ThrowState, TickInput } from './types';
export { RETURN_EXP_K, returnShape, traceY, returnCurve, returnAlt, type ReturnTrace } from './Lift';

const IDLE: TickInput = { pressed: false, released: false, down: false };

/** Trace the glide home of a throw that has just turned: a clone in empty air with no input. Never touches `st`. */
export function traceReturn(st: ThrowState): ReturnTrace {
  const c = cloneThrow(st);
  c.world = false; c.throwIndex = Number.MAX_SAFE_INTEGER; // no new loot or gusts, and no assisted catch to stop it early
  c.autoReel = false; c.midasSave = false; // E24: nor an item's catch or ground save
  const out: ReturnTrace = { turnX: st.turnX, xs: [c.x], ys: [c.y] };
  for (let n = 0; n < TUNING.throwCapTicks && c.phase === 'RETURN' && !isOver(c) && c.x > TUNING.hand.x; n++) {
    stepThrow(c, IDLE);
    out.xs.push(c.x); out.ys.push(c.y);
  }
  return out;
}
