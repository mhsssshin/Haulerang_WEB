// IMPROVEMENTS E20: the way home mirrors the 45° climb — one falling arc from the turn to the glove, no dive to the
// ground and no climb back. Checked on the drawn path (sim/Lift drawnAlt), which is what the player sees.
import { test, eq, assert, near } from './lib/t';
import { drawnAlt, liftPx } from '../src/game/sim/Lift';
import { TUNING } from '../src/game/data/tuning';
import { loadout, IDLE, PRESS, HOLD, RELEASE } from './lib/loadout';
import { createThrow, stepThrow, isOver } from '../src/game/sim/Flight';
import { catchWindow, ticksToHand } from '../src/game/sim/Catch';

const HY = TUNING.hand.y;
const LEVELS: Array<Record<string, number>> = [
  {}, { arm: 4, twist: 3, grip: 3 }, { arm: 8, twist: 7, aerofoil: 6, grip: 6, snag: 4, counterweight: 6 },
  { arm: 10, twist: 9, aerofoil: 8, grip: 8, snag: 4, counterweight: 8 }, { arm: 16, twist: 13 },
];
interface Pt { x: number; y: number; d: number }

function fly(levels: Record<string, number>): { out: Pt[]; ret: Pt[]; reach: number; atWindow: Pt | null } {
  const st = createThrow(1, loadout({ levels }), { world: false });
  stepThrow(st, PRESS); for (let i = 1; i < 36; i++) stepThrow(st, HOLD); stepThrow(st, RELEASE);
  const out: Pt[] = [{ x: st.x, y: st.y, d: drawnAlt(st.x, st.y, HY) }], ret: Pt[] = [];
  let atWindow: Pt | null = null, k = 0;
  while (!isOver(st) && k++ < 8000) {
    stepThrow(st, IDLE);
    const p = { x: st.x, y: st.y, d: drawnAlt(st.x, st.y, HY) };
    if (st.phase === 'OUT') out.push(p);
    else if (st.phase === 'RETURN' && st.x >= 0) {
      ret.push(p);
      if (atWindow === null && ticksToHand(st) <= catchWindow(st).goodTicks) atWindow = p;
    }
  }
  return { out, ret, reach: st.stats.reachPx, atWindow };
}
const near_ = (a: Pt[], x: number): Pt => a.reduce((b, p) => (Math.abs(p.x - x) < Math.abs(b.x - x) ? p : b));

test('return arc (E20): the drawn path home only falls, no steeper than about 52°, no dive under the hand', () => {
  for (const levels of LEVELS) {
    const { ret } = fly(levels);
    for (let i = 1; i < ret.length; i++) {
      const a = ret[i - 1] as Pt, b = ret[i] as Pt, dx = a.x - b.x, drop = a.d - b.d;
      // just after the turn the blade is still catching up with the climb: that rounds off the apex
      if (b.x < 0.8 * (ret[0] as Pt).x) assert(b.y <= a.y + 1e-9, `sim y only falls at x ${b.x.toFixed(0)}`);
      assert(drop >= -1e-9, `drawn only falls at x ${b.x.toFixed(0)}`);
      // 45° from the lift, plus the arc's own 0.18, plus a touch from the ground fade when spin sag dips under the hand
      if (dx > 1) assert(drop / dx <= 1.3,`slope ${(drop / dx).toFixed(2)} at x ${b.x.toFixed(0)}`);
    }
    assert(ret.every((p) => p.y > HY - 30),`no dive ${Math.min(...ret.map((p) => p.y)).toFixed(0)}`);
  }
});

test('return arc (E20): comes down where it went up (drawn within 150 px at 75 / 50 / 25 % of the way) and is in reach at the window', () => {
  for (const levels of LEVELS) {
    const { out, ret, reach, atWindow } = fly(levels);
    const maxX = (out[out.length - 1] as Pt).x;
    for (const f of [0.75, 0.5, 0.25]) {
      const o = near_(out, f * maxX), r = near_(ret, f * maxX);
      assert(Math.abs(o.d - r.d) <= 150, `p ${f}: up ${o.d.toFixed(0)} down ${r.d.toFixed(0)} (maxX ${maxX.toFixed(0)})`);
    }
    assert(atWindow !== null && Math.abs(atWindow.y - HY) <= reach, `in reach at the window: ${atWindow?.y.toFixed(0)} reach ${reach}`);
  }
});

test('return arc (E20): turning high on a gust, it glides down onto the arc at 45° at most — no plunge', () => {
  const st = createThrow(1, loadout({ levels: { arm: 8, twist: 7, grip: 6 } }), { world: false });
  stepThrow(st, PRESS); for (let i = 1; i < 36; i++) stepThrow(st, HOLD); stepThrow(st, RELEASE);
  while (st.phase === 'OUT') stepThrow(st, IDLE);
  st.y += 1500; // left there by updrafts on the way out
  let prev = { x: st.x, y: st.y, d: drawnAlt(st.x, st.y, HY) };
  while (!isOver(st) && st.x > 0) {
    stepThrow(st, IDLE);
    const p = { x: st.x, y: st.y, d: drawnAlt(st.x, st.y, HY) };
    if (p.x > TUNING.returnSettlePx) assert(prev.y - p.y <= Math.max(prev.x - p.x, TUNING.returnMinFallVy / 60) + 1e-6, `sim fall ${(prev.y - p.y).toFixed(1)} over ${(prev.x - p.x).toFixed(1)} at x ${p.x.toFixed(0)}`);
    if (prev.x - p.x > 5 && p.x > 3000) assert((prev.d - p.d) / (prev.x - p.x) <= 1.1, `drawn slope at ${p.x.toFixed(0)}`);
    prev = p;
  }
  assert(Math.abs(prev.y - HY) <= st.stats.reachPx, `still comes home in reach: ${prev.y.toFixed(0)}`);
});

test('return arc (E20): sagging under the hand lowers the drawn blade evenly — no cliff — and the ground stays the ground', () => {
  for (const x of [200, 1000, 5000]) {
    const step = (HY + liftPx(x)) / HY;
    for (let y = HY; y > 0; y -= 1) near(drawnAlt(x, y, HY) - drawnAlt(x, y - 1, HY), step, 1e-9, `even at ${x},${y}`);
    eq(drawnAlt(x, 0, HY), 0, 'ground');
  }
});
