// IMPROVEMENTS E21: the way home is drawn as y = 2^x — steepest right after the turn, flattening into the glove.
// Checked on the drawn path (sim/ReturnCurve returnAlt), which is what the player sees; the sim's glide line keeps E20.
import { test, eq, assert, near } from './lib/t';
import { drawnAlt, liftPx } from '../src/game/sim/Lift';
import { returnAlt, returnShape, traceReturn, type ReturnTrace } from '../src/game/sim/ReturnCurve';
import { TUNING } from '../src/game/data/tuning';
import { loadout, IDLE, PRESS, HOLD, RELEASE } from './lib/loadout';
import { createThrow, stepThrow, isOver } from '../src/game/sim/Flight';
import { catchWindow, ticksToHand } from '../src/game/sim/Catch';

const HY = TUNING.hand.y;
const LEVELS: Array<Record<string, number>> = [
  {}, { arm: 4, twist: 3, grip: 3 }, { arm: 8, twist: 7, aerofoil: 6, grip: 6, snag: 4, counterweight: 6 },
  { arm: 10, twist: 9, aerofoil: 8, grip: 8, snag: 4, counterweight: 8 }, { arm: 16, twist: 13 },
];
/** x, sim y, drawn height */
interface Pt { x: number; y: number; d: number }

/** `boost`: left that much higher at the turn, as updrafts do on the way out */
function fly(levels: Record<string, number>, boost = 0): { ret: Pt[]; turnX: number; trace: ReturnTrace; reach: number; atWindow: Pt | null } {
  const st = createThrow(1, loadout({ levels }), { world: false });
  stepThrow(st, PRESS); for (let i = 1; i < 36; i++) stepThrow(st, HOLD); stepThrow(st, RELEASE);
  const ret: Pt[] = [];
  let atWindow: Pt | null = null, trace: ReturnTrace | null = null, k = 0;
  while (!isOver(st) && k++ < 8000) {
    stepThrow(st, IDLE);
    if (st.phase !== 'RETURN' || st.x < 0) continue;
    if (!trace) { st.y += boost; trace = traceReturn(st); }
    const p = { x: st.x, y: st.y, d: returnAlt(st.x, st.y, HY, trace) };
    ret.push(p);
    if (atWindow === null && ticksToHand(st) <= catchWindow(st).goodTicks) atWindow = p;
  }
  return { ret, turnX: st.turnX, trace: trace as ReturnTrace, reach: st.stats.reachPx, atWindow };
}
const nearX = (a: Pt[], x: number): Pt => a.reduce((b, p) => (Math.abs(p.x - x) < Math.abs(b.x - x) ? p : b));
/** the curve's shape and the per-step fall limit do not depend on how fast the way home is played (combo.test.ts checks
 *  that double speed keeps the path), so these are measured one step a tick */
function perStep(fn: () => void): () => void {
  return () => { const was = TUNING.returnRate; TUNING.returnRate = 1; try { fn(); } finally { TUNING.returnRate = was; } };
}

const SHARES = [1, 0.75, 0.5, 0.25, 0];
/** drawn height and slope (drawn px per px of the way home, over ±3 % of it) at each share of the way still to fly */
function profile(ret: Pt[], turnX: number): { u: number; d: number; slope: number }[] {
  return SHARES.map((u) => {
    const a = nearX(ret, Math.min(1, u + 0.03) * turnX), b = nearX(ret, Math.max(0, u - 0.03) * turnX);
    return { u, d: nearX(ret, u * turnX).d, slope: (a.d - b.d) / (a.x - b.x) };
  });
}

test('return curve (E21): no jump at the turn, and hand height less the sag at the hand', () => {
  for (const levels of LEVELS) {
    const { ret, turnX, trace } = fly(levels), first = ret[0] as Pt, last = ret[ret.length - 1] as Pt;
    near(first.x, turnX, 1e-9, 'first return tick is the turn');
    near(first.d, drawnAlt(first.x, first.y, HY), 1e-6, `jump at the turn (turnX ${turnX.toFixed(0)})`);
    for (const y of [0, 60, HY, 500, 3000]) near(returnAlt(turnX, y, HY, trace), drawnAlt(turnX, y, HY), 1e-6, `same mapping at the turn, y ${y}`);
    for (const y of [0, 60, HY, 500]) near(returnAlt(0, y, HY, trace), y, 1e-9, 'drawn = sim at the hand, where the catch is judged');
    assert(Math.abs(last.d - last.y) <= 5 && Math.abs(last.y - HY) <= 30, `settles at hand.y - sag: drawn ${last.d.toFixed(0)} sim ${last.y.toFixed(0)}`);
  }
});

test('return curve (E21): drawn heights follow (2^(3u) − 1) / 7, concave up, from a level or a high turn', perStep(() => {
  near(returnShape(0.75), 0.537, 1e-3); near(returnShape(0.5), 0.261, 1e-3); near(returnShape(0.25), 0.097, 1e-3);
  for (const levels of LEVELS) {
    for (const boost of [0, 1500]) {
      const { ret, turnX } = fly(levels, boost), rows = profile(ret, turnX);
      const peak = (ret[0] as Pt).d, end = (ret[ret.length - 1] as Pt).d;
      console.log(`  E21 turnX ${turnX.toFixed(0)} boost ${boost}: ${rows.map((r) => `u=${r.u} h=${r.d.toFixed(0)} slope=${r.slope.toFixed(2)}`).join(' | ')}`);
      for (const r of rows) {
        const share = (r.d - end) / (peak - end);
        assert(Math.abs(share - returnShape(r.u)) <= 0.01, `u ${r.u}: share ${share.toFixed(3)} want ${returnShape(r.u).toFixed(3)} (turnX ${turnX.toFixed(0)}, boost ${boost})`);
      }
      // chords between the five points get flatter all the way home: the curve is convex in x (y = 2^x)
      const chords = rows.slice(1).map((r, i) => ((rows[i] as { d: number }).d - r.d) / (turnX / 4));
      for (let i = 1; i < chords.length; i++) assert((chords[i] as number) < (chords[i - 1] as number), `concave up: ${chords.map((c) => c.toFixed(2)).join(' > ')}`);
      assert((chords[0] as number) > 3.5 * (chords[3] as number), `much steeper after the turn than at the hand: ${chords.map((c) => c.toFixed(2))}`);
    }
  }
}));

test('return curve (E21): only falls, no sim dive under the hand, in reach at the window (sim glide line as E20)', () => {
  for (const levels of LEVELS) {
    const { ret, turnX, reach, atWindow } = fly(levels);
    for (let i = 1; i < ret.length; i++) {
      const a = ret[i - 1] as Pt, b = ret[i] as Pt;
      // just after the turn the blade is still catching up with the climb: that rounds off the apex
      if (b.x < 0.8 * turnX) assert(b.y <= a.y + 1e-9, `sim y only falls at x ${b.x.toFixed(0)}`);
      assert(a.d - b.d >= -1e-9, `drawn only falls at x ${b.x.toFixed(0)}`);
    }
    assert(ret.every((p) => p.y > HY - 30 && p.d > HY - 30), 'no dive under the hand');
    assert(atWindow !== null && Math.abs(atWindow.y - HY) <= reach, `in reach at the window: ${atWindow?.y.toFixed(0)} reach ${reach}`);
  }
});

test('return curve (E21): turning high on a gust, the sim glides down with no plunge; tracing never touches the throw', perStep(() => {
  const st = createThrow(1, loadout({ levels: { arm: 8, twist: 7, grip: 6 } }), { world: false });
  stepThrow(st, PRESS); for (let i = 1; i < 36; i++) stepThrow(st, HOLD); stepThrow(st, RELEASE);
  while (st.phase === 'OUT') stepThrow(st, IDLE);
  st.y += 1500; // left there by updrafts on the way out
  const before = JSON.stringify(st), trace = traceReturn(st);
  eq(JSON.stringify(st), before, 'untouched');
  let prev = { x: st.x, y: st.y };
  while (!isOver(st) && st.x > 0) {
    stepThrow(st, IDLE);
    const p = { x: st.x, y: st.y };
    if (p.x > TUNING.returnSettlePx) assert(prev.y - p.y <= Math.max(prev.x - p.x, TUNING.returnMinFallVy / 60) + 1e-6, `sim fall ${(prev.y - p.y).toFixed(1)} over ${(prev.x - p.x).toFixed(1)} at x ${p.x.toFixed(0)}`);
    if (p.x > 0) assert(returnAlt(prev.x, prev.y, HY, trace) - returnAlt(p.x, p.y, HY, trace) >= -1e-9, `drawn only falls at x ${p.x.toFixed(0)}`);
    prev = p;
  }
  assert(Math.abs(prev.y - HY) <= st.stats.reachPx, `still comes home in reach: ${prev.y.toFixed(0)}`);
}));

test('return curve (E21): heights keep their order and the ground stays the ground, even on very long or high throws', () => {
  for (const turnX of [400, 2000, 6000, 20000, 40000]) {
    for (const top of [300, 3000]) {
      const trace: ReturnTrace = { turnX, xs: [turnX, 0], ys: [top, HY] };
      for (let u = 0; u <= 1; u += 0.05) {
        const x = u * turnX;
        eq(returnAlt(x, 0, HY, trace), 0, 'ground');
        let prev = 0;
        for (let y = 10; y <= 3000; y += 10) {
          const d = returnAlt(x, y, HY, trace);
          assert(d > prev, `rising in y at x ${x.toFixed(0)} y ${y} (turnX ${turnX}, top ${top})`);
          prev = d;
        }
      }
    }
  }
});

test('return arc (E20): sagging under the hand lowers the drawn blade evenly on the way out — no cliff', () => {
  for (const x of [200, 1000, 5000]) {
    const step = (HY + liftPx(x)) / HY;
    for (let y = HY; y > 0; y -= 1) near(drawnAlt(x, y, HY) - drawnAlt(x, y - 1, HY), step, 1e-9, `even at ${x},${y}`);
    eq(drawnAlt(x, 0, HY), 0, 'ground');
  }
});
