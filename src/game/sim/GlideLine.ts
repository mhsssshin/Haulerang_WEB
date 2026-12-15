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
  return { sagMul: biomeAtM(st.x / TUNING.pxPerM).sagMul * (WIND_OF_DAY[st.windOfDay].mods.sagMul ?? 1) };
}
const UPDRAFT = OBJECTS.updraftRing.effect;
const UPDRAFT_SAG_MUL = UPDRAFT.type === 'sagMul' ? UPDRAFT.mul : 1;
/** gust impulse decays to ~0 in 0.5 s (BALANCE §4.1) */
const GUST_DECAY_PER_TICK = Math.exp(-FIXED_DT / 0.1);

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
  return TUNING.hand.y + arcPx(st.maxX) * Math.sin((Math.PI / 2) * progress) * (ret ? TUNING.returnArcMul : 1)
    - sag * (ret ? 1 : TUNING.outSagMul);
}

/** One tick of vertical tracking (OUT/RETURN). */
export function stepVertical(st: ThrowState, env: GlideEnv = glideEnv(st)): void {
  st.sagPx = sagPx(st.m, st.stats.hover, st.s, env.sagMul, st.updraftTicks > 0);
  const track = Math.max(-TUNING.maxVy, Math.min(TUNING.maxVy, (yTarget(st, env) - st.y) * TUNING.kTrack));
  st.vy = track + st.gustVy;
  st.y += st.vy * FIXED_DT;
  st.gustVy *= GUST_DECAY_PER_TICK;
  if (Math.abs(st.gustVy) < 1e-3) st.gustVy = 0;
  if (st.updraftTicks > 0) st.updraftTicks--;
}
