// Drawn heights: the display lift of E1 and the E21 return curve (render/Altitude). Shared with the sim so the E5 space
// band sits at a fixed *drawn* height (objects up there are at sim y = SPACE.altPx − liftPx(x) and above) and so E23
// pickup on the way home is judged where the player sees it. Pure maths of the throw state, no render state.
import { TUNING } from '../data/tuning';
import type { ThrowState } from './types';

/** the most the air is lifted far out (world px; 110 m) */
export const LIFT_MAX_PX = 1100;
/** lift slope at the hand: 45° from the lift alone */
export const LIFT_SLOPE = 1;

export function liftPx(x: number): number {
  return x <= 0 ? 0 : LIFT_MAX_PX * (1 - Math.exp(-LIFT_SLOPE * x / LIFT_MAX_PX));
}

/** drawn height of a sim point (x, y): full lift from hand height up, fading to 0 at the ground (render/Altitude altY;
 *  here too so the E17 altitude tiers are measured where the blade is seen). Rising in y: heights keep their order.
 *  IMPROVEMENTS E20: the fade is linear — the gentlest one that still draws the ground on the ground — so a blade
 *  sagging a little under the hand never falls off a cliff on screen. */
export function drawnAlt(x: number, y: number, handY: number): number {
  return y + liftPx(x) * Math.max(0, Math.min(1, y / handY));
}

/** how sharply the way home bends, the k of the 2^x curve */
export const RETURN_EXP_K = 3;

/** share of the turn's height left when a share `share` of the way home is still to fly (1 at the turn, 0 at the hand) */
export function returnShape(share: number): number {
  return (2 ** (RETURN_EXP_K * Math.max(0, Math.min(1, share))) - 1) / (2 ** RETURN_EXP_K - 1);
}

/** the traced glide home: world x (falling) and sim height, turn first */
export interface ReturnTrace { turnX: number; xs: number[]; ys: number[] }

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

/** drawn height of a sim point on the climb's mapping: what loot is drawn with on both legs */
export function altY(x: number, y: number): number {
  return drawnAlt(x, y, TUNING.hand.y);
}

/** E21: 1 once the throw has turned home (the blade then follows the return curve; loot stays on altY), 0 on the way out */
export function returnMix(st: ThrowState | null | undefined): number {
  return st && st.turnX > 0 && st.phase !== 'OUT' ? 1 : 0;
}

/** drawn height of the blade during this throw; `mix` blends from the climb's mapping (0) to the return curve (1).
 *  Without a traced way home (the turn tick itself, where the two agree) it is altY. */
export function throwAltY(st: ThrowState | null | undefined, x: number, y: number, mix = returnMix(st)): number {
  const out = altY(x, y);
  return !st || !st.home || mix <= 0 || st.turnX <= 0 ? out : out + (returnAlt(x, y, TUNING.hand.y, st.home) - out) * Math.min(1, mix);
}
