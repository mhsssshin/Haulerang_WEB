// IMPROVEMENTS E18: the way home is a big loop — down from the turn to near the ground, then back up to the glove
// before the catch window opens. Pure curve (Predict and determinism see the same), floor-guarded, short throws keep
// the old glide; drawn low by the ground (sim/Lift drawnAlt fades the lift below hand height).
import { test, eq, assert, near } from './lib/t';
import { loopTarget, loopWeight, loopRiseX, arcPx } from '../src/game/sim/GlideLine';
import { drawnAlt } from '../src/game/sim/Lift';
import { TUNING } from '../src/game/data/tuning';
import { catchWindow, ticksToHand } from '../src/game/sim/Catch';
import { loadout, IDLE, PRESS, HOLD, RELEASE } from './lib/loadout';
import { createThrow, stepThrow, isOver } from '../src/game/sim/Flight';

const L = TUNING.returnLoop, HY = TUNING.hand.y;

test('return loop (E18): the curve — top at the turn, flat bottom at dipPx, hand − sag at the rise point, continuous; weight 0 → 1', () => {
  const maxX = 3000, rise = loopRiseX(maxX), bottom = rise + (maxX - rise) * L.bottomFrac;
  near(loopTarget(maxX, maxX, 0), HY + arcPx(maxX), 1e-9, 'turn');
  near(loopTarget(bottom, maxX, 0), L.dipPx, 1e-9, 'bottom');
  near(loopTarget(rise, maxX, 20), HY - 20, 1e-9, 'rise point');
  eq(loopTarget(rise / 2, maxX, 20), HY - 20, 'level glide home');
  let prev = loopTarget(maxX, maxX, 0), min = Infinity;
  for (let x = maxX; x >= 0; x -= 5) { const y = loopTarget(x, maxX, 0); assert(Math.abs(y - prev) < 60, `continuous at ${x}`); prev = y; min = Math.min(min, y); }
  near(min, L.dipPx, 0.01, 'lowest = dip');
  eq([loopWeight(L.loopFromPx), loopWeight(L.loopFromPx + L.loopFullPx), loopWeight(100)], [0, 1, 0]);
});

function fly(seed: number, hold: number, weak = false): { st: ReturnType<typeof createThrow>; out: number; retMin: number; retMinDrawn: number; minY: number; climbed: boolean; atWindow: number | null } {
  const st = createThrow(seed, loadout({ levels: weak ? {} : { arm: 10, twist: 9, aerofoil: 8, grip: 8, snag: 4, counterweight: 8 } }), { world: false });
  stepThrow(st, PRESS); for (let i = 1; i < hold; i++) stepThrow(st, HOLD); stepThrow(st, RELEASE);
  let out = 0, retMin = Infinity, retMinDrawn = Infinity, minY = Infinity, bottomX = 0, climbed = false, atWindow: number | null = null, k = 0;
  while (!isOver(st) && k++ < 8000) {
    stepThrow(st, IDLE);
    const d = drawnAlt(st.x, st.y, HY);
    if (st.phase === 'OUT') out = Math.max(out, d);
    if (st.phase === 'RETURN') {
      minY = Math.min(minY, st.y);
      if (st.y < retMin) { retMin = st.y; bottomX = st.x; }
      retMinDrawn = Math.min(retMinDrawn, d);
      if (bottomX > 0 && st.x < bottomX && st.y > retMin + 40) climbed = true;
      if (atWindow === null && ticksToHand(st) <= catchWindow(st).goodTicks) atWindow = st.y;
    }
  }
  return { st, out, retMin, retMinDrawn, minY, climbed, atWindow };
}

test('return loop (E18): a long throw dips by the ground (drawn ≤ 90 px, far under its peak), stays above it, climbs back, and is in reach when the window opens', () => {
  let n = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const r = fly(seed, 36);
    if (loopWeight(r.st.maxX) < 1) continue;
    n++;
    assert(r.retMinDrawn <= 90, `drawn bottom ${r.retMinDrawn.toFixed(0)}`);
    assert(r.retMinDrawn < r.out * 0.25, `well under the peak ${r.out.toFixed(0)}`);
    assert(r.minY > 0, `above the ground ${r.minY.toFixed(1)}`);
    assert(r.climbed, 'climbs back after the bottom');
    assert(r.atWindow !== null && Math.abs(r.atWindow - HY) <= r.st.stats.reachPx, `in reach at the window: ${r.atWindow}`);
  }
  assert(n >= 5, `long throws tested ${n}`);
});

test('return loop (E18): a short tap keeps the old glide (no dip)', () => {
  const r = fly(4, 10, true);
  assert(loopWeight(r.st.maxX) === 0, `short ${r.st.maxX}`);
  assert(r.retMin > L.dipPx + 20, `no dip ${r.retMin.toFixed(0)}`);
});
