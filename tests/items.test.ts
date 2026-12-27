// E7: active items — capsules (pure placement, seeded contents), a FIFO queue of 3, Space on the way out / the item
// button on either leg, and the catch press on the way home never spent on an item.
import { test, eq, assert } from './lib/t';
import { loadout, IDLE, HOLD, PRESS, RELEASE } from './lib/loadout';
import { createThrow, stepThrow } from '../src/game/sim/Flight';
import { loadItem, useItem, itemFor, pickupRadius } from '../src/game/sim/Items';
import { chunkContent } from '../src/game/sim/ChunkSpawner';
import { InputQueue } from '../src/core/InputManager';
import { ITEMS, ITEM_IDS } from '../src/game/data/items';
import type { ThrowState, SimEvent } from '../src/game/sim/types';

function launched(model: 'woodie' | 'comet' = 'woodie'): ThrowState {
  const st = createThrow(7, loadout({ model }), { world: false });
  stepThrow(st, PRESS); for (let i = 1; i < 30; i++) stepThrow(st, HOLD); stepThrow(st, RELEASE);
  return st;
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

test('items: FIFO queue of 3 — the 4th is lost, the front fires first and the rest move up', () => {
  const st = launched(), ev: SimEvent[] = [];
  for (const it of ['rocket', 'magnet', 'mega', 'slowmo'] as const) loadItem(st, it, ev);
  eq(st.queue, ['rocket', 'magnet', 'mega']);
  eq(ev.map((e) => (e.type === 'itemGet' ? e.lost : null)), [false, false, false, true]);
  const vx = st.vx;
  eq(useItem(st, ev), true); eq(st.queue, ['magnet', 'mega']);
  assert(st.vx > vx && st.gustVy > 0, 'rocket: faster and up');
  useItem(st, ev); assert(pickupRadius(st) > st.stats.pickupRadiusPx * 2.9, 'magnet widens the reach');
  useItem(st, ev); eq(st.queue, []); eq(useItem(st, ev), false, 'empty queue: nothing');
  for (let i = 0; i < 10; i++) stepThrow(st, IDLE);
  eq([st.magnetTicks, st.megaTicks], [ITEMS.magnetTicks - 10, ITEMS.megaTicks - 10], 'timed effects count down');
  st.magnetTicks = 1; st.megaTicks = 1; stepThrow(st, IDLE);
  eq(pickupRadius(st), st.stats.pickupRadiusPx, 'and run out');
});

test('items: Space on the way out fires the item (not Comet\'s rocket); on the way home a press stays the catch', () => {
  const st = launched('comet'), ev: SimEvent[] = [];
  loadItem(st, 'magnet', ev);
  stepThrow(st, { pressed: true, released: true, down: false });
  eq(st.queue, [], 'the press fired the item'); eq(st.rocketed, false, 'Comet\'s own rocket kept for the next press');
  stepThrow(st, { pressed: true, released: true, down: false });
  eq(st.rocketed, true, 'with the queue empty the press is the rocket again');
  const r = launched();
  loadItem(r, 'rescue', ev);
  let n = 0; while (r.phase !== 'RETURN' && n++ < 4000) stepThrow(r, IDLE);
  eq(r.phase, 'RETURN');
  stepThrow(r, { pressed: true, released: true, down: false });
  eq(r.queue, ['rescue'], 'a press on the way home never spends the item');
  stepThrow(r, { pressed: false, released: false, down: false, use: true });
  eq(r.queue, [], 'the item button fires it on the way home');
});

test('items: InputQueue — the item button is its own edge (use), never a press', () => {
  const q = new InputQueue();
  q.pushUse(5);
  eq(q.drainForTick(10), { pressed: false, released: false, down: false, use: true });
  eq(q.drainForTick(20), { pressed: false, released: false, down: false });
});

test('items (E14): rocket burns on for rocketTicks (forward out, rising), lift-up rises for rescueTicks; both end cleanly', () => {
  const st = launched(), ev: SimEvent[] = [];
  loadItem(st, 'rocket', ev); useItem(st, ev);
  eq(st.rocketTicks, ITEMS.rocketTicks);
  const ref = launched(); ref.vx = st.vx; ref.gustVy = st.gustVy; ref.x = st.x; ref.y = st.y;
  for (let i = 0; i < 60; i++) { stepThrow(st, IDLE); stepThrow(ref, IDLE); }
  assert(st.vx > ref.vx + 1, `thrust keeps it faster (${st.vx.toFixed(0)} vs ${ref.vx.toFixed(0)})`);
  assert(st.gustVy >= ITEMS.rocketHoldVy * 0.9, 'still rising (the floor, less one tick of gust decay)');
  for (let i = 0; i < ITEMS.rocketTicks; i++) stepThrow(st, IDLE);
  eq(st.rocketTicks, 0, 'burn over');
  const r = launched(); loadItem(r, 'rescue', ev); useItem(r, ev);
  eq([r.rescueTicks, r.updraftTicks >= ITEMS.rescueTicks - 1], [ITEMS.rescueTicks, true]);
  for (let i = 0; i < 100; i++) stepThrow(r, IDLE);
  assert(r.gustVy >= ITEMS.rescueHoldVy * 0.9, 'sustained lift');
  assert(ITEMS.magnetTicks >= 390 && ITEMS.megaTicks >= 570 && ITEMS.slowmoSec >= 2.5 && ITEMS.capsulesPerChunk >= 1, 'E14 durations / density');
});
