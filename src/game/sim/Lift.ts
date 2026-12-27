// The display lift of E1 (render/Altitude), shared with the sim only so the E5 space band can be placed at a fixed
// *drawn* height: objects up there sit at sim y = SPACE.altPx − liftPx(x) and above. Pure maths, no render state.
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
