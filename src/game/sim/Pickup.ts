// Pickup (PRD §5.6): the boomerang is a circle of pickupRadius(Snag) swept along its path this tick (no tunnelling
// at 3,000 px/s); objects are circles or vertical bands. Both legs pick; a snagged id never comes back this throw.
import { TUNING } from '../data/tuning';
import { OBJECTS } from '../data/objects';
import { WIND_OF_DAY } from '../data/windOfDay';
import { chunkCached, ID_STRIDE, type Spawn } from './ChunkSpawner';
import { RELIC_ORDER } from '../data/biomes';
import type { ThrowState, SimEvent } from './types';

/** squared distance from point p to segment a→b */
function segDist2(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
  const k = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  const cx = ax + k * dx - px, cy = ay + k * dy - py;
  return cx * cx + cy * cy;
}

export function hits(o: Spawn, ax: number, ay: number, bx: number, by: number, radius: number): boolean {
  if (o.band) return Math.max(ax, bx) >= o.x - o.r && Math.min(ax, bx) <= o.x + o.r;
  const rr = radius + o.r;
  return segDist2(o.x, o.y, ax, ay, bx, by) <= rr * rr;
}

/** objects of the chunks around x that are still in the world (the active pool) */
export function activeObjects(st: ThrowState, x: number = st.x): Spawn[] {
  if (!st.world) return [];
  const L = TUNING.chunkLengthPx, ci = Math.floor(x / L);
  const out: Spawn[] = [];
  for (let c = ci - 1; c <= ci + 1; c++) for (const o of chunkCached(st.seed, c, { relicsRetrieved: st.relics.length })) if (!st.snagged.includes(o.id)) out.push(o);
  return out;
}

/** effective mass of one picked object: mass × Counterweight massMul × model.massMul (BALANCE §4.1) */
export function effMass(kind: Spawn['kind'], massMul: number): number { return OBJECTS[kind].mass * massMul; }

/** Apply one snagged object to the state (effects table, BALANCE §4.1). */
export function applyObject(st: ThrowState, o: Spawn, ev: SimEvent[]): void {
  st.snagged.push(o.id);
  const def = OBJECTS[o.kind], e = def.effect;
  const leg = st.phase === 'RETURN' ? 'return' : 'out';
  switch (e.type) {
    case 'haul': {
      const m = effMass(o.kind, st.stats.massMul);
      st.haul.push({ kind: o.kind, coins: def.coins, effMass: m, atM: o.x / TUNING.pxPerM, leg });
      st.m += m;
      break;
    }
    case 'spinAdd': st.s = Math.max(0, Math.min(1, st.s + e.amount)); break;
    case 'sagMul': st.updraftTicks = e.ticks; break;
    case 'vxMul': st.vx *= e.mul; break;
    case 'gust': st.gustVy = o.gustSign * e.vyImpulse * (WIND_OF_DAY[st.windOfDay].mods.gustMul ?? 1); break;
    case 'relic': {
      const r = RELIC_ORDER[st.relics.length];
      if (!r) break;
      const m = effMass('relic', st.stats.massMul);
      st.relic = r.id;
      st.haul.push({ kind: 'relic', coins: 0, effMass: m, atM: o.x / TUNING.pxPerM, leg });
      st.m += m;
      ev.push({ type: 'relicSnag', id: r.id });
      return;
    }
  }
  ev.push(def.hazard ? { type: 'hazard', kind: o.kind } : { type: 'snag', kind: o.kind, coins: def.coins, leg });
}

/** Snag everything the boomerang swept through between (ax, ay) and its current position; count the active pool
 *  (live objects in the chunks around the boomerang — what the renderer draws). */
export function stepPickup(st: ThrowState, ax: number, ay: number, ev: SimEvent[]): void {
  if (!st.world) return;
  const L = TUNING.chunkLengthPx;
  const ci = Math.floor(st.x / L);
  const lo = Math.min(ci - 1, Math.floor((Math.min(ax, st.x) - 100) / L)), hi = Math.max(ci + 1, Math.floor((Math.max(ax, st.x) + 100) / L));
  // geometry first (cheap), the snagged list only on a hit; the pool size = objects in range − snagged in range
  let total = 0;
  for (let c = lo; c <= hi; c++) {
    const objs = chunkCached(st.seed, c, { relicsRetrieved: st.relics.length });
    total += objs.length;
    for (const o of objs) if (hits(o, ax, ay, st.x, st.y, st.stats.pickupRadiusPx) && !st.snagged.includes(o.id)) applyObject(st, o, ev);
  }
  let gone = 0;
  for (const id of st.snagged) { const c = Math.floor(id / ID_STRIDE); if (c >= lo && c <= hi) gone++; }
  const active = total - gone;
  st.activeObjects = active;
  if (active > st.maxActiveObjects) st.maxActiveObjects = active;
}
