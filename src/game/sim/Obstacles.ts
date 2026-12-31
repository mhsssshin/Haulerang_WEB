// Birds and branches on the way out: where they are is a pure function of (throw seed, chunk, lifetime throw), from
// their own hash, so the object stream and its golden snapshots are untouched. Read by the sim and the renderer.
// They act on the OUT leg only (the way home and the catch are never disturbed). Holding (stretch) slips past.
import { OBSTACLE, type ObstacleKind } from '../data/obstacles';
import { TUNING } from '../data/tuning';
import { WALLS } from '../data/walls';
import { hash32 } from '../../core/rng';
import { arcPx } from './GlideLine';
import { updraftColumnX } from './Wind';
import type { ThrowState, SimEvent } from './types';

export interface Obstacle { kind: ObstacleKind; x: number; y: number; halfPx: number; /** bird: 0..1 of its swing */ phase: number }

/** the obstacle in this chunk, or null */
export function obstacleIn(seed: number, chunk: number, throwIndex: number): Obstacle | null {
  if (chunk < 0 || throwIndex < OBSTACLE.fromThrow) return null;
  const h = hash32('obstacle', seed, chunk);
  if ((h & 0xffff) / 0x10000 >= OBSTACLE.chance) return null;
  const L = TUNING.chunkLengthPx;
  const x = chunk * L + L * 0.2 + ((h >>> 16) & 0xff) / 256 * L * 0.6;
  if (x < OBSTACLE.minM * TUNING.pxPerM) return null;
  if (WALLS.some((w) => Math.abs(x - w.atM * TUNING.pxPerM) < OBSTACLE.wallClearPx)) return null;
  const cx = updraftColumnX(seed, chunk);
  if (cx !== null && Math.abs(x - cx) < OBSTACLE.columnClearPx) return null;
  const kind: ObstacleKind = (h >>> 24) & 1 ? 'bird' : 'branch';
  const j = hash32('obstacleY', seed, chunk);
  const line = TUNING.hand.y + arcPx(x) + OBSTACLE.offsetPx;
  if (kind === 'branch') {
    return { kind, x, y: line + ((j % 1000) / 1000 * 2 - 1) * OBSTACLE.branch.jitterPx, halfPx: OBSTACLE.branch.halfPx, phase: 0 };
  }
  return { kind, x, y: line, halfPx: OBSTACLE.bird.halfPx, phase: (j % 1000) / 1000 };
}

/** obstacles with x in (fromX, toX] */
export function obstaclesBetween(seed: number, throwIndex: number, fromX: number, toX: number): Obstacle[] {
  const L = TUNING.chunkLengthPx, out: Obstacle[] = [];
  for (let c = Math.max(0, Math.floor(fromX / L)); c <= Math.floor(toX / L); c++) {
    const o = obstacleIn(seed, c, throwIndex);
    if (o && o.x > fromX && o.x <= toX) out.push(o);
  }
  return out;
}

/** height of an obstacle at a flight tick: the branch stands still, the bird swings up and down across the path */
export function obstacleY(o: Obstacle, flightTicks: number): number {
  if (o.kind !== 'bird') return o.y;
  return o.y + OBSTACLE.bird.swingPx * Math.sin(2 * Math.PI * (flightTicks / OBSTACLE.bird.periodTicks + o.phase));
}

/** after the blade moved from (ax, ay) this tick: meet what it crossed on the way out */
export function stepObstacles(st: ThrowState, ax: number, ay: number, stretch: boolean, ev: SimEvent[]): void {
  if (!st.world || st.phase !== 'OUT' || st.x <= ax) return;
  for (const o of obstaclesBetween(st.seed, st.throwIndex, ax, st.x)) {
    const y = ay + (st.y - ay) * (o.x - ax) / (st.x - ax);
    if (Math.abs(y - obstacleY(o, st.flightTicks)) > o.halfPx) continue;
    const guarded = st.stats.shield || st.midasTicks > 0 || st.rocketTicks > 0;
    const outcome = guarded ? 'block' : stretch ? 'dodge' : 'hit';
    if (outcome === 'hit') {
      if (o.kind === 'branch') st.vx *= OBSTACLE.branch.vxMul;
      else {
        st.vx *= OBSTACLE.bird.vxMul;
        st.s = Math.max(Math.min(st.s, TUNING.stallSpin + OBSTACLE.spinFloor), st.s - OBSTACLE.bird.spinLoss);
      }
    }
    ev.push({ type: 'obstacle', kind: o.kind, outcome, x: o.x });
  }
}
