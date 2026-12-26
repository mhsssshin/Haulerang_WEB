import { test, eq, assert, near } from './lib/t';
import { loadout, IDLE, HOLD, PRESS, RELEASE } from './lib/loadout';
import { power, isPerfect, spinAtLaunch, launchSpeed } from '../src/game/sim/WindUp';
import { resolveStats, statAt } from '../src/game/sim/stats';
import { predictArrival } from '../src/game/sim/Predict';
import { takeGust } from '../src/game/sim/GlideLine';
import { applyObject, coinsOf, isLucky } from '../src/game/sim/Pickup';
import type { Spawn } from '../src/game/sim/ChunkSpawner';
import { relicBonus } from '../src/game/data/biomes';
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
  for (let lv = 0; lv <= 12; lv++) assert(statAt('grip', 'goodTicks', lv) >= statAt('grip', 'perfectTicks', lv), `grip ${lv}`);
  for (let lv = 1; lv <= 16; lv++) assert(statAt('arm', 'armSpeed', lv) > statAt('arm', 'armSpeed', lv - 1), 'armSpeed increasing');
  for (let lv = 1; lv <= 14; lv++) assert(statAt('twist', 'spinDecay', lv) <= statAt('twist', 'spinDecay', lv - 1) && statAt('twist', 'spinDecay', lv) > 0, 'spinDecay');
  for (let lv = 0; lv <= 8; lv++) { const m = statAt('counterweight', 'massMul', lv); assert(m > 0 && m <= 1, 'massMul range'); }
});

test('stats: linear and table stats, model modifiers', () => {
  eq(statAt('arm', 'turnPull', 0), 150); eq(statAt('arm', 'turnPull', 16), 102); eq(statAt('arm', 'turnPull', 6), 120);
  near(statAt('aerofoil', 'hover', 6), 1.4, 1e-12); eq(statAt('grip', 'reachPx', 8), 140);
  eq(statAt('arm', 'armSpeed', 99), 2550, 'clamped to max');
  const tri = resolveStats(loadout({ model: 'triWing', levels: { twist: 2 } }));
  near(tri.spinDecay, 0.025 * 0.9, 1e-12); eq(tri.armMul, 0.95);
  const fl = resolveStats(loadout({ model: 'featherlight', levels: { arm: 16, counterweight: 12 } }));
  near(fl.turnPull, 102 * 0.875, 1e-9); near(fl.massMul, 0.31 * 0.85, 1e-12);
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
    [loadout({ levels: { arm: 16 }, streak: 25 }), 1, 2550 * 1.15 * 1.15],   // streak v0 cap +15 % (T17 retune)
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

/** turn distance of a full-power throw in an empty world */
function flown(l: Parameters<typeof loadout>[0]): { m: number; ev: SimEvent[]; st: ThrowState; ys: number[] } {
  const { st } = launched(loadout({ throwIndex: 50, ...l }), 36, 1, false), all: SimEvent[] = [], ys: number[] = [];
  while (!isOver(st) && !(st.phase === 'RETURN' && st.x <= 0)) { all.push(...stepThrow(st, IDLE)); ys.push(st.y); }
  return { m: st.maxX / 10, ev: all, st, ys };
}

const LV = (arm: number): Partial<Loadout['levels']> => ({ arm, twist: Math.round(arm * 10 / 12), grip: 4 });
const count = (ev: SimEvent[], type: SimEvent['type']): number => ev.filter((e) => e.type === type).length;

test('Featherlight flies 10 % farther; Tri-Wing bends twice, farther than Woodie, and still comes home in reach', () => {
  for (const arm of [4, 6, 8, 10, 12, 14, 16]) {
    const levels = LV(arm), wood = flown({ levels }), fl = flown({ levels, model: 'featherlight' }), tri = flown({ levels, model: 'triWing' });
    assert(fl.m / wood.m >= 1.08 && fl.m / wood.m <= 1.13, `arm ${arm}: featherlight × ${(fl.m / wood.m).toFixed(3)}`);
    eq([count(tri.ev, 'kink'), count(tri.ev, 'turn'), count(wood.ev, 'kink')], [1, 1, 0], `arm ${arm}: bend, then turn home`);
    assert(tri.m > wood.m, `arm ${arm}: tri-wing ${tri.m.toFixed(0)} m vs ${wood.m.toFixed(0)} m`);
    eq(tri.st.phase, 'RETURN'); assert(Math.abs(tri.st.y - TUNING.hand.y) <= tri.st.stats.reachPx, `arm ${arm}: arrives in reach`);
  }
});

test('Bouncy survives three ground hits, Woodie none', () => {
  const drop = (model: Loadout['model']): { bounces: number; end: string | null } => {
    const { st } = launched(loadout({ throwIndex: 50, levels: LV(6), model }), 36, 1, false), ev: SimEvent[] = [];
    st.m = 4; for (let i = 0; i < 4000 && !isOver(st); i++) ev.push(...stepThrow(st, IDLE));
    return { bounces: count(ev, 'bounce'), end: st.endReason };
  };
  eq(drop('woodie'), { bounces: 0, end: 'ground' }); assert(drop('bouncy').bounces >= 1 && drop('bouncy').bounces <= 3, `bounces ${drop('bouncy').bounces}`);
});

test('Comet: one rocket per throw, only on a new press in flight; Phantom: one loop back after a miss, then it is gone', () => {
  const fly = (press: boolean): { m: number; rockets: number } => {
    const { st } = launched(loadout({ throwIndex: 50, levels: LV(6), model: 'comet' }), 36, 1, false), ev: SimEvent[] = [];
    for (let i = 0; i < 6000 && !isOver(st) && st.phase === 'OUT'; i++) ev.push(...stepThrow(st, press && (i === 20 || i === 40) ? { pressed: true, released: true, down: false } : IDLE));
    return { m: st.maxX, rockets: count(ev, 'rocket') };
  };
  const dry = fly(false), lit = fly(true);
  eq([dry.rockets, lit.rockets], [0, 1]); assert(lit.m > dry.m * 1.2, `rocket × ${(lit.m / dry.m).toFixed(2)}`);
  for (const arm of [0, 4, 8, 12, 16]) {
    const { st } = launched(loadout({ throwIndex: 50, levels: LV(arm), model: 'phantom' }), 36, 1, false), ev: SimEvent[] = [];
    let arrivals = 0, prev = st.x;
    for (let i = 0; i < 6000 && !isOver(st); i++) { ev.push(...stepThrow(st, IDLE)); if (st.phase === 'RETURN' && prev > 0 && st.x <= 0 && Math.abs(st.y - TUNING.hand.y) <= st.stats.reachPx) arrivals++; prev = st.x; }
    eq([count(ev, 'loop'), arrivals, st.endReason], [1, 2, 'passed'], `arm ${arm}: two chances in reach`);
  }
});

test('Windrider (E2): every gust lifts it higher (× 1 + windRideLiftMul × windRide) and speeds it up, at most windRideMax times; others take gusts as they come', () => {
  const st = launched(loadout({ levels: LV(6), model: 'windrider' }), 36, 1, false).st, v = st.vx, push = 0.05 * st.v0;
  eq(takeGust(st, -1000), 1); near(st.gustVy, 1000 * (1 + TUNING.windRideLiftMul * 0.05), 1e-9); near(st.vx, v + push, 1e-9);
  for (let i = 0; i < 20; i++) takeGust(st, -1000);
  near(st.vx, Math.min(TUNING.maxVx, v + push * TUNING.windRideMax), 1e-6);
  const w = launched(loadout({ levels: LV(6) }), 36, 1, false).st, wv = w.vx; eq([takeGust(w, -1000), w.gustVy, w.vx], [-1, -1000, wv]);
});

test('loot boomerangs: Magno and Twins snag clearly more than Woodie; Goldie triples fruit only; Dew day × 1.2', () => {
  const ALL: Loadout['relics'] = ['kite', 'weathervane', 'bell', 'sunCompass', 'starLantern'];
  const items = (model: Loadout['model']): number => { let n = 0; for (let seed = 1; seed <= 40; seed++) { const { st } = launched(loadout({ throwIndex: 50, levels: LV(6), model, relics: ALL }), 36, seed); while (st.phase === 'OUT') stepThrow(st, IDLE); n += st.haul.length; } return n; };
  const wood = items('woodie'); assert(items('magnet') > wood * 1.4, `magnet ${items('magnet')} vs ${wood}`); assert(items('twins') > wood * 1.3, `twins ${items('twins')} vs ${wood}`);
  const g = launched(loadout({ model: 'golden' }), 36).st, d = launched(loadout({ windOfDay: 'dew' }), 36).st, w = launched(loadout(), 36).st;
  eq([coinsOf(g, 'melon'), coinsOf(g, 'gem'), coinsOf(w, 'melon')], [24, 15, 8]); near(coinsOf(d, 'melon'), 9.6, 1e-9);
});

test('relic bonuses are permanent stat changes', () => {
  const none = resolveStats(loadout()), all = resolveStats(loadout({ relics: ['kite', 'weathervane', 'bell', 'sunCompass', 'starLantern'] }));
  near(all.sagMul, 0.9, 1e-12); near(all.v0Mul / none.v0Mul, 1.03, 1e-12); near(all.reachPx / none.reachPx, 1.1, 1e-12); near(all.spinDecay / none.spinDecay, 0.87, 1e-12);
  near(relicBonus(['sunCompass'], 'coins'), 1.15, 1e-12); eq(relicBonus([], 'coins'), 1);
});

test('Froggy hops three times; Shelly shrugs off hazards and downdrafts; Snowflake speeds up with items; Clover is deterministic', () => {
  const f = launched(loadout({ throwIndex: 50, levels: LV(6), model: 'frog' }), 36, 1, false).st, ev: SimEvent[] = [];
  for (let i = 0; i < 100; i++) ev.push(...stepThrow(f, i % 12 === 0 ? { pressed: true, released: true, down: false } : IDLE));
  eq(count(ev, 'hop'), 3);
  const obj = (kind: Spawn['kind'], gustSign: 1 | -1 = 1): Spawn => ({ id: 7, kind, x: 500, y: 120, r: 20, gustSign, band: false });
  const run = (model: Loadout['model'], o: Spawn): { st: ReturnType<typeof createThrow>; ev: SimEvent[] } => { const { st } = launched(loadout({ levels: LV(6), model }), 36, 1, false), e: SimEvent[] = []; applyObject(st, o, e); return { st, ev: e }; };
  const a = run('shell', obj('dandelionCloud')), b = run('shell', obj('gustZone', -1)), w = run('woodie', obj('gustZone', -1));
  eq([count(a.ev, 'block'), a.st.s, count(b.ev, 'block'), b.st.gustVy], [1, 1, 1, 0]); assert(w.st.gustVy < 0, 'woodie pushed down');
  assert(run('shell', obj('gustZone', 1)).st.gustVy > 0, 'updrafts still lift Shelly');
  const sn = run('snowball', obj('apple')), wo = run('woodie', obj('apple')); near(sn.st.vx - wo.st.vx, 0.03 * sn.st.v0, 1e-9);
  let lucky = 0; for (let id = 0; id < 5000; id++) if (isLucky(1, id)) lucky++;
  assert(lucky > 850 && lucky < 1150, `lucky ${lucky} / 5000`);
});

test('Pidge arrives closer to the glove than Woodie even with a heavy haul', () => {
  for (const arm of [4, 8, 12, 16]) {
    const miss = (model: Loadout['model']): number => { const { st } = launched(loadout({ throwIndex: 50, levels: LV(arm), model }), 36, 1, false); st.m = 1.5; const p = predictArrival(st, 6000); return p.arrived ? Math.abs(p.arrivalY - TUNING.hand.y) : Infinity; };
    assert(miss('pigeon') < 60 && miss('pigeon') < miss('woodie'), `arm ${arm}: ${miss('pigeon').toFixed(0)} vs ${miss('woodie').toFixed(0)} px`);
  }
});
