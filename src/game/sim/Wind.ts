// Biome wind (PRD §9, BALANCE §4.3): Lighthouse Cliffs sea-wind bands push ±40 px/s² in seeded 50 m bands;
// Sunstone Canyon updraft columns (one seeded column per chunk) hold the updraft sag multiplier while inside
// and carry the boomerang up on the way out.
// Gusts are spawned gust zones (Pickup). Everything is keyed to the boomerang's world x and the throw seed.
import { TUNING } from '../data/tuning';
import { biomeAtM } from '../data/biomes';
import { OBJECTS } from '../data/objects';
import { hash32 } from '../../core/rng';
import { gustKick, takeGust } from './GlideLine';
import type { ThrowState, SimEvent } from './types';

export const SEA_BAND_PX = 500;
export const UPDRAFT_COLUMN_HALF_PX = 40;
const UPDRAFT = OBJECTS.updraftRing.effect;
const COLUMN_TICKS = UPDRAFT.type === 'sagMul' ? UPDRAFT.ticks : 90;
const COLUMN_LIFT = UPDRAFT.type === 'sagMul' ? UPDRAFT.liftVy : 0;

/** horizontal wind at x for this throw (px/s²) */
export function windAxAt(seed: number, x: number): number {
  const b = biomeAtM(x / TUNING.pxPerM);
  if (b.wind.kind !== 'seaBands') return 0;
  const band = Math.floor(x / SEA_BAND_PX);
  return (hash32(seed, band, 'sea') & 1 ? 1 : -1) * b.wind.strength;
}

/** x of the updraft column in a chunk of an updraft biome, or null */
export function updraftColumnX(seed: number, chunkIndex: number): number | null {
  const x0 = chunkIndex * TUNING.chunkLengthPx;
  if (biomeAtM(x0 / TUNING.pxPerM).wind.kind !== 'updraftColumns') return null;
  return x0 + (hash32(seed, chunkIndex, 'updraft') % 1000) / 1000 * TUNING.chunkLengthPx;
}

export function stepBiomeWind(st: ThrowState, ev?: SimEvent[]): void {
  if (!st.world) { st.windAx = 0; return; }
  st.windAx = windAxAt(st.seed, st.x);
  const cx = updraftColumnX(st.seed, Math.floor(st.x / TUNING.chunkLengthPx));
  if (cx === null || Math.abs(st.x - cx) > UPDRAFT_COLUMN_HALF_PX) return;
  st.updraftTicks = Math.max(st.updraftTicks, COLUMN_TICKS);
  if (st.phase !== 'OUT') return;
  const lift = gustKick(COLUMN_LIFT, st.x);
  if (st.gustVy < lift * 0.8) { takeGust(st, lift); ev?.push({ type: 'gust', sign: 1, x: cx }); } // once per pass …
  st.gustVy = Math.max(st.gustVy, lift); // … while the lift is renewed every tick inside
}
