// Display altitude (IMPROVEMENTS E1): the throw reads as a ~45° climb that swings round high and dives home, with the
// camera riding up and down, while the simulation keeps its glide line untouched (balance, Predict and determinism
// stay exactly as tuned). Everything in the air at world x is drawn liftPx(x) higher: the boomerang and the loot share
// one mapping, so a snag still looks like a snag. The lift fades out below the hand height, so the ground stays at 0
// and a sagging blade still visibly hits it. The height maths lives in sim/Lift: E23 pickup on the way home uses it too.
import { TUNING } from '../game/data/tuning';
export { LIFT_MAX_PX, LIFT_SLOPE, liftPx, altY, returnMix, throwAltY } from '../game/sim/Lift';

/** 0 → 1 as the blade nears the turn (|vx| small against its launch speed): the apex swing is drawn bigger, with a ribbon */
export function turnFactor(vx: number, v0: number): number {
  const ref = 0.35 * Math.max(1, Math.min(TUNING.maxVx, v0));
  return Math.max(0, Math.min(1, 1 - Math.abs(vx) / ref));
}
