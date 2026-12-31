import { test, eq, assert, near } from './lib/t';
import { bank, upgradeCost, upgradePrice, cheapestNext, affordable, tailwindPrice, fetchPrice, basketCoins, comboMul, haulValue } from '../src/game/meta/Economy';
import { missCause, newRun, runCatch, runMiss, runSave } from '../src/game/meta/Run';
import { ticksToHand } from '../src/game/sim/Catch';
import { perBiomeMetres } from '../src/game/sim/Flight';
import { UPGRADES } from '../src/game/data/upgrades';
import { UPGRADE_IDS } from '../src/game/data/ids';
import { Game, MISSED_TICKS, CAUGHT_TICKS } from '../src/game/Game';
import { defaultSave } from '../src/core/saveSchema';
import { IDLE, HOLD, PRESS, RELEASE } from './lib/loadout';
import type { ThrowResult } from '../src/game/data/types';
import type { BankInput } from '../src/game/meta/Economy';

const ALL = 5;
function res(m: number, over: Partial<ThrowResult> = {}): ThrowResult {
  return { seed: 1, endReason: 'caught', caught: true, clutch: false, distanceM: m, perBiomeM: perBiomeMetres(m * 10), haul: [], perfectThrow: false, stretchTicks: 0, spinAtEnd: 0.8, ticks: 300, quality: 'good', ...over };
}
const inp = (r: ThrowResult, o: Partial<BankInput> = {}): BankInput => ({ r, bestM: 1e9, relicsRetrieved: ALL, combo: 0, windOfDay: 'calm', firstCatchEver: false, ...o });

test('economy: BALANCE §5 distance-only reference table (GOOD, combo 0, all relics, no PB)', () => {
  const table: Array<[number, number]> = [[30, 3], [60, 5], [100, 9], [200, 71], [300, 134], [500, 268], [700, 403], [1000, 763], [1400, 1243], [2000, 1876], [2500, 2404], [3000, 2932]]; // BALANCE 5c: Orchard 0.56, Meadows 3.9, haulMul 0.4
  for (const [m, coins] of table) eq(bank(inp(res(m))).bank, coins, `${m} m`);
});

test('economy: PERFECT ×1.17 (E2 retune), clutch ×1.25, catch combo ×1 / ×2 / ×3, wind coinMul, items, misty ×0.25, first catch ≥ the cheapest upgrade (A1), PB only when caught', () => {
  // 100 m all in the Orchard: 100 × 0.4 × 0.56 × haulMul 0.4 = 8.96 (BALANCE §4.3/§5, T17 retune)
  eq(bank(inp(res(100, { quality: 'perfect' }))).bank, Math.round(8.96 * 1.17));
  eq(bank(inp(res(100, { clutch: true }))).bank, 11);
  eq(bank(inp(res(100, { quality: 'perfect', clutch: true }), { combo: 2 })).bank, Math.round(8.96 * 1.17 * 1.25 * 3));
  eq([0, 1, 2, 3, 20].map(comboMul), [1, 2, 3, 3, 3]);
  eq(bank(inp(res(100), { combo: 25 })).bank, 27);
  eq(bank(inp(res(100), { windOfDay: 'gusty' })).bank, 10, 'gusty coinMul 1.15');
  eq(bank(inp(res(100, { haul: [{ kind: 'apple', coins: 3, effMass: 0.04, atM: 20, leg: 'out' }, { kind: 'gem', coins: 30, effMass: 0.1, atM: 60, leg: 'out' }] }))).bank, 22);
  eq(bank(inp(res(200), { relicsRetrieved: 0 })).bank, Math.round((22.4 + 156 * 0.25) * 0.4), 'Meadows misty before the kite');
  // A1 + UPU 1: the first catch ever pays at least firstCatchMin (10), which buys the first upgrade (starter price 5)
  const zero = Object.fromEntries(UPGRADE_IDS.map((id) => [id, 0])) as Record<(typeof UPGRADE_IDS)[number], number>;
  eq(bank(inp(res(10), { firstCatchEver: true })).bank, 10, 'first catch ever pays at least 10');
  assert(10 >= (upgradePrice(zero, 'arm') ?? Infinity), 'the first-catch floor affords the first upgrade');
  eq(bank(inp(res(10), { firstCatchEver: false })).bank, 1);
  { const big = res(300, { quality: 'perfect' }); const plain = bank(inp(big)).bank; assert(plain > 40, `fixture above the floor (${plain})`); eq(bank(inp(big, { firstCatchEver: true })).bank, plain, 'the minimum never lowers a bank'); }
  const pb = bank(inp(res(150), { bestM: 100 }));
  eq([pb.pb, pb.bank], [10, Math.round((22.4 + 50 * 0.4 * 3.9) * 0.4 + 10)]);
  const miss = bank(inp(res(150, { caught: false, endReason: 'ground', quality: undefined }), { bestM: 100, combo: 1, firstCatchEver: true }));
  eq([miss.bank, miss.pb, miss.dropped], [0, 0, Math.round((22.4 + 78) * 0.4 * 2)], 'a miss banks 0 (no minimum, no PB) and drops the haul');
  eq(haulValue(perBiomeMetres(1500), 0, ALL, 1, 'calm'), miss.dropped, 'HUD locked value = what a miss would drop');
});

test('economy: upgrade costs follow BALANCE §6 (Lv0→1, last level, totals, all 2,205,997); prices and affordable list', () => {
  const rows: Record<string, [number, number, number]> = { arm: [36, 168888, 695259], twist: [42, 140091, 506756], aerofoil: [54, 80042, 266176], grip: [48, 100615, 302261], snag: [60, 29379, 86957], counterweight: [66, 105401, 348588] };
  let all = 0;
  for (const id of UPGRADE_IDS) {
    const max = UPGRADES[id].maxLevel; let total = 0;
    for (let lv = 0; lv < max; lv++) total += upgradeCost(id, lv) ?? NaN;
    eq([upgradeCost(id, 0), upgradeCost(id, max - 1), total], rows[id], id);
    eq(upgradeCost(id, max), null, `${id} maxed`);
    all += total;
  }
  eq(all, 2205997);
  const lv0 = defaultSave().upgrades;
  eq(cheapestNext(lv0), 36);
  eq(affordable(lv0, 52), ['arm'], 'nothing bought: only the entry upgrade is open');
  eq(affordable({ ...lv0, arm: 1 }, 52), ['twist']);
  eq(affordable({ ...lv0, arm: 1, twist: 1 }, 52), ['grip']);
  eq(affordable(lv0, 4), []);
  eq([tailwindPrice(lv0), tailwindPrice({ ...lv0, arm: 8, twist: 8, aerofoil: 12, grip: 12, snag: 10, counterweight: 12 })], [120, Math.max(120, Math.round(0.35 * Math.min(upgradeCost('arm', 8) ?? 0, upgradeCost('twist', 8) ?? 0)))]);
  eq([fetchPrice(10), fetchPrice(1000)], [80, 600]);
  eq([basketCoins(lv0, 0), basketCoins(lv0, 3), basketCoins(lv0, 40)], [22, 28, 35]);
  const maxed = Object.fromEntries(UPGRADE_IDS.map((id) => [id, UPGRADES[id].maxLevel])) as typeof lv0;
  eq([cheapestNext(maxed), tailwindPrice(maxed)], [null, 120]);
});

test('run: miss cause line from endReason + missDetail', () => {
  const m = (o: Partial<ThrowResult>) => missCause(res(80, { caught: false, quality: undefined, ...o }));
  eq(m({ endReason: 'ground', missDetail: { sagPx: 140.4, reachPx: 90 } }), { key: 'cause.heavy', params: { sag: 140, reach: 90 } });
  eq(m({ endReason: 'ground', missDetail: { sagPx: 20, reachPx: 90 } }).key, 'cause.short');
  eq(m({ endReason: 'stall' }), { key: 'cause.stall', params: { m: 80 } });
  eq(m({ endReason: 'passed', missDetail: { sagPx: 0, reachPx: 90, ticksToHand: -3, whiffTicksToHand: 9.6 } }), { key: 'cause.early', params: { n: 10 } });
  eq(m({ endReason: 'passed', missDetail: { sagPx: 0, reachPx: 90, ticksToHand: -3, whiffTicksToHand: -2 } }), { key: 'cause.late', params: { n: 2 } });
  eq(m({ endReason: 'passed', missDetail: { sagPx: 0, reachPx: 90, ticksToHand: -3 } }).key, 'cause.noTap', 'the last tick ttH alone is not a tap');
  eq(m({ endReason: 'cap' }).key, 'cause.cap');
});

function play(g: Game, catchIt: boolean): void {
  g.step(PRESS); for (let i = 1; i < 36; i++) g.step(HOLD); g.step(RELEASE);
  let n = 0;
  while (g.state === 'FLIGHT' && n++ < 4000) {
    const st = g.st;
    // tap one tick before the hand to catch; never tap to miss (assist only covers lifetime throws 0–2)
    if (catchIt && st && st.phase === 'RETURN' && ticksToHand(st) <= 1.5 && st.x > 0) g.step(PRESS); else g.step(IDLE);
  }
}

test('run: catches bank into the wallet with the streak; a miss banks 0, resets the streak and opens RUN_SUMMARY with the dropped haul', () => {
  const states: string[] = [];
  let cx = 0; // E11: first-find bonuses go to the wallet, not the run bank
  const g = new Game(defaultSave(), 7, { onSaveDirty: () => undefined, onEvents: () => undefined, onStateChange: (s) => states.push(s), onCodex: (f) => { cx += f.coins; } });
  play(g, true); eq(g.state, 'CAUGHT');
  const first = g.lastBank?.bank ?? 0;
  assert(first >= 10, `first catch pays ≥ 10 (${first})`); eq([g.save.coins, g.streak], [first + cx, 1]);
  for (let i = 0; i < CAUGHT_TICKS; i++) g.step(IDLE);
  play(g, true); eq(g.state, 'CAUGHT');
  const second = g.lastBank; eq(second?.comboMul, 2, 'second catch in a row pays ×2');
  eq(g.save.coins, first + (second?.bank ?? 0) + cx); eq(g.run.bank, g.save.coins - cx);
  for (let i = 0; i < CAUGHT_TICKS; i++) g.step(IDLE);
  for (let k = 0; k < 2; k++) { play(g, true); for (let i = 0; i < CAUGHT_TICKS; i++) g.step(IDLE); }
  const before = g.save.coins;
  g.saveUsed = true; // B2: the ordinary miss, the free save already spent
  play(g, false);
  eq([g.state, g.streak, g.save.coins, g.lastBank?.bank], ['MISSED', 0, before, 0]);
  assert((g.lastBank?.dropped ?? 0) > 0, 'dropped haul > 0');
  for (let i = 0; i < MISSED_TICKS; i++) g.step(IDLE);
  eq(g.state, 'RUN_SUMMARY');
  const s = g.summary;
  eq([s?.runBank, s?.dropped, s?.bestStreak, g.save.runsTotal, g.save.stats.bestRunBank], [before - cx, g.lastBank?.dropped, 4, 1, before - cx]);
  for (let i = 0; i < 30; i++) g.step(PRESS);
  eq(g.state, 'RUN_SUMMARY', 'presses never leave the summary (buttons do)');
  g.throwAgain(); eq([g.state, g.run.throws, g.streak], ['READY', 0, 0]);
  eq(states.filter((x) => x === 'RUN_SUMMARY').length, 1);
});

test('run: the best single throw is kept apart from the summed bank (ranking, ADR 0004)', () => {
  const run = newRun();
  eq(run.bestThrowCoins, 0);
  runCatch(run, 120, 300);
  eq(run.bestThrowCoins, 120);
  runCatch(run, 80, 400);
  eq([run.bestThrowCoins, run.bestM, run.bank], [120, 400, 200]);
  runMiss(run, 500); runSave(run, 600);
  eq([run.bestThrowCoins, run.bestM], [120, 600]);

  const g = new Game(defaultSave(), 7, { onSaveDirty: () => undefined, onEvents: () => undefined });
  const banks: number[] = [];
  for (let k = 0; k < 3; k++) { play(g, true); eq(g.state, 'CAUGHT'); banks.push(g.lastBank?.bank ?? 0); for (let i = 0; i < CAUGHT_TICKS; i++) g.step(IDLE); }
  const top = Math.max(...banks);
  eq([g.save.stats.bestThrowCoins, g.run.bestThrowCoins], [top, top]);
  assert(g.run.bank > top, 'the run total is more than any one throw');
  g.saveUsed = true;
  play(g, false);
  eq(g.save.stats.bestThrowCoins, top, 'a miss adds nothing');
  for (let i = 0; i < MISSED_TICKS; i++) g.step(IDLE);
  eq(g.summary?.bestThrowCoins, top);
  g.throwAgain();
  eq([g.run.bestThrowCoins, g.save.stats.bestThrowCoins], [0, top], 'a new run starts over, the record stays');
});

test('run: the Workshop from READY ends the run (streak 0) and keeps banked coins; never from FLIGHT', () => {
  let cx = 0; // E11: first-find bonuses go to the wallet, not the run bank
  const g = new Game({ ...defaultSave(), throwsTotal: 20, stats: { ...defaultSave().stats, catches: 20 } }, 7, { onSaveDirty: () => undefined, onEvents: () => undefined, onCodex: (f) => { cx += f.coins; } });
  play(g, true); for (let i = 0; i < CAUGHT_TICKS; i++) g.step(IDLE);
  play(g, true); for (let i = 0; i < CAUGHT_TICKS; i++) g.step(IDLE);
  const coins = g.save.coins; eq([g.state, g.streak], ['READY', 2]);
  g.step(PRESS); eq(g.openWorkshop(), false, 'not from WINDUP');
  for (let i = 1; i < 36; i++) g.step(HOLD); g.step(RELEASE);
  eq(g.openWorkshop(), false, 'not from FLIGHT');
  let n = 0; while (g.state === 'FLIGHT' && n++ < 4000) { const st = g.st; if (st && st.phase === 'RETURN' && ticksToHand(st) <= 1.5 && st.x > 0) g.step(PRESS); else g.step(IDLE); }
  for (let i = 0; i < CAUGHT_TICKS; i++) g.step(IDLE);
  const coins2 = g.save.coins; assert(coins2 > coins, 'third catch banked');
  eq(g.openWorkshop(), true);
  eq([g.state, g.streak, g.save.coins, g.save.runsTotal, g.save.stats.bestRunBank], ['WORKSHOP', 0, coins2, 1, coins2 - cx]);
  g.closeWorkshop(); eq(g.state, 'READY');
  eq(g.openWorkshop(), true, 'READY with no throws this run: opens without counting a run'); eq(g.save.runsTotal, 1);
  near(g.loadout().streak, 0, 0);
});
