// E10: ground bouncers — pure placement from (seed, chunk), rare, early biomes only, one save per throw.
import { TUNING } from '../src/game/data/tuning';
import { test, eq, assert } from './lib/t';
import { loadout, IDLE, HOLD, PRESS, RELEASE } from './lib/loadout';
import { createThrow, stepThrow, isOver } from '../src/game/sim/Flight';
import { bouncerIn, bouncerAt } from '../src/game/sim/Bouncers';
import { BOUNCER } from '../src/game/data/bouncers';
import type { ThrowState, SimEvent } from '../src/game/sim/types';

test('bouncers: pure, about BOUNCER.chance per early chunk, none past lastChunk or within minXPx', () => {
  let n = 0, rolls = 0;
  for (let seed = 1; seed <= 2000; seed++) for (let c = -1; c <= 12; c++) {
    const a = bouncerIn(seed, c), b = bouncerIn(seed, c);
    eq(JSON.stringify(a), JSON.stringify(b), 'pure');
    if (c >= 0 && c <= BOUNCER.lastChunk) rolls++;
    if (!a) continue;
    n++;
    assert(c >= 0 && c <= BOUNCER.lastChunk, `chunk ${c}`);
    assert(a.x >= BOUNCER.minXPx && Math.floor(a.x / 1000) === c, `x ${a.x}`);
    eq(bouncerAt(seed, a.x)?.x, a.x, 'found under its centre'); eq(bouncerAt(seed, a.x + BOUNCER.widthPx), null, 'not beyond its width');
  }
  const rate = n / rolls;
  assert(rate > BOUNCER.chance * 0.8 && rate < BOUNCER.chance * 1.1, `rate ${rate.toFixed(3)}`);
});

/** a launched empty-world throw with the pads switched back on */
function launched(seed: number): ThrowState {
  const st = createThrow(seed, loadout(), { world: false }); st.padsUsed = 0;
  stepThrow(st, PRESS); for (let i = 1; i < 30; i++) stepThrow(st, HOLD); stepThrow(st, RELEASE);
  return st;
}
/** slam it into the ground at world x this tick */
function slam(st: ThrowState, x: number): SimEvent[] { st.x = x; st.vx = 6; st.gustVy = -80000; return stepThrow(st, IDLE); }

test('bouncers: a ground hit on a pad leaps (pad event, gust up), once per throw; the next ground hit is a miss', () => {
  let seed = 1, pad = null;
  for (; seed < 500 && !pad; seed++) pad = bouncerIn(seed, 1);
  assert(pad !== null, 'a seed with a pad'); if (!pad) return;
  const st = launched(seed - 1);
  const ev = slam(st, pad.x);
  eq(ev.filter((e) => e.type === 'pad').length, 1, 'pad event'); eq([st.padsUsed, st.gustVy > 0, isOver(st)], [1, true, false]);
  for (let i = 0; i < 4; i++) stepThrow(st, IDLE);
  st.phase = 'OUT'; st.x = pad.x; st.vx = 600; st.gustVy = -80000; stepThrow(st, IDLE); // going out: no loop floor there
  eq([isOver(st), st.endReason], [true, 'ground'], 'one save per throw');
  // E18: inside the return loop a slam is held at the floor (the loop skims the ground, never hits it)
  const loop = launched(seed - 1); loop.phase = 'RETURN'; loop.maxX = 6000; loop.x = 4000; loop.vx = -600; loop.gustVy = -80000;
  stepThrow(loop, IDLE);
  eq([isOver(loop), loop.y], [false, TUNING.returnLoop.floorPx], 'the loop skims, no ground');
  const off = launched(seed - 1); slam(off, pad.x + BOUNCER.widthPx);
  eq(off.endReason, 'ground', 'off the pad: a plain miss');
  const empty = createThrow(seed - 1, loadout(), { world: false });
  eq(empty.padsUsed, BOUNCER.perThrow, 'an empty world has no pads');
});
