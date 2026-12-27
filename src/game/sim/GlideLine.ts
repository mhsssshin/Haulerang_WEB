// Vertical "glide line" (PRD §5.5): a readable cartoon model instead of aerodynamics. The boomerang tracks a target
// height made of an arc that grows with distance, minus sag from overload or low spin.
import { TUNING } from '../data/tuning';
import { FIXED_DT } from '../../config';
import { OBJECTS } from '../data/objects';
import { ITEMS } from '../data/items';
import { biomeAtM } from '../data/biomes';
import { WIND_OF_DAY } from '../data/windOfDay';
import type { ThrowState } from './types';

/** sag multiplier from the biome under the boomerang (Cloud Isles 0.7) × wind of the day (updraft 0.8) */
export interface GlideEnv { sagMul: number }
export function glideEnv(st: ThrowState): GlideEnv {
  return { sagMul: biomeAtM(st.x / TUNING.pxPerM).sagMul * (WIND_OF_DAY[st.windOfDay].mods.sagMul ?? 1) * st.stats.sagMul };
}
const UPDRAFT = OBJECTS.updraftRing.effect;
const UPDRAFT_SAG_MUL = UPDRAFT.type === 'sagMul' ? UPDRAFT.mul : 1;
const GUST = OBJECTS.gustZone.effect;
/** a gust dies out over decaySec (= 5 time constants, BALANCE §4.1), faster on the way home so a catch stays fair */
const GUST_RATE = 5 / (GUST.type === 'gust' ? GUST.decaySec : 0.5);
const GUST_DECAY_OUT = Math.exp(-FIXED_DT * GUST_RATE), GUST_DECAY_RETURN = Math.exp(-FIXED_DT * GUST_RATE * TUNING.gustReturnDecayMul);

/** vertical speed of a gust of `base` px/s hitting at x: stronger far out, capped */
export function gustKick(base: number, x: number): number {
  const v = base * (1 + TUNING.gustFarMul * Math.min(1, Math.max(0, x) / TUNING.gustFarPx));
  return Math.max(-TUNING.gustMaxVy, Math.min(TUNING.gustMaxVy, v));
}
/** a gust of `vy` takes the boomerang. A Windrider rides every one higher (E2: ×(1 + windRideLiftMul × windRide)) and, on the way out, faster. */
export function takeGust(st: ThrowState, vy: number): 1 | -1 {
  if (st.stats.windRide > 0) {
    vy = Math.abs(vy) * (1 + TUNING.windRideLiftMul * st.stats.windRide);
    if (st.phase === 'OUT' && st.windRides < TUNING.windRideMax) { st.windRides++; st.vx = Math.min(TUNING.maxVx, st.vx + st.stats.windRide * Math.min(TUNING.maxVx, st.v0)); }
  }
  st.gustVy = vy;
  return vy < 0 ? -1 : 1;
}
/** what a gust does at height y: a downdraft runs out near the ground, so it alone never slams the boomerang into it */
export function gustAt(gustVy: number, y: number): number {
  const [lo, hi] = TUNING.gustCushionPx;
  return gustVy < 0 ? gustVy * Math.max(0, Math.min(1, (y - lo) / (hi - lo))) : gustVy;
}

/** E22: on the way home a lift fades out towards the glove, so it never carries the boomerang over it. Below hand
 *  height it still pushes up to the hand (a bounce, a pad or a lift-up saving it from the ground). */
export function returnGust(vy: number, x: number, y: number): number {
  if (vy <= 0) return vy;
  const faded = vy * Math.max(0, Math.min(1, x / TUNING.gustReturnCushionPx));
  return Math.max(faded, Math.min(vy, (TUNING.hand.y - y) / FIXED_DT));
}

export function arcPx(maxX: number): number { return Math.min(TUNING.arcK * Math.max(0, maxX), TUNING.arcCapPx); }

/** sag = sagK × sagMul × max(0, m / (H·s) − 1); updraft rings scale it by 0.4 */
export function sagPx(m: number, hover: number, s: number, sagMul = 1, updraft = false, feather = false): number {
  const hs = Math.max(1e-6, hover * s);
  // E24: the feather's relief is the stronger of the two, never stacked on an updraft's
  return TUNING.sagK * sagMul * Math.max(0, m / hs - 1) * (feather ? ITEMS.featherSagMul : updraft ? UPDRAFT_SAG_MUL : 1);
}

export function yTarget(st: ThrowState, env: GlideEnv = glideEnv(st)): number {
  const ret = st.phase === 'RETURN';
  const progress = st.maxX > 0 ? Math.max(0, Math.min(1, st.x / st.maxX)) : 0;
  const sag = sagPx(st.m, st.stats.hover, st.s, env.sagMul, st.updraftTicks > 0, st.featherTicks > 0);
  // IMPROVEMENTS E20: the way home follows the climb's own curve, arcPx of the distance still to fly, so the drawn
  // path (this plus the display lift) comes down the 45° arc it went up. Pure in the state: Predict sees the same.
  const arc = ret ? arcPx(progress * st.maxX) * TUNING.returnArcMul : arcPx(st.maxX) * Math.sin((Math.PI / 2) * progress);
  return TUNING.hand.y + arc - sag * (ret ? 1 : TUNING.outSagMul);
}

/** E20: the fall of the return arc itself. Tracking alone trails a falling target by vx / kTrack (a fast blade would
 *  sail ~90 px over the glove), so the way home adds the arc's slope on top. None on the flat top or past the hand. */
function arcFall(st: ThrowState): number {
  const onSlope = st.phase === 'RETURN' && st.x > 0 && st.x < st.maxX && TUNING.arcK * st.x < TUNING.arcCapPx;
  return onSlope ? TUNING.arcK * TUNING.returnArcMul * Math.min(0, st.vx) : 0;
}

/** One tick of vertical tracking (OUT/RETURN). */
export function stepVertical(st: ThrowState, env: GlideEnv = glideEnv(st)): void {
  st.sagPx = sagPx(st.m, st.stats.hover, st.s, env.sagMul, st.updraftTicks > 0, st.featherTicks > 0);
  // E20: far out on the way home it falls no steeper than 45° (gently at the turn, where it barely moves forward), so a
  // blade a gust left high glides down onto the arc instead of dropping onto it. Near the hand the limit opens up again:
  // there is no room left to glide, and a gust must never cost the catch.
  const settle = Math.max(0, 1 - Math.max(0, st.x) / TUNING.returnSettlePx);
  const maxFall = st.phase === 'RETURN' ? Math.min(TUNING.maxVy, Math.max(TUNING.returnMinFallVy, -st.vx) + TUNING.maxVy * settle) : TUNING.maxVy;
  const track = Math.max(-maxFall, Math.min(TUNING.maxVy, (yTarget(st, env) - st.y) * TUNING.kTrack + arcFall(st)));
  const gust = gustAt(st.gustVy, st.y);
  st.vy = track + (st.phase === 'RETURN' ? returnGust(gust, st.x, st.y) : gust);
  st.y += st.vy * FIXED_DT;
  if (st.phase === 'RETURN') st.y += (TUNING.hand.y - st.y) * st.stats.homing; // Pidge steers itself to the glove
  st.gustVy *= st.phase === 'RETURN' ? GUST_DECAY_RETURN : GUST_DECAY_OUT;
  if (Math.abs(st.gustVy) < 1e-3) st.gustVy = 0;
  if (st.updraftTicks > 0) st.updraftTicks--;
}
