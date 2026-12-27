// E13: the power slot — seeded reels, the match table, a floor of a full plain throw, 0.4 s from tap to launch, and
// the line's starting items loaded into the E7 queue.
import { test, eq, assert } from './lib/t';
import { loadout, IDLE } from './lib/loadout';
import { createThrow, stepThrow } from '../src/game/sim/Flight';
import { reelsFor, matchOf, payOf } from '../src/game/sim/Slot';
import { slotLaunchSpeed } from '../src/game/sim/WindUp';
import { SLOT } from '../src/game/data/slot';
import type { SimEvent } from '../src/game/sim/types';

test('slot: reels are seeded; about 56 % plain / 42 % pair / 3 % triple; mean multiplier ≈ 1.08 (the old reasonable wind-up)', () => {
  const n = 60000; let none = 0, pair = 0, triple = 0, mul = 0;
  for (let s = 1; s <= n; s++) {
    const r = reelsFor(s); eq(reelsFor(s).join(), r.join(), 'pure');
    const m = matchOf(r).match; if (m === 'none') none++; else if (m === 'pair') pair++; else triple++;
    const p = payOf(r); mul += p.mul; assert(p.mul >= SLOT.none.mul, 'never below the floor');
  }
  assert(Math.abs(none / n - 0.556) < 0.01 && Math.abs(pair / n - 0.417) < 0.01 && Math.abs(triple / n - 0.028) < 0.004, `${none} ${pair} ${triple}`);
  assert(Math.abs(mul / n - 1.076) < 0.006, `mean ${(mul / n).toFixed(4)}`);
});

test('slot: one tap, reels stop on ticks 8/16/24, a release changes nothing, the last stop launches with the line', () => {
  const st = createThrow(3, loadout(), { world: false, reels: ['seven', 'seven', 'seven'] });
  const ev: SimEvent[] = [];
  ev.push(...stepThrow(st, { pressed: true, released: true, down: false }));
  while (st.phase === 'WINDUP') ev.push(...stepThrow(st, IDLE));
  eq(st.windTicks, SLOT.stopTicks[2]);
  eq(ev.filter((e) => e.type === 'reelStop').map((e) => (e.type === 'reelStop' ? e.i : -1)), [0, 1, 2]);
  const th = ev.find((e) => e.type === 'throw');
  eq(th && th.type === 'throw' ? [th.match, th.mul, th.perfect] : null, ['triple', 1.35, true]);
  eq(st.v0, Math.min(Infinity, slotLaunchSpeed(st.stats, 1.35)));
  eq(st.queue, ['rocket', 'midas'], '7 7 7 loads its starting items');
  const plain = createThrow(3, loadout(), { world: false, reels: ['seven', 'fire', 'star'] });
  stepThrow(plain, { pressed: true, released: false, down: true }); stepThrow(plain, { pressed: false, released: true, down: false });
  eq(plain.phase, 'WINDUP', 'released early: still spinning');
  while (plain.phase === 'WINDUP') stepThrow(plain, IDLE);
  eq([plain.perfect, plain.queue.length], [false, 0]);
  assert(Math.abs(plain.v0 - slotLaunchSpeed(plain.stats, 1)) < 1e-9, 'plain = a full pull');
});
