// E10: where the ground bouncers are — a pure function of (seed, chunk), like the spawner, but from its own hash so the
// object stream and its golden snapshots are untouched. Read by the sim (ground contact) and the renderer (drawing).
import { BOUNCER, type BouncerKind } from '../data/bouncers';
import { hash32 } from '../../core/rng';

export interface Bouncer { x: number; kind: BouncerKind }
const CHUNK_PX = 1000;

/** the bouncer in this chunk, or null (no camera parameter: spawning is keyed to world x) */
export function bouncerIn(seed: number, chunk: number): Bouncer | null {
  if (chunk < 0 || chunk > BOUNCER.lastChunk) return null;
  const h = hash32('bouncer', seed, chunk);
  if ((h & 0xffff) / 0x10000 >= BOUNCER.chance) return null;
  const x = chunk * CHUNK_PX + 200 + ((h >>> 16) & 0xff) / 256 * 600;
  if (x < BOUNCER.minXPx) return null;
  return { x, kind: (h >>> 24) & 1 ? 'cart' : 'cushion' };
}
/** the bouncer under world x, if a ground contact there lands on it */
export function bouncerAt(seed: number, x: number): Bouncer | null {
  const b = bouncerIn(seed, Math.floor(x / CHUNK_PX));
  return b && Math.abs(x - b.x) <= BOUNCER.widthPx / 2 ? b : null;
}
