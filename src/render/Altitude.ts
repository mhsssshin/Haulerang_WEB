// Display altitude (IMPROVEMENTS E1): the throw reads as a ~45° climb that swings round high and dives home, with the
// camera riding up and down, while the simulation keeps its glide line untouched (balance, Predict and determinism
// stay exactly as tuned). Everything in the air at world x is drawn liftPx(x) higher: the boomerang and the loot share
// one mapping, so a snag still looks like a snag. The lift fades out below the hand height, so the ground stays at 0
// and a sagging blade still visibly hits it. Render only: nothing here feeds the sim.
import { TUNING } from '../game/data/tuning';
import { drawnAlt } from '../game/sim/Lift';
import { returnAlt, traceReturn, type ReturnTrace } from '../game/sim/ReturnCurve';
import type { ThrowState } from '../game/sim/types';
export { LIFT_MAX_PX, LIFT_SLOPE, liftPx } from '../game/sim/Lift';

/** E21: each throw's glide home, traced once at its turn (again after a loop's second turn) */
const traces = new WeakMap<ThrowState, ReturnTrace>();
function traceOf(st: ThrowState): ReturnTrace {
  let t = traces.get(st);
  if (!t || t.turnX !== st.turnX) { t = traceReturn(st); traces.set(st, t); }
  return t;
}

/** E21: 1 once the throw has turned home (blade, trail, effects and camera then use the return curve; loot stays on altY), 0 on the way out */
export function returnMix(st: ThrowState | null | undefined): number {
  return st && st.turnX > 0 && st.phase !== 'OUT' ? 1 : 0;
}

/** drawn height of a sim point during this throw; `mix` blends from the climb's mapping (0) to the return curve (1) */
export function throwAltY(st: ThrowState | null | undefined, x: number, y: number, mix = returnMix(st)): number {
  const out = altY(x, y);
  return !st || mix <= 0 || st.turnX <= 0 ? out : out + (returnAlt(x, y, TUNING.hand.y, traceOf(st)) - out) * Math.min(1, mix);
}

/** drawn height of a sim point (x, y): full lift from hand height up, fading to 0 at the ground */
export function altY(x: number, y: number): number {
  return drawnAlt(x, y, TUNING.hand.y);
}

/** 0 → 1 as the blade nears the turn (|vx| small against its launch speed): the apex swing is drawn bigger, with a ribbon */
export function turnFactor(vx: number, v0: number): number {
  const ref = 0.35 * Math.max(1, Math.min(TUNING.maxVx, v0));
  return Math.max(0, Math.min(1, 1 - Math.abs(vx) / ref));
}
