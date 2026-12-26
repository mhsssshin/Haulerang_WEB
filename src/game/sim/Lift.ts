// The display lift of E1 (render/Altitude), shared with the sim only so the E5 space band can be placed at a fixed
// *drawn* height: objects up there sit at sim y = SPACE.altPx − liftPx(x) and above. Pure maths, no render state.
/** the most the air is lifted far out (world px; 110 m) */
export const LIFT_MAX_PX = 1100;
/** lift slope at the hand: 45° from the lift alone */
export const LIFT_SLOPE = 1;

export function liftPx(x: number): number {
  return x <= 0 ? 0 : LIFT_MAX_PX * (1 - Math.exp(-LIFT_SLOPE * x / LIFT_MAX_PX));
}
