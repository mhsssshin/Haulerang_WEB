// IMPROVEMENTS E23: on the way home the blade is drawn on the return curve and loot on altY, so pickup is judged between
// those drawn heights. On the way out it stays in sim space.
import { test, eq, assert } from './lib/t';
import { loadout, IDLE, PRESS, HOLD, RELEASE } from './lib/loadout';
import { createThrow, stepThrow } from '../src/game/sim/Flight';
import { stepPickup } from '../src/game/sim/Pickup';
import { pickupRadius } from '../src/game/sim/Items';
import { altY, returnMix, throwAltY } from '../src/game/sim/Lift';
import { cloneThrow } from '../src/game/sim/Predict';
import { chunkCached, type Spawn } from '../src/game/sim/ChunkSpawner';
import { OBJECTS } from '../src/game/data/objects';
import { TUNING } from '../src/game/data/tuning';
import type { ThrowState } from '../src/game/sim/types';

/** a throw flown in empty air until it is half way home, then given its world back */
function halfWayHome(seed: number): ThrowState {
  const st = createThrow(seed, loadout({ levels: { arm: 8, twist: 7, grip: 6 } }), { world: false });
  stepThrow(st, PRESS); for (let i = 1; i < 36; i++) stepThrow(st, HOLD); stepThrow(st, RELEASE);
  for (let n = 0; n < 8000 && !(st.phase === 'RETURN' && st.x <= 0.5 * st.turnX); n++) stepThrow(st, IDLE);
  eq(st.phase, 'RETURN', 'on the way home');
  st.world = true;
  return st;
}

/** a plain (no band, no hazard) object near the blade, well above the ground */
function lootNear(st: ThrowState): Spawn {
  const ci = Math.floor(st.x / TUNING.chunkLengthPx);
  for (let c = ci - 1; c <= ci + 1; c++) for (const o of chunkCached(st.seed, c, { relicsRetrieved: st.relics.length }))
    if (!o.band && !OBJECTS[o.kind].hazard && o.y > 300 && Math.abs(o.x - st.x) < 1500) return o;
  throw new Error('no loot near the blade');
}

/** the sim height at which the blade at x is drawn at height d (throwAltY rises with y) */
function simYDrawnAt(st: ThrowState, x: number, d: number): number {
  let lo = 0, hi = 1e5;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (throwAltY(st, x, mid) < d) lo = mid; else hi = mid; }
  return lo;
}

/** hold the blade still at (o.x, y) for one pickup step */
function touch(st: ThrowState, o: Spawn, y: number): boolean {
  const c = cloneThrow(st);
  c.x = o.x; c.y = y;
  stepPickup(c, c.x, c.y, []);
  return c.snagged.includes(o.id);
}

test('return pickup (E23): an object the drawn blade touches on the way home is picked up, one at raw sim y is not', () => {
  for (const seed of [1, 7, 42]) {
    const st = halfWayHome(seed), o = lootNear(st), reach = pickupRadius(st) + o.r;
    eq(returnMix(st), 1, 'return mapping');
    const seen = simYDrawnAt(st, o.x, altY(o.x, o.y));
    assert(Math.abs(seen - o.y) > reach, `the two mappings are apart here: sim ${seen.toFixed(0)} vs ${o.y.toFixed(0)}, reach ${reach}`);
    assert(altY(o.x, o.y) - throwAltY(st, o.x, o.y) > reach, 'at raw sim y the object is drawn far above the blade');
    assert(touch(st, o, seen), `seed ${seed}: drawn touch picks`);
    assert(!touch(st, o, o.y), `seed ${seed}: raw sim y no longer picks`);
  }
});

test('return pickup (E23): on the way out a touch is still judged in sim space', () => {
  const st = halfWayHome(1), o = lootNear(st), seen = simYDrawnAt(st, o.x, altY(o.x, o.y));
  st.phase = 'OUT';
  assert(touch(st, o, o.y), 'raw sim y picks');
  assert(!touch(st, o, seen), 'the return height does not');
});

test('return pickup (E23): the way home is traced in the state at the turn, and clones share it', () => {
  const st = createThrow(1, loadout({ levels: { arm: 8, twist: 7 } }));
  stepThrow(st, PRESS); for (let i = 1; i < 36; i++) stepThrow(st, HOLD); stepThrow(st, RELEASE);
  eq(st.home, null, 'none on the way out');
  for (let n = 0; n < 8000 && st.phase === 'OUT'; n++) stepThrow(st, IDLE);
  eq(st.phase, 'RETURN', 'turned');
  assert(st.home !== null && st.home.turnX === st.turnX, 'traced at the turn');
  eq(cloneThrow(st).home, st.home, 'a prediction clone judges pickup on the same curve');
});
