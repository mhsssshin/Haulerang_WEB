// IMPROVEMENTS A2: the READY goal card (next relic in metres, next Arm Power level in coins).
import { test, eq, near } from './lib/t';
import { readyGoals } from '../src/game/meta/Goals';
import { upgradeCost } from '../src/game/meta/Economy';
import { UPGRADES } from '../src/game/data/upgrades';
import { UPGRADE_IDS, type UpgradeId } from '../src/game/data/ids';
import { RELIC_ORDER } from '../src/game/data/biomes';

const lv = (o: Partial<Record<UpgradeId, number>> = {}): Record<UpgradeId, number> => Object.fromEntries(UPGRADE_IDS.map((id) => [id, o[id] ?? 0])) as Record<UpgradeId, number>;

test('goals: a new player sees relic 1 metres to go and Arm Power Lv1 coins to go', () => {
  const g = readyGoals({ relics: [], bestM: 26.6, coins: 20, upgrades: lv() });
  const r1 = RELIC_ORDER[0];
  eq([g.relic?.id, g.relic?.atM, g.relic?.leftM], [r1?.id, 95, 69]);
  near(g.relic?.frac ?? -1, 26.6 / 95, 1e-9);
  eq([g.upgrade?.id, g.upgrade?.toLevel, g.upgrade?.cost, g.upgrade?.left], ['arm', 1, upgradeCost('arm', 0), (upgradeCost('arm', 0) ?? 0) - 20]);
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
