// Vertical "glide line" (PRD §5.5): a readable cartoon model instead of aerodynamics. The boomerang tracks a target
// height made of an arc that grows with distance, minus sag from overload or low spin.
import { TUNING } from '../data/tuning';
import { FIXED_DT } from '../../config';
import { OBJECTS } from '../data/objects';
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

export function arcPx(maxX: number): number { return Math.min(TUNING.arcK * Math.max(0, maxX), TUNING.arcCapPx); }

/** sag = sagK × sagMul × max(0, m / (H·s) − 1); updraft rings scale it by 0.4 */
export function sagPx(m: number, hover: number, s: number, sagMul = 1, updraft = false): number {
  const hs = Math.max(1e-6, hover * s);
  return TUNING.sagK * sagMul * Math.max(0, m / hs - 1) * (updraft ? UPDRAFT_SAG_MUL : 1);
}

export function yTarget(st: ThrowState, env: GlideEnv = glideEnv(st)): number {
  const ret = st.phase === 'RETURN';
  const progress = st.maxX > 0 ? Math.max(0, Math.min(1, st.x / st.maxX)) : 0;
  const sag = sagPx(st.m, st.stats.hover, st.s, env.sagMul, st.updraftTicks > 0);
  const glide = TUNING.hand.y + arcPx(st.maxX) * Math.sin((Math.PI / 2) * progress) * (ret ? TUNING.returnArcMul : 1)
    - sag * (ret ? 1 : TUNING.outSagMul);
  if (!ret) return glide;
  const w = loopWeight(st.maxX);
  return w > 0 ? glide + (loopTarget(st.x, st.maxX, sag) - glide) * w : glide;
}

/** IMPROVEMENTS E18: how much of the return loop a throw of maxX gets (0 for short throws, 1 from loopFrom + loopFull) */
export function loopWeight(maxX: number): number {
  const L = TUNING.returnLoop;
  return Math.max(0, Math.min(1, (maxX - L.loopFromPx) / L.loopFullPx));
}
/** E18: where the climb back to the hand starts (sim x) */
export function loopRiseX(maxX: number): number {
  const L = TUNING.returnLoop;
  return TUNING.hand.x + Math.min(Math.max(L.riseMinPx, L.riseFrac * maxX), L.riseMaxPx, 0.6 * maxX);
}
/** E18: the loop's target height at x — a quarter ellipse down from the turn (vertical, like a real boomerang swinging
 *  round) to a flat bottom at dipPx, an eased climb to hand height − sag by the rise point, then a level glide home.
 *  Pure in (x, maxX, sag): Predict and determinism see the same curve. */
export function loopTarget(x: number, maxX: number, sag: number): number {
  const L = TUNING.returnLoop, handY = TUNING.hand.y;
  const rise = loopRiseX(maxX), bottom = rise + (maxX - rise) * L.bottomFrac, top = handY + arcPx(maxX), end = handY - sag;
  if (x <= rise) return end;
  if (x >= bottom) {
    const s = Math.max(0, Math.min(1, (maxX - x) / Math.max(1, maxX - bottom))); // 0 at the turn → 1 at the bottom
    return L.dipPx + (top - L.dipPx) * (1 - Math.sqrt(Math.max(0, 1 - (1 - s) * (1 - s))));
  }
  const u = (bottom - x) / Math.max(1, bottom - rise); // 0 at the bottom → 1 at the rise point
  return L.dipPx + (end - L.dipPx) * (1 - Math.cos(Math.PI * u)) / 2;
}

/** One tick of vertical tracking (OUT/RETURN). */
export function stepVertical(st: ThrowState, env: GlideEnv = glideEnv(st)): void {
  st.sagPx = sagPx(st.m, st.stats.hover, st.s, env.sagMul, st.updraftTicks > 0);
  const track = Math.max(-TUNING.maxVy, Math.min(TUNING.maxVy, (yTarget(st, env) - st.y) * TUNING.kTrack));
  st.vy = track + gustAt(st.gustVy, st.y);
  st.y += st.vy * FIXED_DT;
  if (st.phase === 'RETURN') st.y += (TUNING.hand.y - st.y) * st.stats.homing; // Pidge steers itself to the glove
  // E18 ②: the loop's bottom skims the ground but never touches it (sag, homing and a spent gust included); the climb
  // and the last approach keep the old rules, so a heavy haul still sags under the glove
  if (st.phase === 'RETURN' && st.y < TUNING.returnLoop.floorPx && st.x > loopRiseX(st.maxX) && loopWeight(st.maxX) > 0) {
    st.y = TUNING.returnLoop.floorPx; if (st.vy < 0) st.vy = 0;
  }
  st.gustVy *= st.phase === 'RETURN' ? GUST_DECAY_RETURN : GUST_DECAY_OUT;
  if (Math.abs(st.gustVy) < 1e-3) st.gustVy = 0;
  if (st.updraftTicks > 0) st.updraftTicks--;
}
