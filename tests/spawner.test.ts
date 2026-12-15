import { test, eq, assert, near } from './lib/t';
import { loadout, IDLE, HOLD, PRESS, RELEASE } from './lib/loadout';
import { chunkContent, isMistyBiome, type Spawn } from '../src/game/sim/ChunkSpawner';
import { applyObject, effMass, activeObjects } from '../src/game/sim/Pickup';
import { createThrow, stepThrow, isOver } from '../src/game/sim/Flight';
import { resolveStats } from '../src/game/sim/stats';
import { OBJECTS, HAUL_KINDS } from '../src/game/data/objects';
import { biomeAtM } from '../src/game/data/biomes';
import { hash32 } from '../src/core/rng';
import { CHUNK_GOLDEN } from './fixtures/chunkGolden';
import type { ThrowState, SimEvent } from '../src/game/sim/types';
import type { Loadout } from '../src/game/data/types';

const ALL_RELICS: Loadout['relics'] = ['kite', 'weathervane', 'bell', 'sunCompass', 'starLantern'];
function launched(l: Loadout, held = 36, seed = 1): ThrowState {
  const st = createThrow(seed, l); stepThrow(st, PRESS); for (let i = 1; i < held; i++) stepThrow(st, HOLD); stepThrow(st, RELEASE); return st;
}
// type-level: chunkContent's context has no camera field (spawning is keyed to world x, AGENTS §3)
type Ctx = Parameters<typeof chunkContent>[2];
const NO_CAMERA: 'camera' extends keyof Ctx ? false : true = true;

test('spawner: golden snapshots (seeds 1–5 × chunks 0–30, relics 0 and 5); pure; no camera parameter', () => {
  for (const relics of [0, 5]) for (let seed = 1; seed <= 5; seed++) {
    const want = CHUNK_GOLDEN[`r${relics}s${seed}`];
    assert(want !== undefined, 'golden present');
    for (let c = 0; c <= 30; c++) {
      const a = chunkContent(seed, c, { relicsRetrieved: relics }), b = chunkContent(seed, c, { relicsRetrieved: relics });
      eq(JSON.stringify(a), JSON.stringify(b), 'two calls equal');
      eq([a.length, hash32(JSON.stringify(a))], want?.[c], `seed ${seed} chunk ${c} relics ${relics}`);
    }
  }
  assert(NO_CAMERA && chunkContent.length === 3, 'signature (seed, chunkIndex, ctx)');
  eq(chunkContent(1, -1, { relicsRetrieved: 5 }), [], 'nothing behind the thrower');
});

test('spawner: no hazards before 40 m, nothing within 15 m; misty chunks hold no coin objects', () => {
  let hazards = 0, coinsMisty = 0, coinsClear = 0;
  for (let seed = 1; seed <= 60; seed++) for (let c = 0; c <= 30; c++) {
    for (const o of chunkContent(seed, c, { relicsRetrieved: 5 })) {
      assert(o.x >= 150, 'min x'); if (OBJECTS[o.kind].hazard) { hazards++; assert(o.x >= 400, `${o.kind} at ${o.x.toFixed(0)} px`); }
      if (HAUL_KINDS.includes(o.kind)) coinsClear++;
    }
    const b = biomeAtM(c * 100);
    for (const o of chunkContent(seed, c, { relicsRetrieved: 1 })) if (isMistyBiome(b.id, 1) && HAUL_KINDS.includes(o.kind)) coinsMisty++;
  }
  assert(hazards > 0 && coinsClear > 0, 'the world has hazards and coins');
  eq(coinsMisty, 0, 'misty chunks: no coin objects');
  eq([isMistyBiome(1, 0), isMistyBiome(2, 0), isMistyBiome(2, 1), isMistyBiome(3, 1), isMistyBiome(6, 5)], [false, true, false, true, false]);
  // golden acorn: at most one per pair of chunks (biome 5+)
  for (let seed = 1; seed <= 40; seed++) for (let g = 70; g < 90; g++) {
    const n = [0, 1].map((k) => chunkContent(seed, g * 2 + k, { relicsRetrieved: 5 }).filter((o) => o.kind === 'goldenAcorn').length);
    assert((n[0] ?? 0) + (n[1] ?? 0) <= 1, `acorns in chunks ${g * 2},${g * 2 + 1}`);
  }
});

test('pickup effects table: haul mass, feather +0.15 (cap 1), dandelion −0.06, updraft 90 ticks, kite vx × 0.85, gust ±180 × wind', () => {
  const base = (): ThrowState => { const st = launched(loadout({ levels: { arm: 3 }, relics: ALL_RELICS })); st.s = 0.5; return st; };
  const o = (kind: Spawn['kind'], gustSign: 1 | -1 = 1): Spawn => ({ id: 999999, kind, x: 500, y: 150, r: OBJECTS[kind].radiusPx, band: kind === 'gustZone', gustSign });
  const ev: SimEvent[] = [];
  let st = base(); applyObject(st, o('melon'), ev); near(st.m, 1.06, 1e-12); eq(st.haul.length, 1); eq(st.haul[0]?.coins, 8);
  st = base(); applyObject(st, o('whirlFeather'), ev); near(st.s, 0.65, 1e-12);
  st = base(); st.s = 0.95; applyObject(st, o('whirlFeather'), ev); eq(st.s, 1, 'capped at 1');
  st = base(); applyObject(st, o('dandelionCloud'), ev); near(st.s, 0.44, 1e-12);
  st = base(); applyObject(st, o('updraftRing'), ev); eq(st.updraftTicks, 90);
  st = base(); const vx = st.vx; applyObject(st, o('kiteString'), ev); near(st.vx, vx * 0.85, 1e-9);
  st = base(); applyObject(st, o('gustZone', -1), ev); eq(st.gustVy, -180);
  st = launched(loadout({ windOfDay: 'gusty' })); applyObject(st, o('gustZone'), ev); eq(st.gustVy, 360, 'gusty day doubles');
  eq(ev.filter((e) => e.type === 'hazard').map((e) => e.type === 'hazard' && e.kind), ['dandelionCloud', 'kiteString', 'gustZone', 'gustZone']);
  eq(ev.filter((e) => e.type === 'snag').length, 4);
});

test('haul mass: 10 apples at Counterweight 0 vs 8 → 0.10 vs 0.045 (Featherlight × 0.85 more)', () => {
  const m = (cw: number, model: Loadout['model'] = 'woodie'): number => { const s = resolveStats(loadout({ levels: { counterweight: cw }, model })); return 10 * effMass('apple', s.massMul); };
  near(m(0), 0.10, 1e-12); near(m(8), 0.045, 1e-12); near(m(8, 'featherlight'), 0.045 * 0.85, 1e-12);
  const st = launched(loadout({ levels: { counterweight: 8 }, relics: ALL_RELICS }));
  for (let i = 0; i < 4; i++) applyObject(st, { id: i, kind: 'apple', x: 300, y: 120, r: 14, band: false, gustSign: 1 }, []);
  near(st.m, 1 + 4 * 0.0045, 1e-12);
});

test('pickup on both legs; a snagged object never comes back; the throw records its haul', () => {
  let returnLeg = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const st = launched(loadout({ levels: { arm: 4, twist: 3, snag: 3 }, relics: ALL_RELICS }), 36, seed);
    const ids: number[] = []; let ev: SimEvent[] = [];
    while (!isOver(st)) {
      const before = st.snagged.length;
      ev = stepThrow(st, IDLE);
      ids.push(...st.snagged.slice(before));
      for (const o of activeObjects(st)) assert(!st.snagged.includes(o.id), 'snagged objects leave the pool');
    }
    eq(new Set(ids).size, ids.length, `seed ${seed}: no object snagged twice`);
    returnLeg += st.haul.filter((h) => h.leg === 'return').length;
    void ev;
  }
  assert(returnLeg > 0, `return-leg pickups: ${returnLeg}`);
});

test('pool: active objects ≤ 120 throughout a max-upgrade ≥ 2,500 m throw', () => {
  const l = loadout({ levels: { arm: 12, twist: 10, aerofoil: 8, grip: 8, snag: 6, counterweight: 8 }, streak: 10, tailwind: true, relics: ALL_RELICS });
  let best = 0, maxActive = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const st = launched(l, 36, seed);
    while (!isOver(st)) stepThrow(st, IDLE);
    best = Math.max(best, st.maxX / 10); maxActive = Math.max(maxActive, st.maxActiveObjects);
  }
  assert(best >= 2500, `reached ${best.toFixed(0)} m`);
  assert(maxActive > 0 && maxActive <= 120, `max active ${maxActive}`);
});
