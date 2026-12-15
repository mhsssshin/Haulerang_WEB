import { test, eq, assert, near } from './lib/t';
import { loadout, IDLE, HOLD, PRESS, RELEASE } from './lib/loadout';
import { power, isPerfect, spinAtLaunch, launchSpeed } from '../src/game/sim/WindUp';
import { resolveStats, statAt } from '../src/game/sim/stats';
import { createThrow, stepThrow, isOver } from '../src/game/sim/Flight';
import { UPGRADES } from '../src/game/data/upgrades';
import { TUNING } from '../src/game/data/tuning';
import { UPGRADE_IDS, UPGRADE_MAX } from '../src/game/data/ids';
import type { ThrowState, SimEvent } from '../src/game/sim/types';
import type { Loadout } from '../src/game/data/types';

/** press, hold so that `windTicks` ticks are counted, release → state right after launch */
function launched(l: Loadout, windTicks: number, seed = 1, world = true): { st: ThrowState; ev: SimEvent[] } {
  const st = createThrow(seed, l, { world });
  const ev: SimEvent[] = [];
  ev.push(...stepThrow(st, PRESS));
  for (let i = 1; i < windTicks; i++) ev.push(...stepThrow(st, HOLD));
  ev.push(...stepThrow(st, RELEASE));
  return { st, ev };
}

test('data: upgrade tables have maxLevel+1 entries; linear from≠to; goodTicks ≥ perfectTicks; monotone tables', () => {
  for (const id of UPGRADE_IDS) {
    const d = UPGRADES[id];
    eq(d.maxLevel, UPGRADE_MAX[id], `${id} max`);
    for (const s of d.stats) {
      if ('table' in s) eq(s.table.length, d.maxLevel + 1, `${id}.${s.stat} length`);
      else assert(s.from !== s.to, `${id}.${s.stat} linear`);
    }
  }
  for (let lv = 0; lv <= 8; lv++) assert(statAt('grip', 'goodTicks', lv) >= statAt('grip', 'perfectTicks', lv), `grip ${lv}`);
  for (let lv = 1; lv <= 12; lv++) assert(statAt('arm', 'armSpeed', lv) > statAt('arm', 'armSpeed', lv - 1), 'armSpeed increasing');
  for (let lv = 1; lv <= 10; lv++) assert(statAt('twist', 'spinDecay', lv) <= statAt('twist', 'spinDecay', lv - 1) && statAt('twist', 'spinDecay', lv) > 0, 'spinDecay');
  for (let lv = 0; lv <= 8; lv++) { const m = statAt('counterweight', 'massMul', lv); assert(m > 0 && m <= 1, 'massMul range'); }
});

test('stats: linear and table stats, model modifiers', () => {
  eq(statAt('arm', 'turnPull', 0), 150); eq(statAt('arm', 'turnPull', 12), 90); eq(statAt('arm', 'turnPull', 6), 120);
  near(statAt('aerofoil', 'hover', 4), 1.325, 1e-12); eq(statAt('grip', 'reachPx', 8), 140);
  eq(statAt('arm', 'armSpeed', 99), 2350, 'clamped to max');
  const tri = resolveStats(loadout({ model: 'triWing', levels: { twist: 2 } }));
  near(tri.spinDecay, 0.025 * 0.9, 1e-12); eq(tri.armMul, 0.95);
  const fl = resolveStats(loadout({ model: 'featherlight', levels: { arm: 12, counterweight: 8 } }));
  near(fl.turnPull, 90 * 1.05, 1e-9); near(fl.massMul, 0.45 * 0.85, 1e-12);
});

test('wind-up: 72-tick triangle; PERFECT exactly when p ≥ 0.92; s0 = 0.90 + 0.10·p', () => {
  const table: Array<[number, number]> = [[0, 0], [9, 0.25], [18, 0.5], [33, 33 / 36], [34, 34 / 36], [36, 1], [38, 34 / 36], [39, 33 / 36], [54, 0.5], [72, 0], [108, 1]];
  for (const [k, p] of table) near(power(k), p, 1e-12, `p(${k})`);
  const perfectTicks = Array.from({ length: 72 }, (_, k) => k).filter((k) => isPerfect(power(k)));
  eq(perfectTicks, [34, 35, 36, 37, 38], 'perfect band');
  assert(isPerfect(0.92) && !isPerfect(0.9199999), 'threshold inclusive');
  near(spinAtLaunch(0), 0.9, 1e-12); near(spinAtLaunch(1), 1.0, 1e-12); near(spinAtLaunch(0.5), 0.95, 1e-12);
  // the sim counts held ticks: release after 36 held ticks = p 1, PERFECT, s0 1.0
  const { st, ev } = launched(loadout(), 36);
  eq(st.phase, 'OUT'); eq(st.windTicks, 36); assert(st.perfect, 'perfect'); near(st.s, 1, 1e-12);
  eq(ev.filter((e) => e.type === 'windTick').length, 36);
  const tap = createThrow(1, loadout()); stepThrow(tap, { pressed: true, released: true, down: false });
  eq([tap.phase, tap.p], ['OUT', 0], 'tap = weak throw at p 0');
});

test('v0 matches the BALANCE §2 formula across loadouts (streak cap, tailwind, wind of the day, model)', () => {
  const cases: Array<[Loadout, number, number]> = [
    [loadout(), 1, 300 * 1 * 1.15],
    [loadout(), 0.5, 300 * (0.45 + 0.275)],
    [loadout({ levels: { arm: 6 }, streak: 4 }), 1, 950 * 1.15 * 1.12],
    [loadout({ levels: { arm: 12 }, streak: 25 }), 1, 2350 * 1.15 * 1.15],   // streak v0 cap +15 % (T17 retune)
    [loadout({ levels: { arm: 3 }, tailwind: true }), 0.8, 560 * (0.45 + 0.44) * 1.25],
    [loadout({ levels: { arm: 3 }, windOfDay: 'tailwind' }), 1, 560 * 1.15 * 1.08],
    [loadout({ levels: { arm: 8 }, model: 'triWing', tailwind: true, windOfDay: 'tailwind', streak: 2 }), 0.92, 1420 * (0.45 + 0.55 * 0.92) * 1.15 * 1.06 * 0.95 * 1.25 * 1.08],
    [loadout({ model: 'featherlight' }), 0, 300 * 0.45],
  ];
  for (const [l, p, want] of cases) near(launchSpeed(resolveStats(l), p), want, 1e-9, JSON.stringify({ lv: l.levels.arm, p }));
});

test('flight: no stretch, constant spin, drag 0 → turn distance = vx0²/(2·turnAcc) within 1 % (vx0 = min(v0, maxVx), turnAcc = pull·s/√m)', () => {
  for (const arm of [0, 3, 6, 9, 12]) {
    const { st } = launched(loadout({ levels: { arm } }), 36, 1, false); // empty world: no haul mass, no helpers
    st.stats.cdx = 0; st.stats.spinDecay = 0;
    const vx0 = Math.min(st.v0, TUNING.maxVx), a = st.stats.turnPull * st.s / Math.sqrt(st.m), want = (vx0 * vx0) / (2 * a);
    let turn: SimEvent | undefined;
    for (let i = 0; i < 6000 && !turn; i++) turn = stepThrow(st, IDLE).find((e) => e.type === 'turn');
    assert(turn && turn.type === 'turn', 'turned');
    near(st.maxX, want, want * 0.01, `arm ${arm}`);
    near(turn.distanceM, st.maxX / 10, 1e-9, 'distanceM = maxX/10');
  }
});

test('flight: stretch lowers pull to 35 % and burns spin 3×; ignored in RETURN', () => {
  const a = launched(loadout(), 36).st, b = launched(loadout(), 36).st;
  stepThrow(a, IDLE); const ev = stepThrow(b, HOLD);
  assert(ev.some((e) => e.type === 'stretchStart'), 'stretchStart');
  const dvA = a.v0 - a.vx, dvB = b.v0 - b.vx;
  // dv = (turnAcc + cdx·v)·dt; strip the drag part to compare the pull
  const dt = 1 / 60, pullA = dvA / dt - a.stats.cdx * a.v0, pullB = dvB / dt - b.stats.cdx * b.v0;
  near(pullB / pullA, 0.35, 1e-6, 'pull ratio');
  near((1 - b.s) / (1 - a.s), 3, 1e-6, 'spin burn ratio');
  eq(b.stretchTicks, 1);
  // run both to RETURN, then hold: no stretch, same as idle
  const c = launched(loadout({ levels: { twist: 10 } }), 36).st;
  while (c.phase === 'OUT') stepThrow(c, IDLE);
  const d: ThrowState = JSON.parse(JSON.stringify(c));
  for (let i = 0; i < 30; i++) { stepThrow(c, IDLE); stepThrow(d, HOLD); }
  eq(JSON.stringify(d), JSON.stringify(c), 'RETURN ignores down');
  // stretch throws farther (with spin to spare)
  const far = launched(loadout({ levels: { twist: 10 } }), 36).st, near0 = launched(loadout({ levels: { twist: 10 } }), 36).st;
  for (let i = 0; i < 30; i++) { stepThrow(far, HOLD); stepThrow(near0, IDLE); }
  while (far.phase === 'OUT') stepThrow(far, IDLE);
  while (near0.phase === 'OUT') stepThrow(near0, IDLE);
  assert(far.maxX > near0.maxX, `stretch farther ${far.maxX} > ${near0.maxX}`);
});

test('flight: spin ≤ 0.12 in OUT → STALL, falls at −300 px/s, ends as stall on ground contact', () => {
  // a fast throw with little spin left stalls before it can turn
  const s2 = launched(loadout({ levels: { arm: 12 } }), 36).st;
  s2.s = 0.13;
  const e2: SimEvent[] = [];
  let k = 0;
  while (s2.phase === 'OUT' && k++ < 200) e2.push(...stepThrow(s2, HOLD));
  eq(s2.phase, 'STALL'); assert(s2.s <= 0.12, 'spin at stall');
  eq(e2.filter((e) => e.type === 'stall').length, 1);
  assert(e2.some((e) => e.type === 'stretchEnd'), 'stretch ends at stall');
  const y0 = s2.y; stepThrow(s2, HOLD); near(y0 - s2.y, 300 / 60, 1e-9, 'falls 5 px/tick'); eq(s2.vy, -300);
  const fallTicks = Math.ceil(s2.y / 5) + 2;
  const end: SimEvent[] = [];
  for (let i = 0; i < fallTicks && !isOver(s2); i++) end.push(...stepThrow(s2, IDLE));
  eq([s2.phase, s2.endReason], ['MISSED', 'stall']);
  eq(end.filter((e) => e.type === 'missed').length, 1);
});

test('flight: turn event fires exactly once when vx crosses ≤ 0, distanceM = maxX/10; passed and cap end the throw', () => {
  const { st } = launched(loadout({ levels: { arm: 4, twist: 4 } }), 36, 1, false);
  const evs: SimEvent[] = [];
  let prevVx = st.vx, turnAt = -1;
  for (let i = 0; i < 6000 && !isOver(st); i++) {
    const e = stepThrow(st, IDLE); evs.push(...e);
    if (e.some((x) => x.type === 'turn')) { turnAt = i; assert(prevVx > 0 && st.vx <= 0, 'crossing'); }
    prevVx = st.vx;
  }
  const turns = evs.filter((e) => e.type === 'turn');
  eq(turns.length, 1); assert(turnAt > 0, 'turned');
  const t = turns[0]; assert(t?.type === 'turn' && Math.abs(t.distanceM - st.maxX / 10) < 1e-9, 'distanceM');
  eq(st.endReason, 'passed', 'T04 has no catch yet: passes the hand');
  const cap = launched(loadout(), 36, 1, false).st; cap.stats.turnPull = 0; cap.stats.cdx = 0; cap.stats.spinDecay = 0;
  for (let i = 0; i < 6000 && !isOver(cap); i++) stepThrow(cap, IDLE);
  eq([cap.endReason, cap.flightTicks], ['cap', 5400]);
});
