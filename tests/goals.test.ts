// IMPROVEMENTS A2: the READY goal card (next relic in metres, next Arm Power level in coins).
import { test, eq, near } from './lib/t';
import { readyGoals, summaryHook } from '../src/game/meta/Goals';
import { retryArmed, RETRY_ARM_MS } from '../src/ui/QuickRetry';
import { upgradeCost } from '../src/game/meta/Economy';
import { ECONOMY } from '../src/game/data/economy';
import { UPGRADES } from '../src/game/data/upgrades';
import { UPGRADE_IDS, type UpgradeId } from '../src/game/data/ids';
import { RELIC_ORDER } from '../src/game/data/biomes';

const lv = (o: Partial<Record<UpgradeId, number>> = {}): Record<UpgradeId, number> => Object.fromEntries(UPGRADE_IDS.map((id) => [id, o[id] ?? 0])) as Record<UpgradeId, number>;

test('summary hook E27: carried items first, then an affordable Arm, else the closest upgrade; nothing when maxed', () => {
  const save = { coins: 20, upgrades: lv() };
  eq(summaryHook({ saved: ['rocket'] }, save), { kind: 'carry', items: ['rocket'] });
  eq(summaryHook({ saved: [] }, save), { kind: 'upgrade', id: 'arm', toLevel: 1, left: 0 }, 'the starter price is within 20 coins');
  eq(summaryHook({}, { coins: 2, upgrades: lv() }), { kind: 'upgrade', id: 'arm', toLevel: 1, left: ECONOMY.starter.price - 2 });
  eq(summaryHook({}, { coins: 1000, upgrades: lv() }), { kind: 'upgrade', id: 'arm', toLevel: 1, left: 0 });
  const far = { coins: 0, upgrades: lv({ arm: 6 }) };
  eq(summaryHook({}, far), { kind: 'upgrade', id: 'twist', toLevel: 1, left: upgradeCost('twist', 0) ?? 0 });
  eq(summaryHook({}, { coins: 0, upgrades: lv(Object.fromEntries(UPGRADE_IDS.map((id) => [id, 99]))) }), null);
});

test('quick retry E27: armed only once the summary has been up for a moment', () => {
  eq([retryArmed(null, 9999), retryArmed(1000, 1000 + RETRY_ARM_MS - 1), retryArmed(1000, 1000 + RETRY_ARM_MS)], [false, false, true]);
});

test('goals: a new player sees relic 1 metres to go and Arm Power Lv1 coins to go', () => {
  const g = readyGoals({ relics: [], bestM: 26.6, coins: 2, upgrades: lv() });
  const r1 = RELIC_ORDER[0];
  eq([g.relic?.id, g.relic?.atM, g.relic?.leftM], [r1?.id, 95, 69]);
  near(g.relic?.frac ?? -1, 26.6 / 95, 1e-9);
  eq([g.upgrade?.id, g.upgrade?.toLevel, g.upgrade?.cost, g.upgrade?.left], ['arm', 1, ECONOMY.starter.price, ECONOMY.starter.price - 2]);
});

test('goals: an affordable level reads 0 to go with a full bar; past a relic the next one is the target', () => {
  const g = readyGoals({ relics: ['kite'], bestM: 120, coins: 5000, upgrades: lv({ arm: 3 }) });
  eq([g.relic?.id, g.relic?.leftM], ['weathervane', 170]);
  eq([g.upgrade?.id, g.upgrade?.toLevel, g.upgrade?.left, g.upgrade?.frac], ['arm', 4, 0, 1]);
});

test('goals: Arm maxed → the cheapest other track; all relics home → no relic (beat the best); all maxed → no upgrade', () => {
  const g = readyGoals({ relics: RELIC_ORDER.map((r) => r.id), bestM: 2600, coins: 0, upgrades: lv({ arm: UPGRADES.arm.maxLevel }) });
  eq(g.relic, null); eq(g.bestM, 2600);
  const cheapest = UPGRADE_IDS.filter((id) => id !== 'arm').map((id) => [id, upgradeCost(id, 0) ?? Infinity] as const).sort((a, b) => a[1] - b[1])[0];
  eq([g.upgrade?.id, g.upgrade?.toLevel], [cheapest?.[0], 1]);
  const max = lv(Object.fromEntries(UPGRADE_IDS.map((id) => [id, UPGRADES[id].maxLevel])));
  eq(readyGoals({ relics: [], bestM: 0, coins: 0, upgrades: max }).upgrade, null);
});

// ── B1: distance markers between relic 1 and relic 2 ──
import { applyThrowProgress } from '../src/game/meta/Progress';
import { nextMilestone } from '../src/game/meta/Run';
import { MILESTONES } from '../src/game/data/milestones';
import { defaultSave } from '../src/core/saveSchema';
import { perBiomeMetres } from '../src/game/sim/Flight';
import type { ThrowResult } from '../src/game/data/types';

const caughtAt = (m: number, caught = true): ThrowResult => ({ seed: 1, endReason: caught ? 'caught' : 'ground', caught, clutch: false, distanceM: m, perBiomeM: perBiomeMetres(m * 10), haul: [], perfectThrow: false, stretchTicks: 0, spinAtEnd: 0.8, ticks: 300, quality: 'good' });

test('milestones: markers sit between relic 1 and relic 2, ascending, paid once when a caught throw first passes them; misses pay none', () => {
  eq(MILESTONES.map((m) => m.atM), [150, 200, 250]);
  eq(MILESTONES.every((m) => m.atM > (RELIC_ORDER[0]?.atM ?? 0) && m.atM < (RELIC_ORDER[1]?.atM ?? 0)), true);
  const s = defaultSave(); s.relics = ['kite']; s.bestM = 140; s.coins = 0;
  eq(applyThrowProgress(s, caughtAt(260, false)).milestones, [], 'a miss passes nothing');
  eq(s.coins, 0);
  const p = applyThrowProgress(s, caughtAt(210));
  eq([p.milestones.map((m) => m.atM), s.coins, s.bestM], [[150, 200], 150, 210]);
  eq(applyThrowProgress(s, caughtAt(215)).milestones, [], 'never twice');
  eq(applyThrowProgress(s, caughtAt(180)).milestones, [], 'a shorter throw re-pays nothing');
  eq([applyThrowProgress(s, caughtAt(251)).milestones.map((m) => m.atM), s.coins], [[250], 270]);
});

test('milestones: the next marker is a goal only before the next relic; the bar starts at the previous step', () => {
  eq(nextMilestone(1, 120), { atM: 150, coins: 60, toGoM: 30, fromM: 95 });
  eq(nextMilestone(1, 160), { atM: 200, coins: 90, toGoM: 40, fromM: 150 });
  eq(nextMilestone(1, 260), null, 'past the last marker: relic 2 is the goal');
  eq(nextMilestone(0, 120), null, 'relic 1 not home yet: it is the goal');
  eq(nextMilestone(2, 300), null, 'later biomes have no markers');
  eq(nextMilestone(2, 0), null, 'a save with relic 2 but no best (old or edited) shows no marker');
  const g = readyGoals({ relics: ['kite'], bestM: 120, coins: 0, upgrades: lv() });
  eq([g.milestone?.atM, g.milestone?.toGoM], [150, 30]); near(g.milestone?.frac ?? -1, 25 / 55, 1e-9);
});
