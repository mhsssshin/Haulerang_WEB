// Pickup (PRD §5.6): the boomerang is a circle of pickupRadius(Snag) swept along its path this tick (no tunnelling
// at 3,000 px/s); objects are circles or vertical bands. Both legs pick; a snagged id never comes back this throw.
import { loadItem, itemFor, pickupRadius, cloneY } from './Items';
import { ITEMS } from '../data/items';
import { EVENT } from '../data/events';
import { TUNING } from '../data/tuning';
import { OBJECTS, TREASURE } from '../data/objects';
import { WIND_OF_DAY } from '../data/windOfDay';
import { chunkCached, ID_STRIDE, type Spawn } from './ChunkSpawner';
import { mulberry32 } from '../../core/rng';
import { RELIC_ORDER } from '../data/biomes';
import { gustKick, takeGust } from './GlideLine';
import { altY, returnMix, throwAltY } from './Lift';
import type { ThrowState, SimEvent } from './types';

/** squared distance from point p to segment a→b */
function segDist2(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
  const k = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  const cx = ax + k * dx - px, cy = ay + k * dy - py;
  return cx * cx + cy * cy;
}

export function hits(o: Spawn, ax: number, ay: number, bx: number, by: number, radius: number, oy: number = o.y): boolean {
  if (o.band) return Math.max(ax, bx) >= o.x - o.r && Math.min(ax, bx) <= o.x + o.r;
  const rr = radius + o.r;
  return segDist2(o.x, oy, ax, ay, bx, by) <= rr * rr;
}

/** objects of the chunks around x that are still in the world (the active pool) */
export function activeObjects(st: ThrowState, x: number = st.x): Spawn[] {
  if (!st.world) return [];
  const L = TUNING.chunkLengthPx, ci = Math.floor(x / L);
  const out: Spawn[] = [];
  for (let c = ci - 1; c <= ci + 1; c++) for (const o of chunkCached(st.seed, c, { relicsRetrieved: st.relics.length, event: st.event, treasure: st.treasure })) if (!st.snagged.includes(o.id)) out.push(o);
  return out;
}

/** effective mass of one picked object: mass × Counterweight massMul × model.massMul (BALANCE §4.1) */
export function effMass(kind: Spawn['kind'], massMul: number): number { return OBJECTS[kind].mass * massMul; }

const UPDRAFT = OBJECTS.updraftRing.effect;
const UPDRAFT_TICKS = UPDRAFT.type === 'sagMul' ? UPDRAFT.ticks : 90;

const FRUIT: readonly Spawn['kind'][] = ['apple', 'pear', 'melon'];
/** coins of one item: fruit × Goldie × Dew Harvest day (PRD §10) */
export function coinsOf(st: ThrowState, kind: Spawn['kind']): number {
  const c = OBJECTS[kind].coins;
  return FRUIT.includes(kind) ? c * st.stats.fruitMul * (WIND_OF_DAY[st.windOfDay].mods.fruitValueMul ?? 1) : c;
}
/** Clover: which items are lucky — a pure function of the throw and the item */
export function isLucky(seed: number, id: number): boolean { return mulberry32((seed ^ Math.imul(id + 1, 0x9e3779b1)) >>> 0)() < 1 / TUNING.luckyOneIn; }
/** Twins: height of the second blade, weaving round the first */
export function twinY(st: ThrowState, flightTicks: number = st.flightTicks, y: number = st.y): number {
  return Math.max(12, y + st.stats.twinPx * Math.sin(flightTicks * TUNING.twinRate));
}

/** Apply one snagged object to the state (effects table, BALANCE §4.1). `weightless`: a tri-split clone picked it up. */
export function applyObject(st: ThrowState, o: Spawn, ev: SimEvent[], weightless = false): void {
  st.snagged.push(o.id);
  const def = OBJECTS[o.kind], e = def.effect;
  const leg = st.phase === 'RETURN' ? 'return' : 'out';
  if ((st.stats.shield || st.midasTicks > 0) && (e.type === 'gust' ? o.gustSign < 0 : def.hazard)) { ev.push({ type: 'block' }); return; }
  const light = weightless || st.magnetTicks > 0; // E24: magnet and clone loot weighs nothing
  const lucky = st.stats.luckyMul > 1 && def.coins > 0 && isLucky(st.seed, o.id);
  // the first treasure has its own value and no weight: the flight is exactly the one without it
  const coins = o.treasure ? TREASURE.coins : coinsOf(st, o.kind) *(lucky ? st.stats.luckyMul : 1) * (st.midasTicks > 0 ? ITEMS.midasCoinMul : 1) * (o.gold ? EVENT.gold.coinMul : 1);
  switch (e.type) {
    case 'haul': {
      const m = light || o.treasure ? 0 : effMass(o.kind, st.stats.massMul) *(o.gold ? EVENT.gold.massMul : 1); // E28
      st.haul.push({ kind: o.kind, coins, effMass: m, atM: o.x / TUNING.pxPerM, leg, ...(o.treasure ? { treasure: true as const } : {}) });
      st.m += m;
      if (st.stats.snowV0 > 0 && st.phase === 'OUT' && st.snowed < TUNING.snowMax) { st.snowed++; st.vx = Math.min(TUNING.maxVx, st.vx + st.stats.snowV0 * Math.min(TUNING.maxVx, st.v0)); }
      if (lucky) ev.push({ type: 'lucky' });
      break;
    }
    case 'spinAdd': st.s = Math.max(0, Math.min(1, st.s + e.amount)); break;
    case 'sagMul':
      st.updraftTicks = e.ticks;
      // the lift itself only on the way out: on the way home it could carry the boomerang past the glove
      if (st.phase === 'OUT') { takeGust(st, Math.max(st.gustVy, gustKick(e.liftVy, st.x))); ev.push({ type: 'gust', sign: 1, x: o.x }); }
      break;
    case 'vxMul': st.vx *= e.mul; break;
    case 'gust': {
      const vy = gustKick(o.gustSign * e.vyImpulse * (WIND_OF_DAY[st.windOfDay].mods.gustMul ?? 1), st.x);
      // a downdraft is still a hazard (a Windrider turns it into a lift)
      if (vy < 0 && st.stats.windRide <= 0) { ev.push({ type: 'gust', sign: takeGust(st, vy), x: o.x }); break; }
      // E22: a rising gust is a bonus: it holds the sag like an updraft ring, and lifts on the way out only
      st.updraftTicks = Math.max(st.updraftTicks, UPDRAFT_TICKS);
      if (st.phase === 'OUT') takeGust(st, vy);
      ev.push({ type: 'gust', sign: 1, x: o.x });
      return;
    }
    case 'item': loadItem(st, itemFor(st.seed, o.id), ev); return; // E7
    case 'relic': {
      const r = RELIC_ORDER[st.relics.length];
      if (!r) break;
      const m = light ? 0 : effMass('relic', st.stats.massMul);
      st.relic = r.id;
      st.haul.push({ kind: 'relic', coins: 0, effMass: m, atM: o.x / TUNING.pxPerM, leg });
      st.m += m;
      ev.push({ type: 'relicSnag', id: r.id });
      return;
    }
  }
  ev.push(def.hazard ? { type: 'hazard', kind: o.kind } : { type: 'snag', kind: o.kind, coins, leg, ...(o.treasure ? { treasure: true as const } : {}) });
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
  const R = pickupRadius(st), R0 = st.stats.pickupRadiusPx; // E7: the magnet widens it for loot, never for hazards
  // E23: on the way home the blade is drawn on the return curve while loot stays on altY, so a touch is judged between
  // those drawn heights; on the way out it stays in sim space
  const home = returnMix(st) > 0;
  const bladeY = (x: number, y: number): number => (home ? throwAltY(st, x, y) : y);
  const y0 = bladeY(ax, ay), y1 = bladeY(st.x, st.y);
  const twin = st.stats.twinPx > 0; // the twin only collects
  const t0 = twin ? bladeY(ax, twinY(st, st.flightTicks - 1, ay)) : 0, t1 = twin ? bladeY(st.x, twinY(st)) : 0;
  // E24: the tri-split clones only collect, like the twin, and what they alone touch weighs nothing
  const clones = st.trisplitTicks > 0 ? ([1, -1] as const).map((side) => [bladeY(ax, cloneY(st, side, st.flightTicks - 1, ay)), bladeY(st.x, cloneY(st, side))] as const) : [];
  for (let c = lo; c <= hi; c++) {
    const objs = chunkCached(st.seed, c, { relicsRetrieved: st.relics.length, event: st.event, treasure: st.treasure });
    total += objs.length;
    for (const o of objs) {
      const oy = home ? altY(o.x, o.y) : o.y;
      const loot = !o.band && !OBJECTS[o.kind].hazard, r = loot ? R : R0;
      const hit = hits(o, ax, y0, st.x, y1, r, oy) || (twin && loot && hits(o, ax, t0, st.x, t1, r, oy));
      const byClone = !hit && loot && clones.some(([c0, c1]) => hits(o, ax, c0, st.x, c1, r, oy));
      if ((hit || byClone) && !st.snagged.includes(o.id)) applyObject(st, o, ev, byClone);
    }
  }
  let gone = 0;
  for (const id of st.snagged) { const c = Math.floor(id / ID_STRIDE); if (c >= lo && c <= hi) gone++; }
  const active = total - gone;
  st.activeObjects = active;
  if (active > st.maxActiveObjects) st.maxActiveObjects = active;
}
