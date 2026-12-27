import { test, eq, assert, near } from './lib/t';
import { loadout, IDLE, HOLD, PRESS, RELEASE, TAP } from './lib/loadout';
import { createThrow, stepThrow, isOver, throwResult } from '../src/game/sim/Flight';
import { arcPx, sagPx, yTarget, loopTarget, loopWeight } from '../src/game/sim/GlideLine';
import { judgeCatch, ticksToHand, catchWindow } from '../src/game/sim/Catch';
import { predictArrival, cloneThrow } from '../src/game/sim/Predict';
import { statAt } from '../src/game/sim/stats';
import { hash32 } from '../src/core/rng';
import type { ThrowState, SimEvent } from '../src/game/sim/types';
import type { Loadout } from '../src/game/data/types';

function launched(l: Loadout, held = 36, seed = 1, world = true): ThrowState {
  const st = createThrow(seed, l, { world });
  stepThrow(st, PRESS);
  for (let i = 1; i < held; i++) stepThrow(st, HOLD);
  stepThrow(st, RELEASE);
  return st;
}
function untilReturn(st: ThrowState): void { while (st.phase === 'OUT') stepThrow(st, IDLE); }
/** a RETURN state placed exactly `t` ticks from the hand at height `dy` from the hand */
function atTicks(l: Loadout, t: number, dy = 0): ThrowState {
  const st = launched(l); untilReturn(st);
  st.vx = -600; st.x = t * (600 / 60); st.y = 120 + dy;
  return st;
}

test('glide line: arc grows with distance and caps at 900 px; RETURN arc × 0.6 (blended into the E18 loop); sag on the way out × 0.3', () => {
  eq([arcPx(0), arcPx(1000), arcPx(5000), arcPx(20000)], [0, 180, 900, 900]);
  const st = launched(loadout({ levels: { arm: 4, twist: 3 } }));
  for (let i = 0; i < 60; i++) stepThrow(st, IDLE);
  const want = 120 + arcPx(st.maxX) - 0.3 * sagPx(st.m, st.stats.hover, st.s);
  near(yTarget(st), want, 1e-9, 'OUT target');
  untilReturn(st); for (let i = 0; i < 30; i++) stepThrow(st, IDLE);
  const pr = st.x / st.maxX;
  const glide = 120 + arcPx(st.maxX) * Math.sin(Math.PI / 2 * pr) * 0.6 - sagPx(st.m, st.stats.hover, st.s), w = loopWeight(st.maxX);
  near(yTarget(st), glide + (loopTarget(st.x, st.maxX, sagPx(st.m, st.stats.hover, st.s)) - glide) * w, 1e-9, 'RETURN target');
  // vertical speed is clamped to ±900 px/s
  const c = launched(loadout()); c.y = 5000; stepThrow(c, IDLE); near(c.vy, -900, 1e-9, 'clamp');
});

test('sag: sagK × max(0, m/(H·s) − 1) table; added haul mass lowers the arrival', () => {
  // (m, H, s) → sag px, hand-computed: 180 × max(0, m/(H·s) − 1) (BALANCE §4, sagK retuned in T17: 400 → 220 → 180)
  const table: Array<[number, number, number, number]> = [
    [1, 1.1, 1, 0], [1, 1.1, 0.91, 0], [1, 1.1, 0.9, 1.818181818182], [1, 1.1, 0.8, 24.545454545455],
    [1.1, 1.1, 1, 0], [1.2, 1.1, 1, 16.363636363636], [1.3, 1.55, 0.9, 0], [1.5, 1.25, 0.8, 90], [2, 1.1, 0.5, 474.545454545455],
  ];
  for (const [m, H, s, want] of table) near(sagPx(m, H, s), want, 1e-6, `m ${m} H ${H} s ${s}`);
  near(sagPx(1.5, 1.25, 0.8, 0.7), 0.7 * 90, 1e-9, 'biome sagMul'); near(sagPx(1.5, 1.25, 0.8, 1, true), 0.4 * 90, 1e-9, 'updraft');
  const arrive = (m: number): number => { const st = launched(loadout({ levels: { arm: 2, twist: 2 } }), 36, 1, false); st.m = m; const p = predictArrival(st, 4000); return p.arrivalY; };
  const ys = [1, 1.03, 1.08, 1.15].map(arrive);
  for (let i = 1; i < ys.length; i++) assert((ys[i] ?? 0) < (ys[i - 1] ?? 0), `heavier arrives lower ${ys.join(',')}`);
});

test('safe throw (BALANCE §7): Arm 0–16 with Twist round(arm×10/12), p = 1, no haul → arrival in reach, press at ticksToHand 0 is GOOD', () => {
  for (let arm = 0; arm <= 16; arm++) {
    const l = loadout({ levels: { arm, twist: Math.round(arm * 10 / 12) } });
    const st = launched(l, 36, 1, false); // BALANCE §7: no haul
    const pr = predictArrival(st, 6000);
    assert(pr.arrived && pr.willReach, `arm ${arm}: arrival ${(pr.arrivalY - 120).toFixed(0)} px, reach ${st.stats.reachPx}`);
    // the real throw: press on the first tick where ticksToHand ≤ 0
    let caught: SimEvent | undefined, guard = 0;
    while (!isOver(st) && guard++ < 6000) {
      const due = st.phase === 'RETURN' && ticksToHand(st) <= 1; // one tick from the hand now → ≈ 0 after this step
      caught = stepThrow(st, due ? TAP : IDLE).find((e) => e.type === 'caught');
    }
    assert(caught?.type === 'caught' && !caught.assisted, `arm ${arm} caught (${st.endReason})`);
    eq(st.quality === 'good' || st.quality === 'perfect', true, `arm ${arm} quality`);
  }
});

test('catch judge table: ticksToHand × Grip × reach → PERFECT / GOOD / whiff', () => {
  for (const grip of [0, 3, 6, 8]) {
    const good = statAt('grip', 'goodTicks', grip), perf = statAt('grip', 'perfectTicks', grip), reach = statAt('grip', 'reachPx', grip);
    for (let t = -5; t <= 15; t++) {
      for (const dy of [0, reach - 1, -(reach - 1), reach + 2]) {
        const st = atTicks(loadout({ levels: { grip } }), t, dy);
        near(ticksToHand(st), t, 1e-9);
        const j = judgeCatch(st);
        const inR = Math.abs(dy) <= reach;
        const want = !inR || t < -3 || t > good ? 'whiff' : Math.abs(t) <= perf ? 'perfect' : 'good';
        eq(j.result, want, `grip ${grip} t ${t} dy ${dy}`);
      }
    }
  }
  // through stepThrow: goodTicks → GOOD, perfectTicks → PERFECT, goodTicks+1 → whiff + 15-tick lock
  const l = loadout({ levels: { grip: 3 } });
  const g = statAt('grip', 'goodTicks', 3), pt = statAt('grip', 'perfectTicks', 3);
  const pressAt = (t: number): { st: ThrowState; ev: SimEvent[] } => {
    const st = atTicks(l, t + 1); st.stats.turnPull = 0; st.stats.cdx = 0; // constant speed: one tick later it is at t
    return { st, ev: stepThrow(st, TAP) };
  };
  eq(pressAt(g).st.quality, 'good'); eq(pressAt(pt).st.quality, 'perfect');
  const w = pressAt(g + 1);
  assert(w.ev.some((e) => e.type === 'whiff') && w.st.phase === 'RETURN', 'whiff');
  eq(w.st.whiffLock, 15);
  for (let i = 0; i < 14; i++) stepThrow(w.st, TAP);
  eq(w.st.phase, 'RETURN', 'locked: presses ignored for 15 ticks');
  stepThrow(w.st, IDLE); stepThrow(w.st, TAP);
  assert(w.st.phase !== 'RETURN' || w.st.whiffLock === 15, 'judged again after the lock');
});

test('catch: a button held since OUT never catches (press edge only)', () => {
  const st = launched(loadout({ levels: { arm: 1, twist: 1 } }));
  const evs: SimEvent[] = [];
  while (st.phase === 'OUT' && st.vx > 40) evs.push(...stepThrow(st, IDLE));
  // the press begins in OUT (a short stretch) and is held through the whole return
  evs.push(...stepThrow(st, PRESS));
  while (!isOver(st)) evs.push(...stepThrow(st, HOLD));
  assert(evs.some((e) => e.type === 'turn'), 'reached RETURN while held');
  assert(!evs.some((e) => e.type === 'caught' || e.type === 'whiff'), 'no judge without a press edge');
  assert(st.endReason !== 'caught', `ended ${st.endReason}`);
});

test('assist: throws 0–2 auto-catch at ticksToHand ≤ 2; throws 3–14 doubled goodTicks; setting ×1.5 and no PERFECT', () => {
  for (const throwIndex of [0, 1, 2]) {
    const st = launched(loadout({ throwIndex }));
    let ev: SimEvent[] = [];
    while (!isOver(st)) ev = stepThrow(st, IDLE);
    const c = ev.find((e) => e.type === 'caught');
    assert(c?.type === 'caught' && c.assisted, `throw ${throwIndex} auto-caught`);
    assert((st.lastTicksToHand ?? 99) <= 2 && (st.lastTicksToHand ?? -99) >= -3, `at ticksToHand ${st.lastTicksToHand}`);
  }
  const s3 = launched(loadout({ throwIndex: 3 })); while (!isOver(s3)) stepThrow(s3, IDLE);
  eq(s3.endReason, 'passed', 'throw 3 is not auto-caught');
  const g0 = statAt('grip', 'goodTicks', 0);
  eq(catchWindow(atTicks(loadout({ throwIndex: 3 }), 0)).goodTicks, g0 * 2);
  eq(catchWindow(atTicks(loadout({ throwIndex: 14 }), 0)).goodTicks, g0 * 2);
  eq(catchWindow(atTicks(loadout({ throwIndex: 15 }), 0)).goodTicks, g0);
  eq(judgeCatch(atTicks(loadout({ throwIndex: 5 }), 11)).result, 'good', 'wide window throw 5');
  eq(judgeCatch(atTicks(loadout({ throwIndex: 15 }), 11)).result, 'whiff', 'normal window throw 15');
  const a = atTicks(loadout({ assistSetting: true }), 0);
  eq(catchWindow(a).goodTicks, g0 * 1.5); eq(judgeCatch(a).result, 'good', 'no PERFECT with the assist setting');
  eq(judgeCatch(atTicks(loadout({ assistSetting: true }), 9)).result, 'good', '×1.5 window');
});

test('predict: clone never mutates the original; agrees with the real outcome on 50 seeded throws', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const r = (k: number): number => (hash32(seed, k) % 1000) / 1000;
    const l = loadout({ levels: { arm: Math.floor(r(1) * 13), twist: Math.floor(r(2) * 11), aerofoil: Math.floor(r(3) * 9), grip: Math.floor(r(4) * 9) } });
    const st = launched(l, 10 + Math.floor(r(5) * 40), seed);
    st.m = 1 + r(6) * 0.2;                // stand-in haul mass until T07
    for (let i = 0; i < 20 + Math.floor(r(7) * 40); i++) stepThrow(st, i < r(8) * 30 ? HOLD : IDLE);
    const before = JSON.stringify(st);
    const pr = predictArrival(st, 8000);
    eq(JSON.stringify(st), before, `seed ${seed}: original untouched`);
    const c = cloneThrow(st); c.relics.push('kite'); c.stats.armSpeed = -1; eq(JSON.stringify(st), before, 'clone is deep for stats/relics');
    let n = 0; let arrivalY: number | null = null;
    while (!isOver(st) && n < 8000) {
      if ((st.phase === 'RETURN') && ticksToHand(st) <= 0) { arrivalY = st.y; break; }
      stepThrow(st, IDLE); n++;
    }
    if (arrivalY === null && (st.phase === 'RETURN' || st.endReason === 'caught') && ticksToHand(st) <= 0) arrivalY = st.y;
    if (pr.arrived) { eq(n, pr.ticks, `seed ${seed} ticks`); near(arrivalY ?? NaN, pr.arrivalY, 1e-9, `seed ${seed} y`); }
    else eq([pr.endReason, n], [st.endReason, pr.ticks], `seed ${seed} ended before arriving`);
  }
});

test('result: ThrowResult fields, per-biome metres, miss detail', () => {
  const st = launched(loadout({ levels: { arm: 6, twist: 5 } }), 36, 1, false);
  while (!isOver(st)) stepThrow(st, IDLE);
  const r = throwResult(st);
  eq([r.endReason, r.caught, r.perfectThrow], ['passed', false, true]);
  near(r.distanceM, st.maxX / 10, 1e-9);
  near(r.perBiomeM[1] + r.perBiomeM[2] + r.perBiomeM[3], r.distanceM, 1e-9, 'biome split sums to the distance');
  eq(r.perBiomeM[1], 100); assert(r.missDetail !== undefined && r.missDetail.reachPx === 90 && r.missDetail.ticksToHand !== undefined, 'miss detail');
});
