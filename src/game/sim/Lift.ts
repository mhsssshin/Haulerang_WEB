// The display lift of E1 (render/Altitude), shared with the sim only so the E5 space band can be placed at a fixed
// *drawn* height: objects up there sit at sim y = SPACE.altPx − liftPx(x) and above. Pure maths, no render state.
/** the most the air is lifted far out (world px; 110 m) */
export const LIFT_MAX_PX = 1100;
/** lift slope at the hand: 45° from the lift alone */
export const LIFT_SLOPE = 1;

export function liftPx(x: number): number {
  return x <= 0 ? 0 : LIFT_MAX_PX * (1 - Math.exp(-LIFT_SLOPE * x / LIFT_MAX_PX));
}

/** IMPROVEMENTS E18: below hand height the lift fades out on a square from here, so the return loop's bottom (sim y
 *  ~54), the low fruit band and the bouncers are all drawn down by the ground, the same for everything (no phase) */
export const LIFT_LOW_FROM_PX = 48;

/** drawn height of a sim point (x, y): full lift from hand height up, fading to 0 near the ground (render/Altitude altY;
 *  here too so the E17 altitude tiers are measured where the blade is seen). Rising in y: heights keep their order. */
export function drawnAlt(x: number, y: number, handY: number): number {
  const f = Math.max(0, Math.min(1, (y - LIFT_LOW_FROM_PX) / (handY - LIFT_LOW_FROM_PX)));
  return y + liftPx(x) * f * f;
}
