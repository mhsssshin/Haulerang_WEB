// Seeded chunk spawner (PRD §5.6): the content of a 100 m chunk is a pure function of (throw seed, chunk index, ctx).
// It is keyed to the boomerang's world x — there is deliberately no camera parameter.
import { TUNING } from '../data/tuning';
import { OBJECTS, SPAWN_ORDER, HAUL_KINDS, TREASURE } from '../data/objects';
import { biomeAtM, RELIC_ORDER } from '../data/biomes';
import { mulberry32, hash32 } from '../../core/rng';
import { arcPx } from './GlideLine';
import { liftPx } from './Lift';
import { SPACE, SKY } from '../data/space';
import { ITEMS } from '../data/items';
import { PLANET_GEMS } from '../data/altitude';
import type { ObjectKind, SpawnTable } from '../data/types';
import { EVENT, type RunEventId } from '../data/events';

export interface ChunkCtx {
  /** relics retrieved so far, in order: biome b + 1 is misty until relic b is retrieved */
  relicsRetrieved: number;
  /** E28: the throw's run event (extra loot, appended last) */
  event?: RunEventId | null;
  /** this throw carries the first treasure (meta/Treasure) */
  treasure?: boolean;
}
export interface Spawn { id: number; kind: ObjectKind; x: number; y: number; r: number; band: boolean; gustSign: 1 | -1; /** E25: sky lane loot */ sky?: true; /** E28: golden fruit */ gold?: true; /** the first treasure */ treasure?: true }

/** no objects this close to the thrower (they would be snagged on release) */
export const SPAWN_MIN_X_PX = 150;
/** ids are chunkIndex × ID_STRIDE + n */
export const ID_STRIDE = 1000;
/** the first treasure's id inside chunk 0 */
export const TREASURE_SLOT = 998;
/** the relic's id inside its chunk */
export const RELIC_SLOT = 999;

/** Biome b (2..6) is misty while relic b−1 is not retrieved (PRD §9: hazards only, no coin objects). */
export function isMistyBiome(biomeId: number, relicsRetrieved: number): boolean { return biomeId >= 2 && relicsRetrieved < biomeId - 1; }

export function chunkContent(seed: number, chunkIndex: number, ctx: ChunkCtx): Spawn[] {
  if (chunkIndex < 0) return [];
  const L = TUNING.chunkLengthPx;
  const x0 = chunkIndex * L;
  const biome = biomeAtM(x0 / TUNING.pxPerM);
  const misty = isMistyBiome(biome.id, ctx.relicsRetrieved);
  const rnd = mulberry32(hash32(seed, chunkIndex, 'chunk'));
  const table = biome.spawn;
  const out: Spawn[] = [];
  let n = 0;
  for (const kind of SPAWN_ORDER) {
    const expected = table.perChunk[kind] ?? 0;
    // always draw the same number of randoms per kind, so a table change in one kind cannot shift the others
    const roll = rnd();
    if (expected <= 0) continue;
    let count = Math.floor(expected) + (roll < expected - Math.floor(expected) ? 1 : 0);
    const rare = table.rare?.[kind];
    if (rare) {
      // ≤ 1 per `maxPerChunks` chunks: only the chunk the pair's hash picks may hold one
      const group = Math.floor(chunkIndex / rare.maxPerChunks);
      const pick = hash32(seed, group, 'rare', kind) % rare.maxPerChunks;
      count = chunkIndex % rare.maxPerChunks === pick ? Math.min(1, count) : 0;
    }
    const def = OBJECTS[kind];
    const isCoin = HAUL_KINDS.includes(kind);
    for (let i = 0; i < count; i++) {
      const rx = rnd(), ry = rnd(), rs = rnd();
      const x = x0 + rx * L;
      if (misty && isCoin) continue;
      if (x < SPAWN_MIN_X_PX) continue;
      if (def.hazard && x < TUNING.noHazardBeforeM * TUNING.pxPerM) continue;
      if (def.effect.type === 'gust' && rs < 0.5) continue; // E2: the half that blew down is gone; updrafts keep their old count
      const lo = TUNING.hand.y + table.bandAboveHandPx[0];
      const hi = TUNING.hand.y + table.bandAboveHandPx[1] * arcPx(x);
      out.push({ id: chunkIndex * ID_STRIDE + n++, kind, x, y: lo + ry * Math.max(0, hi - lo), r: def.radiusPx, band: def.shape === 'band', gustSign: 1 }); // E2: updrafts only
    }
  }
  // the next relic (and only that one) stands at its distance; it is snagged by passing it at any height (PRD §9)
  const next = RELIC_ORDER[ctx.relicsRetrieved];
  if (next) {
    const rx = next.atM * TUNING.pxPerM;
    if (rx >= x0 && rx < x0 + L) out.push({ id: chunkIndex * ID_STRIDE + RELIC_SLOT, kind: 'relic', x: rx, y: TUNING.hand.y + arcPx(rx) * 0.5, r: OBJECTS.relic.radiusPx, band: true, gustSign: 1 });
  }
  if (chunkIndex >= SPACE.firstChunk && !misty) n = spaceLoot(seed, chunkIndex, x0, L, out, n);
  n = capsules(seed, chunkIndex, x0, L, table.bandAboveHandPx, out, n);
  if (table.clusters && !misty) n = clusters(seed, chunkIndex, x0, L, table, out, n);
  if (chunkIndex >= PLANET_GEMS.firstChunk && !misty) n = planetGems(seed, chunkIndex, x0, L, out, n);
  if (!misty) n = skyLane(seed, chunkIndex, x0, L, out, n);
  if (ctx.event && !misty) eventLoot(ctx.event, seed, chunkIndex, x0, L, table.bandAboveHandPx, out, n);
  // fixed place, no random draw: the rest of the chunk is exactly what it was without it
  if (ctx.treasure && chunkIndex === 0) out.push({ id: TREASURE_SLOT, kind: TREASURE.kind, x: TREASURE.x, y: TUNING.hand.y + TREASURE.aboveHandPx, r: OBJECTS[TREASURE.kind].radiusPx, band: true, gustSign: 1, treasure: true });
  return out;
}

/** E5: gold stars (and now and then a comet) in the space band — drawn height ≥ SPACE.altPx — from their own hash */
function spaceLoot(seed: number, chunkIndex: number, x0: number, L: number, out: Spawn[], n0: number): number {
  const rnd = mulberry32(hash32(seed, chunkIndex, 'space'));
  const e = SPACE.starsPerChunk, roll = rnd();
  const stars = Math.floor(e) + (roll < e - Math.floor(e) ? 1 : 0);
  const comet = chunkIndex % SPACE.cometEvery === hash32(seed, Math.floor(chunkIndex / SPACE.cometEvery), 'comet') % SPACE.cometEvery;
  let n = n0;
  for (let i = 0; i < stars + (comet ? 1 : 0); i++) {
    const kind = i < stars ? 'star' : 'comet', rx = rnd(), ry = rnd();
    const x = x0 + rx * L;
    const lo = Math.max(TUNING.hand.y + 200, SPACE.altPx - liftPx(x) + SPACE.marginPx);
    const hi = Math.max(lo + SPACE.bandMinPx, TUNING.hand.y + arcPx(x) * SPACE.bandArcMul);
    out.push({ id: chunkIndex * ID_STRIDE + n++, kind, x, y: lo + ry * (hi - lo), r: OBJECTS[kind].radiusPx, band: false, gustSign: 1 });
  }
  return n;
}

/** E7: item capsules in the fruit band (their own hash, after everything else); never in the first metres */
function capsules(seed: number, chunkIndex: number, x0: number, L: number, band: readonly [number, number], out: Spawn[], n0: number): number {
  const rnd = mulberry32(hash32(seed, chunkIndex, 'capsule'));
  const e = ITEMS.capsulesPerChunk, count = Math.floor(e) + (rnd() < e - Math.floor(e) ? 1 : 0);
  let n = n0;
  for (let i = 0; i < count; i++) {
    const x = x0 + rnd() * L, ry = rnd();
    if (x < ITEMS.capsuleMinXPx) continue;
    const lo = TUNING.hand.y + band[0], hi = TUNING.hand.y + band[1] * arcPx(x);
    out.push({ id: chunkIndex * ID_STRIDE + n++, kind: 'capsule', x, y: lo + ry * Math.max(0, hi - lo), r: OBJECTS.capsule.radiusPx, band: false, gustSign: 1 });
  }
  return n;
}

/** IMPROVEMENTS E15: fruit in lines and arcs (their own hash, after everything else, so no older id moves). A cluster
 *  is one kind, `size` long, laid left to right `gapPx` apart along a slanted line or an arc that bows up or down;
 *  it stays inside its chunk and the fruit band, past the first metres. */
function clusters(seed: number, chunkIndex: number, x0: number, L: number, table: SpawnTable, out: Spawn[], n0: number): number {
  const c = table.clusters;
  if (!c) return n0;
  const rnd = mulberry32(hash32(seed, chunkIndex, 'cluster'));
  const e = c.perChunk, count = Math.floor(e) + (rnd() < e - Math.floor(e) ? 1 : 0);
  let n = n0;
  for (let k = 0; k < count; k++) {
    const kind = c.kinds[Math.floor(rnd() * c.kinds.length)] ?? 'apple', len = c.size[0] + Math.floor(rnd() * (c.size[1] - c.size[0] + 1));
    const span = (len - 1) * c.gapPx, sx = x0 + rnd() * Math.max(0, L - span), ry = rnd(), arc = rnd() < 0.5;
    const slope = (rnd() - 0.5) * 0.8, bow = (rnd() < 0.5 ? -1 : 1) * (40 + rnd() * 80);
    if (sx < Math.max(SPAWN_MIN_X_PX, ITEMS.capsuleMinXPx)) continue;
    const mid = sx + span / 2, lo = TUNING.hand.y + table.bandAboveHandPx[0], hi = TUNING.hand.y + table.bandAboveHandPx[1] * arcPx(mid);
    const cy = lo + 80 + ry * Math.max(0, hi - lo - 160);
    for (let i = 0; i < len; i++) {
      const u = len > 1 ? i / (len - 1) : 0.5, x = sx + i * c.gapPx;
      const y = cy + (arc ? bow * Math.sin(Math.PI * u) : slope * (x - mid));
      out.push({ id: chunkIndex * ID_STRIDE + n++, kind, x, y: Math.max(lo, y), r: OBJECTS[kind].radiusPx, band: false, gustSign: 1 });
    }
  }
  return n;
}

/** IMPROVEMENTS E17 ④: planet gems hang at Moon-to-Jupiter drawn heights (their own hash, after everything else) */
function planetGems(seed: number, chunkIndex: number, x0: number, L: number, out: Spawn[], n0: number): number {
  const rnd = mulberry32(hash32(seed, chunkIndex, 'planetGem'));
  const e = PLANET_GEMS.perChunk, count = Math.floor(e) + (rnd() < e - Math.floor(e) ? 1 : 0);
  let n = n0;
  for (let i = 0; i < count; i++) {
    const x = x0 + rnd() * L, alt = PLANET_GEMS.minAltPx + rnd() * (PLANET_GEMS.maxAltPx - PLANET_GEMS.minAltPx);
    out.push({ id: chunkIndex * ID_STRIDE + n++, kind: 'planetGem', x, y: alt - liftPx(x), r: OBJECTS.planetGem.radiusPx, band: false, gustSign: 1 });
  }
  return n;
}

/** IMPROVEMENTS E25: the sky lane, a formation above the fruit band that only a boost reaches (their own hash, after
 *  everything else, so no older id moves): an arc of pears or star coins, or a gem cluster, sometimes with a capsule or
 *  an updraft ring past it. Heights are measured from the band's top at each x, so the lane follows the climb. */
function skyLane(seed: number, chunkIndex: number, x0: number, L: number, out: Spawn[], n0: number): number {
  const rnd = mulberry32(hash32(seed, chunkIndex, 'sky'));
  const spawns = rnd() < SKY.chance, pick = rnd(), rx = rnd(), bonus = rnd();
  if (!spawns) return n0;
  const f = SKY.formations.find((s) => pick < s.upTo) ?? SKY.formations[0];
  const span = (f.count - 1) * SKY.gapPx, sx = x0 + rx * (L - span - SKY.gapPx);
  if (sx < SKY.minXPx) return n0;
  let n = n0;
  const put = (kind: ObjectKind, x: number, above: number): void => {
    out.push({ id: chunkIndex * ID_STRIDE + n++, kind, x, y: TUNING.hand.y + arcPx(x) + above, r: OBJECTS[kind].radiusPx, band: false, gustSign: 1, sky: true });
  };
  for (let i = 0; i < f.count; i++) {
    const u = i / (f.count - 1);
    // a cluster zigzags; a line bows up
    put(f.kind, sx + i * SKY.gapPx, SKY.floorPx + (f.kind === 'gem' ? (i % 2) * SKY.bowPx : SKY.bowPx * Math.sin(Math.PI * u)));
  }
  if (bonus < SKY.capsuleUpTo) put('capsule', sx + span + SKY.gapPx, SKY.floorPx + SKY.bowPx / 2);
  else if (bonus < SKY.ringUpTo) put('updraftRing', sx + span + SKY.gapPx, SKY.floorPx + SKY.bowPx / 2);
  return n;
}

/** E28: the run event's extra loot (their own hash, after everything else, so no older id moves). Gold rush: a line of
 *  golden fruit in the band. Wind fever: an updraft ring with stars above it. The chain event adds nothing here. */
function eventLoot(event: RunEventId, seed: number, chunkIndex: number, x0: number, L: number, band: readonly [number, number], out: Spawn[], n0: number): void {
  if (event === 'chain') return;
  const rnd = mulberry32(hash32(seed, chunkIndex, 'event'));
  const spawns = rnd() < EVENT[event].chance, rx = rnd(), ry = rnd(), pick = rnd();
  if (!spawns) return;
  let n = n0;
  const put = (kind: ObjectKind, x: number, y: number, extra: { gold?: true; sky?: true }): void => {
    out.push({ id: chunkIndex * ID_STRIDE + n++, kind, x, y, r: OBJECTS[kind].radiusPx, band: false, gustSign: 1, ...extra });
  };
  const lo = TUNING.hand.y + band[0], top = (x: number): number => TUNING.hand.y + band[1] * arcPx(x);
  if (event === 'gold') {
    const g = EVENT.gold, sx = x0 + rx * (L - (g.count - 1) * g.gapPx);
    if (sx < SPAWN_MIN_X_PX) return;
    const y = lo + ry * Math.max(0, top(sx) - lo), kind = pick < 0.5 ? 'apple' : 'pear';
    for (let i = 0; i < g.count; i++) put(kind, sx + i * g.gapPx, y, { gold: true });
    return;
  }
  const w = EVENT.wind, sx = x0 + rx * (L - (w.stars + 1) * w.gapPx);
  if (sx < SKY.minXPx) return;
  put('updraftRing', sx, lo + Math.max(0, top(sx) - lo) * w.ringAt, {});
  for (let i = 1; i <= w.stars; i++) put('star', sx + i * w.gapPx, TUNING.hand.y + arcPx(sx + i * w.gapPx) + SKY.floorPx, { sky: true });
}

// Memo of the pure function above: one numeric-keyed map per (seed, relics) context, the 8 most recent kept. The sim
// asks for the 3 chunks around the boomerang every tick (Predict runs 120 ticks on a clone), so lookups must be cheap.
interface ThrowMemo { seed: number; relics: number; event: RunEventId | null; treasure: boolean; chunks: Map<number, Spawn[]> }
const MEMOS: ThrowMemo[] = [];
const MEMO_THROWS = 8;
export function chunkCached(seed: number, chunkIndex: number, ctx: ChunkCtx): readonly Spawn[] {
  let m = MEMOS[0];
  const event = ctx.event ?? null, treasure = ctx.treasure === true;
  if (!m || m.seed !== seed || m.relics !== ctx.relicsRetrieved || m.event !== event || m.treasure !== treasure) {
    const i = MEMOS.findIndex((x) => x.seed === seed && x.relics === ctx.relicsRetrieved && x.event === event && x.treasure === treasure);
    if (i >= 0) { m = MEMOS[i] as ThrowMemo; MEMOS.splice(i, 1); }
    else m = { seed, relics: ctx.relicsRetrieved, event, treasure, chunks: new Map() };
    MEMOS.unshift(m);
    if (MEMOS.length > MEMO_THROWS) MEMOS.pop();
  }
  let v = m.chunks.get(chunkIndex);
  if (!v) { v = chunkContent(seed, chunkIndex, ctx); m.chunks.set(chunkIndex, v); }
  return v;
}
