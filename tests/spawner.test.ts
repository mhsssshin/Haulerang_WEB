import { test, eq, assert, near } from './lib/t';
import { loadout, IDLE, HOLD, PRESS, RELEASE } from './lib/loadout';
import { chunkContent, isMistyBiome, type Spawn } from '../src/game/sim/ChunkSpawner';
import { applyObject, effMass, activeObjects } from '../src/game/sim/Pickup';
import { createThrow, stepThrow, isOver } from '../src/game/sim/Flight';
import { resolveStats } from '../src/game/sim/stats';
import { OBJECTS, HAUL_KINDS } from '../src/game/data/objects';
import { biomeAtM } from '../src/game/data/biomes';
import { TUNING } from '../src/game/data/tuning';
import { gustKick, returnGust } from '../src/game/sim/GlideLine';
import { ticksToHand, inReach } from '../src/game/sim/Catch';
import { UPDRAFT_COLUMN_HALF_PX } from '../src/game/sim/Wind';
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

test('pickup effects table: haul mass, feather +0.15 (cap 1), dandelion −0.06, updraft 90 ticks, kite vx × 0.85, gust ±1,700 × wind', () => {
  const base = (): ThrowState => { const st = launched(loadout({ levels: { arm: 3 }, relics: ALL_RELICS })); st.s = 0.5; return st; };
  const o = (kind: Spawn['kind'], gustSign: 1 | -1 = 1): Spawn => ({ id: 999999, kind, x: 500, y: 150, r: OBJECTS[kind].radiusPx, band: kind === 'gustZone', gustSign });
  const ev: SimEvent[] = [];
  let st = base(); applyObject(st, o('melon'), ev); near(st.m, 1.06, 1e-12); eq(st.haul.length, 1); eq(st.haul[0]?.coins, 8);
  st = base(); applyObject(st, o('whirlFeather'), ev); near(st.s, 0.65, 1e-12);
  st = base(); st.s = 0.95; applyObject(st, o('whirlFeather'), ev); eq(st.s, 1, 'capped at 1');
  st = base(); applyObject(st, o('dandelionCloud'), ev); near(st.s, 0.44, 1e-12);
  st = base(); applyObject(st, o('updraftRing'), ev); eq(st.updraftTicks, 90);
  st = base(); const vx = st.vx; applyObject(st, o('kiteString'), ev); near(st.vx, vx * 0.85, 1e-9);
  st = base(); applyObject(st, o('gustZone', -1), ev); near(st.gustVy, gustKick(-1700, st.x), 1e-9); near(gustKick(-1700, 0), -1700, 1e-9);
  st = launched(loadout({ windOfDay: 'gusty' })); applyObject(st, o('gustZone'), ev); near(st.gustVy, gustKick(3400, st.x), 1e-9, 'gusty day doubles');
  near(gustKick(1700, 2500), 1700 * 2.2, 1e-9, 'stronger far out'); eq(gustKick(3400, 9000), 4500, 'capped');
  eq(ev.filter((e) => e.type === 'hazard').map((e) => e.type === 'hazard' && e.kind), ['dandelionCloud', 'kiteString', 'gustZone']); // the downdraft only (E22)
  eq(ev.filter((e) => e.type === 'snag').length, 4);
});

test('haul mass: 10 apples at Counterweight 0 vs 8 → 0.05 vs 0.0225 (Featherlight × 0.85 more; E15 halved the apple)', () => {
  const m = (cw: number, model: Loadout['model'] = 'woodie'): number => { const s = resolveStats(loadout({ levels: { counterweight: cw }, model })); return 10 * effMass('apple', s.massMul); };
  near(m(0), 0.05, 1e-12); near(m(8), 0.0225, 1e-12); near(m(8, 'featherlight'), 0.0225 * 0.85, 1e-12);
  const st = launched(loadout({ levels: { counterweight: 8 }, relics: ALL_RELICS }));
  for (let i = 0; i < 4; i++) applyObject(st, { id: i, kind: 'apple', x: 300, y: 120, r: 14, band: false, gustSign: 1 }, []);
  near(st.m, 1 + 4 * 0.00225, 1e-12);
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
  const l = loadout({ levels: { arm: 16, twist: 14, aerofoil: 12, grip: 12, snag: 10, counterweight: 12 }, streak: 10, tailwind: true, relics: ALL_RELICS });
  let best = 0, maxActive = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const st = launched(l, 36, seed);
    while (!isOver(st)) stepThrow(st, IDLE);
    best = Math.max(best, st.maxX / 10); maxActive = Math.max(maxActive, st.maxActiveObjects);
  }
  assert(best >= 2500, `reached ${best.toFixed(0)} m`);
  assert(maxActive > 0 && maxActive <= 120, `max active ${maxActive}`);
});

/** an empty-world throw, optionally hit by one gust at tick `at`; y per flight tick + the state at the hand */
function gusted(levels: Parameters<typeof loadout>[0], at: number | 'turn', base: number): { ys: number[]; end: ThrowState; minY: number } {
  const st = createThrow(1, loadout({ throwIndex: 50, ...levels }), { world: false });
  stepThrow(st, PRESS); for (let i = 1; i < 36; i++) stepThrow(st, HOLD); stepThrow(st, RELEASE);
  const ys: number[] = []; let done = false, minY = Infinity;
  while (!isOver(st) && !(st.phase === 'RETURN' && st.x <= TUNING.hand.x)) {
    // 'turn' = the last moment a gust can hit: just before the boomerang comes about
    if (!done && st.phase === 'OUT' && (at === 'turn' ? st.vx < 12 : ys.length === at)) { done = true; st.gustVy = gustKick(base, st.x); }
    stepThrow(st, IDLE); ys.push(st.y); minY = Math.min(minY, st.y);
  }
  return { ys, end: st, minY };
}

test('gusts are dramatic: an updraft lifts ≥ 150 px, a downdraft drops ≥ 120 px from cruising height; gone within 2.5 s', () => {
  for (const arm of [4, 8, 12]) {
    const lv = { levels: { arm, twist: Math.round(arm * 10 / 12) } }, calm = gusted(lv, 40, 0), up = gusted(lv, 40, 1700), down = gusted(lv, 40, -1700);
    const d = (g: { ys: number[] }): number[] => g.ys.slice(0, calm.ys.length).map((y, i) => y - (calm.ys[i] ?? 0));
    assert(Math.max(...d(up)) >= 150, `arm ${arm} lift ${Math.max(...d(up)).toFixed(0)}`);
    assert(Math.min(...d(down)) <= -120, `arm ${arm} drop ${Math.min(...d(down)).toFixed(0)}`);
    if (calm.ys.length > 190) assert(Math.abs(d(up)[190] ?? 0) < 12, `arm ${arm} after 2.5 s: ${(d(up)[190] ?? 0).toFixed(1)}`);
  }
});

test('gusts are fair: never into the ground by themselves, and never out of the glove\'s reach on arrival', () => {
  for (let arm = 1; arm <= 12; arm++) for (const base of [1700, -1700, 3400, -3400]) {
    const lv = { levels: { arm, twist: Math.round(arm * 10 / 12) } };
    if (gusted(lv, 'turn', 0).end.maxX < TUNING.noHazardBeforeM * TUNING.pxPerM) continue; // gust zones start at 40 m
    for (const at of ['turn', 5, 30] as const) {
      const g = gusted(lv, at, base);
      eq(g.end.endReason, null, `arm ${arm} gust ${base} at ${at}`); assert(g.minY > 30, `arm ${arm} gust ${base}: lowest ${g.minY.toFixed(0)}`);
      const off = Math.abs(g.end.y - gusted(lv, at, 0).end.y);
      assert(off < 25, `arm ${arm} gust ${base} at ${at}: ${off.toFixed(1)} px off at the hand`);
    }
  }
});

test('updraft ring: lifts on the way out, only holds the sag on the way home', () => {
  const ring: Spawn = { id: 999999, kind: 'updraftRing', x: 500, y: 150, r: 34, band: false, gustSign: 1 };
  const st = launched(loadout()), ev: SimEvent[] = [];
  applyObject(st, ring, ev); near(st.gustVy, gustKick(1200, st.x), 1e-9); assert(ev.some((e) => e.type === 'gust' && e.sign === 1), 'gust event');
  st.phase = 'RETURN'; st.gustVy = 0; ev.length = 0; applyObject(st, ring, ev); eq([st.gustVy, st.updraftTicks, ev.filter((e) => e.type === 'gust').length], [0, 90, 0]);
});

const ZONE: Spawn = { id: 999998, kind: 'gustZone', x: 500, y: 150, r: OBJECTS.gustZone.radiusPx, band: true, gustSign: 1 };
const RING: Spawn = { id: 999999, kind: 'updraftRing', x: 500, y: 150, r: OBJECTS.updraftRing.radiusPx, band: false, gustSign: 1 };

/** a throw flown to the first tick of the way home */
function turned(levels: Record<string, number>, model: Loadout['model'] = 'woodie'): ThrowState {
  const st = createThrow(1, loadout({ throwIndex: 50, levels, model }), { world: false });
  stepThrow(st, PRESS); for (let i = 1; i < 36; i++) stepThrow(st, HOLD); stepThrow(st, RELEASE);
  while (st.phase === 'OUT') stepThrow(st, IDLE);
  return st;
}
/** presses once, at the hand */
function catchAtHand(st: ThrowState): void {
  while (!isOver(st)) stepThrow(st, ticksToHand(st) <= 1 ? PRESS : IDLE);
}

test('rising gust on the way home (E22): no lift, never out of reach, a timed catch succeeds; it holds the sag', () => {
  for (const arm of [1, 4, 8, 12]) for (const model of ['woodie', 'windrider'] as const) for (const share of [1, 0.5, 0.2, 0.05]) {
    const levels = { arm, twist: Math.round(arm * 10 / 12) };
    const st = turned(levels, model), calm = turned(levels, model), x = st.x * share, ev: SimEvent[] = [];
    while (!isOver(st) && st.x > x) { stepThrow(st, IDLE); stepThrow(calm, IDLE); }
    applyObject(st, ZONE, ev);
    eq([st.gustVy, st.updraftTicks], [0, 90], `arm ${arm} ${model} at ${share}: sag held, no impulse`);
    eq(ev.map((e) => e.type), ['gust'], 'a gust, not a hazard');
    calm.updraftTicks = st.updraftTicks; // the same sag relief, so only a lift could tell them apart
    while (!isOver(st) && st.x > 0) {
      stepThrow(st, IDLE); stepThrow(calm, IDLE);
      assert(Math.abs(st.y - calm.y) < 1e-9, `arm ${arm} ${model} at ${share}: not lifted (${st.y.toFixed(1)} vs ${calm.y.toFixed(1)})`);
    }
    assert(inReach(st), `arm ${arm} ${model} at ${share}: y ${st.y.toFixed(0)}`);
    catchAtHand(st); eq(st.endReason, 'caught', `arm ${arm} ${model} at ${share}`);
  }
});

test('updraft ring, column and rising gust by the turn (E22): still in reach at the hand, a timed catch succeeds', () => {
  // 'column' renews its lift every tick the boomerang is inside its width, as sim/Wind does
  const bad: string[] = [];
  for (let arm = 0; arm <= 16; arm++) for (const model of ['woodie', 'windrider'] as const) for (const kind of ['ring', 'column', 'gust'] as const) for (const at of [600, 300, 100, 5]) {
    const st = createThrow(1, loadout({ throwIndex: 50, levels: { arm, twist: Math.round(arm * 10 / 12) }, model, windOfDay: 'gusty' }), { world: false });
    stepThrow(st, PRESS); for (let i = 1; i < 36; i++) stepThrow(st, HOLD); stepThrow(st, RELEASE);
    let cx: number | null = null;
    while (st.phase === 'OUT') {
      const near = st.vx < at;
      if (near && cx === null) { cx = st.x + UPDRAFT_COLUMN_HALF_PX; if (kind !== 'column') applyObject(st, kind === 'ring' ? RING : ZONE, []); }
      if (kind === 'column' && cx !== null && Math.abs(st.x - cx) <= UPDRAFT_COLUMN_HALF_PX) { st.updraftTicks = 90; st.gustVy = Math.max(st.gustVy, gustKick(1200, st.x)); }
      stepThrow(st, IDLE);
    }
    while (!isOver(st) && st.x > 0) stepThrow(st, IDLE);
    const y = st.y, reach = inReach(st);
    catchAtHand(st);
    if (!reach || st.endReason !== 'caught') bad.push(`arm ${arm} ${model} ${kind} vx<${at}: y ${y.toFixed(0)} reach ${st.stats.reachPx} ${st.endReason}`);
  }
  eq(bad, []);
});

test('lift near the glove on the way home (E22): faded above the hand, still saves from the ground', () => {
  for (const x of [0, 100, 300, 600, 2000]) near(returnGust(4500, x, TUNING.hand.y), 4500 * Math.min(1, x / TUNING.gustReturnCushionPx), 1e-9, `at ${x}`);
  eq(returnGust(1500, 0, 1), 1500, 'under the hand it still pushes up');
  near(returnGust(4500, 0, TUNING.hand.y - 10), 600, 1e-9, 'but only up to the hand');
  eq(returnGust(-900, 0, 500), -900, 'downdraft untouched');
  // the worst case: a full-strength lift still blowing as it arrives
  const st = turned({ arm: 4, twist: 3 });
  while (!isOver(st) && st.x > 400) stepThrow(st, IDLE);
  while (!isOver(st) && st.x > 0) { st.gustVy = TUNING.gustMaxVy * Math.min(1, st.x / 400); stepThrow(st, IDLE); }
  st.gustVy = 0;
  assert(st.y < TUNING.hand.y + 400, `held down: ${st.y.toFixed(0)}`);
});

test('spawner (E2): no downdrafts anywhere; updrafts keep their old share (about half the gust rolls)', () => {
  let up = 0, rolls = 0;
  for (let seed = 1; seed <= 80; seed++) for (let c = 0; c <= 30; c++) {
    for (const o of chunkContent(seed, c, { relicsRetrieved: 5 })) if (o.kind === 'gustZone') { up++; assert(o.gustSign === 1, `downdraft at seed ${seed} chunk ${c}`); }
    const b = biomeAtM(c * 100), g = b.spawn.perChunk.gustZone ?? 0;
    if (c * 1000 >= 400) rolls += g;
  }
  assert(up > 0, 'updrafts exist');
  assert(up < rolls * 0.75 && up > rolls * 0.25, `updrafts ${up} vs expected rolls ${rolls.toFixed(0)}: about half survive`);
});
