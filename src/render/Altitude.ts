// Display altitude (IMPROVEMENTS E1): the throw reads as a ~45° climb that swings round high and dives home, with the
// camera riding up and down, while the simulation keeps its glide line untouched (balance, Predict and determinism
// stay exactly as tuned). Everything in the air at world x is drawn liftPx(x) higher: the boomerang and the loot share
// one mapping, so a snag still looks like a snag. The lift fades out below the hand height, so the ground stays at 0
// and a sagging blade still visibly hits it. Render only: nothing here feeds the sim.
import { TUNING } from '../game/data/tuning';

/** the most the air is lifted far out (world px; 110 m) */
export const LIFT_MAX_PX = 1100;
/** lift slope at the hand: 45° from the lift alone (the glide line lags its arc for the first metres, so it adds little there) */
export const LIFT_SLOPE = 1;

export function liftPx(x: number): number {
  return x <= 0 ? 0 : LIFT_MAX_PX * (1 - Math.exp(-LIFT_SLOPE * x / LIFT_MAX_PX));
}

/** drawn height of a sim point (x, y): full lift from hand height up, fading to 0 at the ground */
export function altY(x: number, y: number): number {
  return y + liftPx(x) * Math.max(0, Math.min(1, y / TUNING.hand.y));
}

/** 0 → 1 as the blade nears the turn (|vx| small against its launch speed): the apex swing is drawn bigger, with a ribbon */
export function turnFactor(vx: number, v0: number): number {
  const ref = 0.35 * Math.max(1, Math.min(TUNING.maxVx, v0));
  return Math.max(0, Math.min(1, 1 - Math.abs(vx) / ref));
}
