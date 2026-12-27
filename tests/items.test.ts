// E7 / E24: active items — capsules (pure placement, seeded contents), a FIFO queue of 3, Space on the way out / the
// item button on either leg, the catch press on the way home never spent on an item, and the six E24 effects with
// their safety rule: no item pushes the blade up on the way home.
import { test, eq, assert } from './lib/t';
import { loadout, IDLE, HOLD, PRESS, RELEASE } from './lib/loadout';
import { createThrow, stepThrow } from '../src/game/sim/Flight';
import { loadItem, useItem, itemFor, pickupRadius, cloneY } from '../src/game/sim/Items';
import { applyObject, stepPickup, coinsOf } from '../src/game/sim/Pickup';
import { inReach } from '../src/game/sim/Catch';
import { predictArrival, cloneThrow } from '../src/game/sim/Predict';
import { chunkContent, chunkCached, type Spawn } from '../src/game/sim/ChunkSpawner';
import { OBJECTS } from '../src/game/data/objects';
import { WALLS } from '../src/game/data/walls';
import { TUNING } from '../src/game/data/tuning';
import { InputQueue } from '../src/core/InputManager';
import { defaultSave, sanitize, parseSave } from '../src/core/saveSchema';
import { ITEMS, ITEM_IDS, ITEM_PRICE, migrateItemId, type ItemId } from '../src/game/data/items';
import { SLOT_PAIR, SLOT_TRIPLE } from '../src/game/data/slot';
import type { ObjectKind } from '../src/game/data/types';
import type { ThrowState, SimEvent } from '../src/game/sim/types';

const TAP = { pressed: true, released: true, down: false };

function launched(model: 'woodie' | 'comet' = 'woodie', seed = 7): ThrowState {
  const st = createThrow(seed, loadout({ model }), { world: false });
  stepThrow(st, PRESS); for (let i = 1; i < 30; i++) stepThrow(st, HOLD); stepThrow(st, RELEASE);
  return st;
}
/** a throw that has just turned for home */
function homing(): ThrowState {
  const st = launched();
  let n = 0; while (st.phase !== 'RETURN' && n++ < 4000) stepThrow(st, IDLE);
  eq(st.phase, 'RETURN');
  st.throwIndex = 100; // no tutorial auto-catch
  return st;
}
function use(st: ThrowState, item: ItemId): SimEvent[] {
  const ev: SimEvent[] = [];
  st.queue = [item]; eq(useItem(st, ev), true);
  return ev;
}
let nextId = 1;
function thing(kind: ObjectKind, x = 0, y = 0): Spawn {
  return { id: nextId++ * 100000, kind, x, y, r: OBJECTS[kind].radiusPx, band: OBJECTS[kind].shape === 'band', gustSign: -1 } as Spawn;
}

test('items: capsules are pure, about capsulesPerChunk a chunk, never before capsuleMinXPx; contents seeded', () => {
  let n = 0, chunks = 0; const kinds = new Set<string>();
  for (let seed = 1; seed <= 300; seed++) for (let c = 0; c <= 8; c++) {
    const a = chunkContent(seed, c, { relicsRetrieved: 0 }).filter((o) => o.kind === 'capsule');
    eq(JSON.stringify(a), JSON.stringify(chunkContent(seed, c, { relicsRetrieved: 0 }).filter((o) => o.kind === 'capsule')), 'pure');
    chunks++; n += a.length;
    for (const o of a) { assert(o.x >= ITEMS.capsuleMinXPx, `x ${o.x}`); kinds.add(itemFor(seed, o.id)); eq(itemFor(seed, o.id), itemFor(seed, o.id), 'seeded'); }
  }
  const rate = n / chunks;
  assert(rate > ITEMS.capsulesPerChunk * 0.75 && rate < ITEMS.capsulesPerChunk * 1.1, `rate ${rate.toFixed(3)}`);
  eq(kinds.size, ITEM_IDS.length, 'every item turns up');
});

test('items (E24): six items; slowmo, rescue and mega are gone from the roster, the prices and the slot', () => {
  eq([...ITEM_IDS].sort(), ['autoreel', 'feather', 'magnet', 'midas', 'rocket', 'trisplit']);
  eq(Object.keys(ITEM_PRICE).sort(), [...ITEM_IDS].sort());
  for (const gone of ['slowmo', 'rescue', 'mega']) assert(!(ITEM_IDS as readonly string[]).includes(gone), gone);
  for (const p of [...Object.values(SLOT_PAIR), ...Object.values(SLOT_TRIPLE)]) for (const i of p.items) assert(ITEM_IDS.includes(i), i);
});

test('items: FIFO queue of 3 — the 4th is lost, the front fires first and the rest move up', () => {
  const st = launched(), ev: SimEvent[] = [];
  for (const it of ['rocket', 'magnet', 'trisplit', 'midas'] as const) loadItem(st, it, ev);
  eq(st.queue, ['rocket', 'magnet', 'trisplit']);
  eq(ev.map((e) => (e.type === 'itemGet' ? e.lost : null)), [false, false, false, true]);
  const vx = st.vx;
  eq(useItem(st, ev), true); eq(st.queue, ['magnet', 'trisplit']);
  assert(st.vx > vx && st.gustVy > 0, 'rocket: faster and up');
  useItem(st, ev); assert(pickupRadius(st) > st.stats.pickupRadiusPx * 2.9, 'magnet widens the reach');
  useItem(st, ev); eq(st.queue, []); eq(useItem(st, ev), false, 'empty queue: nothing');
  for (let i = 0; i < 10; i++) stepThrow(st, IDLE);
  eq([st.magnetTicks, st.trisplitTicks], [ITEMS.magnetTicks - 10, ITEMS.trisplitTicks - 10], 'timed effects count down');
  st.magnetTicks = 1; st.trisplitTicks = 1; stepThrow(st, IDLE);
  eq([pickupRadius(st), st.trisplitTicks], [st.stats.pickupRadiusPx, 0], 'and run out');
});

test('items: Space on the way out fires the item (not Comet\'s rocket); on the way home a press stays the catch', () => {
  const st = launched('comet'), ev: SimEvent[] = [];
  loadItem(st, 'magnet', ev);
  stepThrow(st, TAP);
  eq(st.queue, [], 'the press fired the item'); eq(st.rocketed, false, 'Comet\'s own rocket kept for the next press');
  stepThrow(st, TAP);
  eq(st.rocketed, true, 'with the queue empty the press is the rocket again');
  const r = homing();
  loadItem(r, 'feather', ev);
  stepThrow(r, TAP);
  eq(r.queue, ['feather'], 'a press on the way home never spends the item');
  stepThrow(r, { pressed: false, released: false, down: false, use: true });
  eq(r.queue, [], 'the item button fires it on the way home');
});

test('items: InputQueue — the item button is its own edge (use), never a press', () => {
  const q = new InputQueue();
  q.pushUse(5);
  eq(q.drainForTick(10), { pressed: false, released: false, down: false, use: true });
  eq(q.drainForTick(20), { pressed: false, released: false, down: false });
});

test('rocket (E24): out — burst, spin, burn; it smashes a wall it could not, and the burn ends at the turn', () => {
  const st = launched(); st.s = 0.5;
  const vx = st.vx; use(st, 'rocket');
  assert(st.vx > vx && st.gustVy > 0, 'faster and up');
  eq([st.rocketTicks, st.s], [ITEMS.rocketTicks, 0.5 + ITEMS.rocketSpin]);
  for (let i = 0; i < 60; i++) stepThrow(st, IDLE);
  assert(st.gustVy >= ITEMS.rocketHoldVy * 0.9, 'still rising while it burns');
  for (let i = 0; i < ITEMS.rocketTicks; i++) stepThrow(st, IDLE);
  eq(st.rocketTicks, 0, 'burn over');
  const w = WALLS[0]; assert(!!w, 'a wall');
  const at = (fire: boolean): SimEvent[] => {
    const s = createThrow(7, loadout(), {});
    stepThrow(s, PRESS); stepThrow(s, RELEASE);
    s.world = false; s.x = s.maxX = w!.atM * TUNING.pxPerM - 1; s.y = 600; s.vx = 120; s.s = 1;
    if (fire) { use(s, 'rocket'); s.vx = 120; }
    return stepThrow(s, IDLE);
  };
  const broke = (ev: SimEvent[]): boolean | undefined => { const e = ev.find((x) => x.type === 'wall'); return e?.type === 'wall' ? e.broke : undefined; };
  eq([broke(at(false)), broke(at(true))], [false, true], 'the rocket breaks through what stops a plain throw');
  const t = launched(); use(t, 'rocket'); t.vx = 1; stepThrow(t, IDLE); stepThrow(t, IDLE);
  eq([t.phase, t.rocketTicks], ['RETURN', 0], 'no burn on the way home');
});

test('rocket (E24): on the way home it adds spin only — no upward gust, and the throw stays catchable', () => {
  const st = homing(); st.gustVy = 0;
  assert(predictArrival(st, 4000).willReach, 'catchable before');
  const ref = cloneThrow(st);
  use(st, 'rocket');
  eq([st.gustVy, st.rocketTicks, st.vx, st.y, st.s], [0, 0, ref.vx, ref.y, Math.min(1, ref.s + ITEMS.rocketSpin)]);
  let n = 0;
  while (st.phase === 'RETURN' && st.x > TUNING.hand.x && n++ < 4000) { stepThrow(st, IDLE); assert(st.gustVy <= 0, `gustVy ${st.gustVy}`); }
  assert(st.phase === 'RETURN' && inReach(st), `at the hand: ${st.phase} y ${st.y.toFixed(0)}`);
});

test('items (E24): no item ever raises gustVy on the way home, and none takes the blade out of reach', () => {
  for (let seed = 1; seed <= 12; seed++) for (const item of ITEM_IDS) {
    const st = launched('woodie', seed);
    let n = 0; while (st.phase !== 'RETURN' && n++ < 4000) stepThrow(st, IDLE);
    st.throwIndex = 100;
    if (!predictArrival(st, 4000).willReach) continue;
    const before = st.gustVy;
    use(st, item);
    assert(st.gustVy <= Math.max(0, before), `${item}: gustVy ${before} -> ${st.gustVy}`);
    assert(predictArrival(st, 4000).willReach, `${item} seed ${seed} still arrives in reach`);
  }
});

test('items (E24): under a heavy haul, at any point of the flight, no item turns a catchable throw into a miss', () => {
  const broken: string[] = [];
  let tried = 0;
  for (let seed = 1; seed <= 6; seed++) for (const m of [1, 1.6, 2.5, 4]) for (const at of [30, 90, 150, 240, 360, 480]) {
    const st = launched('woodie', seed); st.throwIndex = 100; st.m = m;
    for (let i = 0; i < at && (st.phase === 'OUT' || st.phase === 'RETURN'); i++) stepThrow(st, IDLE);
    if ((st.phase !== 'OUT' && st.phase !== 'RETURN') || !predictArrival(st, TUNING.throwCapTicks).willReach) continue;
    for (const item of ITEM_IDS) {
      const c = cloneThrow(st); use(c, item); tried++;
      const p = predictArrival(c, TUNING.throwCapTicks);
      if (!p.willReach) broken.push(`${item} seed ${seed} m ${m} tick ${at} ${c.phase}: ${p.endReason ?? `y ${p.arrivalY.toFixed(0)}`}`);
    }
  }
  assert(tried > 100, `tried ${tried}`);
  eq(broken, []);
});

test('rocket (E24): fired at any point of the way out, the blade still comes home into reach', () => {
  for (let seed = 1; seed <= 8; seed++) for (const at of [1, 20, 60, 120, 200]) {
    const st = launched('woodie', seed);
    for (let i = 0; i < at && st.phase === 'OUT'; i++) stepThrow(st, IDLE);
    if (st.phase !== 'OUT') continue;
    st.throwIndex = 100;
    use(st, 'rocket');
    const p = predictArrival(st, TUNING.throwCapTicks);
    assert(p.willReach, `seed ${seed} at ${at}: y ${p.arrivalY.toFixed(0)} ${p.endReason}`);
  }
});

test('magnet (E24): wide reach for 6 s, and the loot it picks up weighs nothing (relic too); hazards get no wider', () => {
  const st = launched(), ev: SimEvent[] = [];
  use(st, 'magnet');
  eq([st.magnetTicks, pickupRadius(st)], [360, st.stats.pickupRadiusPx * 3]);
  applyObject(st, thing('melon'), ev); applyObject(st, thing('relic'), ev);
  eq([st.m, st.haul.length], [1, 2]);
  eq(st.haul.map((h) => h.effMass), [0, 0]);
  st.magnetTicks = 0; applyObject(st, thing('melon'), ev);
  assert(st.m > 1, 'weight is back after');
  // a hazard just outside the plain radius, well inside the magnet's: untouched
  let found = false;
  for (let seed = 1; seed <= 200 && !found; seed++) for (let c = 0; c <= 6 && !found; c++) {
    const objs = chunkCached(seed, c, { relicsRetrieved: 0 });
    for (const o of objs) {
      if (!OBJECTS[o.kind].hazard || o.band) continue;
      const s = createThrow(seed, loadout(), {}); s.phase = 'OUT'; s.magnetTicks = 100;
      s.x = o.x; s.y = o.y + o.r + s.stats.pickupRadiusPx * 2; if (objs.some((q) => q !== o && q.kind === o.kind && Math.abs(q.x - o.x) < 200)) continue;
      const out: SimEvent[] = []; stepPickup(s, s.x, s.y, out);
      assert(!s.snagged.includes(o.id), 'the magnet never pulls a hazard in'); found = true; break;
    }
  }
  assert(found, 'a hazard to test with');
});

test('feather (E24): halves the haul mass (never under 1), adds spin and eases the sag', () => {
  const st = launched(); st.m = 3; st.s = 0.5;
  use(st, 'feather');
  eq([st.m, st.s, st.featherTicks], [1.5, 0.75, ITEMS.featherTicks]);
  const e = launched(); e.m = 1.4; e.s = 0.9; use(e, 'feather');
  eq([e.m, e.s], [1, 1], 'floored at the empty blade, spin capped');
  const a = homing(); a.m = 4; a.s = 0.5; const b = cloneThrow(a);
  use(a, 'feather'); stepThrow(a, IDLE); stepThrow(b, IDLE);
  assert(a.sagPx < b.sagPx * 0.3, `sag ${a.sagPx.toFixed(0)} vs ${b.sagPx.toFixed(0)}`);
});

test('trisplit (E24): the clones collect what the blade misses, weightless; never a hazard', () => {
  let loot = false, hazard = false;
  for (let seed = 1; seed <= 300 && !(loot && hazard); seed++) for (let c = 0; c <= 6; c++) {
    for (const o of chunkCached(seed, c, { relicsRetrieved: 0 })) {
      const isHazard = OBJECTS[o.kind].hazard;
      if (o.band || (isHazard ? hazard : loot || OBJECTS[o.kind].effect.type !== 'haul')) continue;
      const s = createThrow(seed, loadout(), {}); s.phase = 'OUT'; s.trisplitTicks = 100; s.flightTicks = 1; s.x = o.x;
      s.y = o.y - (cloneY(s, 1, 1, 1000) - 1000); // the upper clone on top of it, the blade far below
      const without = cloneThrow(s); without.trisplitTicks = 0;
      stepPickup(without, without.x, without.y, []);
      if (without.snagged.includes(o.id)) continue;
      const ev: SimEvent[] = []; stepPickup(s, s.x, s.y, ev);
      if (isHazard) { assert(!s.snagged.includes(o.id), 'clones pass hazards by'); hazard = true; }
      else { assert(s.snagged.includes(o.id), 'the clone picked it up'); eq([s.m, s.haul.every((h) => h.effMass === 0)], [1, true]); loot = true; }
    }
  }
  assert(loot && hazard, `loot ${loot} hazard ${hazard}`);
});

test('midas (E24): hazards pass by, walls let it through, coins × 2.5', () => {
  const st = launched(), ev: SimEvent[] = [];
  st.gustVy = -900; use(st, 'midas');
  eq([st.midasTicks, st.gustVy], [360, 0]);
  const vx = st.vx, s = st.s;
  for (const k of ['kiteString', 'dandelionCloud', 'gustZone'] as const) applyObject(st, thing(k), ev);
  eq([st.vx, st.s, st.gustVy, ev.filter((e) => e.type === 'block').length], [vx, s, 0, 3]);
  applyObject(st, thing('gem'), ev);
  eq(st.haul[0]?.coins, coinsOf(st, 'gem') * 2.5);
  const w = WALLS[0];
  const m = createThrow(7, loadout(), {});
  stepThrow(m, PRESS); stepThrow(m, RELEASE);
  m.world = false; m.x = m.maxX = w!.atM * TUNING.pxPerM - 1; m.y = 600; use(m, 'midas'); m.vx = 120;
  const out = stepThrow(m, IDLE);
  assert(out.some((e) => e.type === 'wall' && e.broke) && m.vx > 0, 'through without a rebound');
});

test('midas (E24): one ground save — on the way home a hop to glove height, no upward gust', () => {
  const st = homing(); use(st, 'midas');
  st.y = 0.5; st.m = 30; st.padsUsed = 9; st.bounced = 9;
  const ev = stepThrow(st, IDLE);
  eq([st.phase, st.y, st.gustVy, st.midasSave], ['RETURN', TUNING.hand.y, 0, false]);
  assert(ev.some((e) => e.type === 'bounce'), 'saved');
  const o = launched(); use(o, 'midas'); o.y = -100; o.padsUsed = 9; o.bounced = 9;
  stepThrow(o, IDLE);
  eq([o.phase, o.gustVy], ['OUT', TUNING.bounceVy], 'on the way out a real bounce');
  o.y = -100; o.gustVy = 0; stepThrow(o, IDLE);
  eq(o.endReason, 'ground', 'only once');
});

test('autoreel (E24): the catch makes itself, PERFECT, never a whiff, haul coins × 1.5', () => {
  const st = homing(), ev: SimEvent[] = [];
  applyObject(st, thing('gem'), ev);
  const coins = st.haul[0]?.coins ?? 0;
  st.assistSetting = true; // PERFECT even where a press could not score one
  use(st, 'autoreel');
  eq(st.autoReel, true);
  const seen: SimEvent[] = [];
  let n = 0; while (st.phase === 'RETURN' && n++ < 4000) seen.push(...stepThrow(st, n % 20 === 0 ? TAP : IDLE)); // early presses
  eq([st.phase, st.quality, st.y], ['CAUGHT', 'perfect', TUNING.hand.y]);
  assert(!seen.some((e) => e.type === 'whiff' || e.type === 'missed'), 'no whiff, no miss');
  eq(st.haul[0]?.coins, coins * 1.5);
  const far = homing(); far.x = 40; far.y = 700; far.vx = -900; use(far, 'autoreel'); stepThrow(far, IDLE);
  eq([far.phase, far.quality], ['CAUGHT', 'perfect'], 'out of reach at the hand: still reeled in');
  const past = homing(); past.x = -200; past.vx = -900; use(past, 'autoreel'); stepThrow(past, IDLE);
  eq(past.phase, 'CAUGHT', 'even past the hand');
  const out = launched(); use(out, 'autoreel'); out.throwIndex = 100;
  let k = 0; while ((out.phase === 'OUT' || out.phase === 'RETURN') && k++ < 4000) stepThrow(out, IDLE);
  eq([out.phase, out.quality], ['CAUGHT', 'perfect'], 'armed on the way out, caught on the way home');
});

test('items (E24): saves with slowmo, rescue or mega load, and their unlocks carry over', () => {
  eq([migrateItemId('slowmo'), migrateItemId('rescue'), migrateItemId('mega'), migrateItemId('rocket'), migrateItemId('bogus'), migrateItemId('toString'), migrateItemId(null)], ['feather', 'rocket', 'magnet', 'rocket', null, null, null]);
  for (const [old, now] of [['slowmo', 'feather'], ['rescue', 'rocket'], ['mega', 'magnet']] as const) {
    const s = parseSave(JSON.stringify({ v: 1, coins: 5, items: { owned: [old], equipped: old, swap: true } }));
    eq([s.coins, s.items], [5, { owned: [now], equipped: now, swap: true }], old);
    const st = createThrow(3, loadout({ startItem: old as unknown as ItemId }), { world: false });
    eq(st.queue, [now], `${old} start item`);
  }
  eq(sanitize({ items: { owned: ['mega', 'magnet', 'rescue', 'rocket'], equipped: 'mega' } }).items.owned, ['magnet', 'rocket'], 'no duplicates');
  const s = defaultSave(); s.items = { owned: ['midas', 'autoreel'], equipped: 'autoreel', swap: false };
  eq(sanitize(JSON.parse(JSON.stringify(s))).items, s.items, 'round trip');
});
