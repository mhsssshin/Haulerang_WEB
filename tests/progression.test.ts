// UPU benchmark 3, item 2: XP → level → gems → permanent multipliers, their effect on the economy, and the save.
import { test, eq, assert } from './lib/t';
import { throwXp, addThrowXp, xpToNext, gemsForLevel, buyPerk, perkPrice, perkMul, incomeMul, costMul, newGrowth } from '../src/game/meta/Progression';
import { PERKS, PERK_IDS } from '../src/game/data/progression';
import { defaultSave, parseSave, sanitize, SAVE_MAX_BYTES, SAVE_VERSION } from '../src/core/saveSchema';
import { upgradePrice, affordable, tailwindPrice, bank } from '../src/game/meta/Economy';
import { buyUpgrade, buyModel, buyItem, buySwap, buyTailwind, modelPrice } from '../src/game/meta/Shop';
import { offlineVisit } from '../src/game/meta/Offline';
import { buyable } from '../src/game/meta/BuyCue';
import { perBiomeMetres } from '../src/game/sim/Flight';
import { ITEM_PRICE } from '../src/game/data/items';
import { Game } from '../src/game/Game';
import { IDLE, PRESS } from './lib/loadout';
import { LOCALES } from '../src/game/data/locales';

const miss = { distanceM: 100, haul: [] as never[], caught: false, quality: undefined };

test('growth: XP = 5 + 0.1/m + 0.5/item, +10 caught, +5 perfect; level L → L+1 costs 40 + 250(L−1); gems 1, +2 every 5th level', () => {
  eq(throwXp(miss), 15);
  eq(throwXp({ ...miss, caught: true, quality: 'good' }), 25);
  eq(throwXp({ distanceM: 50, haul: [{}, {}] as never[], caught: true, quality: 'perfect' }), 26);
  eq([xpToNext(1), xpToNext(2), xpToNext(10)], [40, 290, 2290]);
  eq([gemsForLevel(2), gemsForLevel(5), gemsForLevel(10)], [1, 3, 3]);
  const s = { growth: newGrowth() };
  eq(addThrowXp(s, miss), { xp: 15, levels: 0, gems: 0 });
  const g = addThrowXp(s, { ...miss, distanceM: 10000 }); // 1005 XP: 15 + 1005 = 1020 → 40 + 290 + 540 = 870 spent
  eq([g.levels, g.gems, s.growth.level, s.growth.xp, s.growth.gems], [3, 3, 4, 150, 3]);
});

test('growth: three perk tabs — coins and XP +10 % a step (10 steps), prices −5 % a step (8), paid in gems, stop at max', () => {
  eq(PERK_IDS.map((id) => PERKS[id].prices.length), [10, 10, 8]);
  eq(PERKS.income.prices, [14, 18, 22, 26, 30, 34, 38, 42, 46, 50]);
  const s = { growth: { ...newGrowth(), gems: 13 } };
  assert(!buyPerk(s, 'income'), 'one gem is short');
  s.growth.gems = 1000;
  for (const id of PERK_IDS) { let n = 0; while (buyPerk(s, id)) n++; eq([n, perkPrice(s, id)], [PERKS[id].prices.length, null], id); }
  eq([incomeMul(s), perkMul(s, 'xp'), costMul(s)], [2, 2, 0.6]);
  eq(s.growth.gems, 1000 - 320 - 320 - 224);
  const x = { growth: newGrowth() }; x.growth.perks.xp = 5;
  eq(addThrowXp(x, miss).xp, 23, '15 × 1.5 rounded');
});

test('growth: the cost perk lowers every shop price; the coin perk raises the bank and the orchard', () => {
  const s = defaultSave(); s.growth.perks.cost = 4; s.coins = 100000; // ×0.8
  eq(upgradePrice(s.upgrades, 'arm', costMul(s)), 4, 'starter 5 × 0.8');
  eq(buyUpgrade(s, 'arm').cost, 4);
  const table = upgradePrice(s.upgrades, 'arm') ?? 0; // Lv1 → 2, before the buy moves the level
  eq(buyUpgrade(s, 'arm').cost, Math.round(table * 0.8), 'the table price of Lv2 × 0.8');
  eq(buyModel(s, 'featherlight').cost, Math.round(250 * 0.8));
  eq(buyItem(s, 'rocket').cost, Math.round(ITEM_PRICE.rocket * 0.8));
  eq(buySwap(s).cost, 1200);
  eq(buyTailwind(s).cost, Math.round(tailwindPrice(s.upgrades) * 0.8));
  eq(affordable(defaultSave().upgrades, 4, 0.8), ['arm']);
  const poor = defaultSave(); poor.growth.perks.cost = 4; poor.coins = modelPrice(poor, 'featherlight');
  assert(buyable(poor).has('model:featherlight'), 'the cue uses the discounted price');

  const r = { seed: 1, endReason: 'caught' as const, caught: true, clutch: false, distanceM: 100, perBiomeM: perBiomeMetres(1000), haul: [], perfectThrow: false, stretchTicks: 0, spinAtEnd: 0.8, ticks: 300, quality: 'good' as const };
  const base = { r, bestM: 1e9, relicsRetrieved: 5, streak: 0, windOfDay: 'calm' as const, firstCatchEver: false };
  eq([bank(base).bank, bank({ ...base, bonusMul: 1.5 }).bank], [26, 39]);

  const grow = (income: number): number => { const o = defaultSave(); o.throwsTotal = 5; o.lastVisitMs = 1; o.upgrades.arm = 4; o.growth.perks.income = income; return offlineVisit(o, 1 + 24 * 3600_000); };
  assert(grow(10) >= grow(0) * 2 - 1 && grow(0) > 0, `${grow(0)} → ${grow(10)}`);
});

test('growth: a thrown boomerang pays XP into the save, miss or catch, and the game reports the level-up', () => {
  const s = defaultSave(); s.growth.xp = 39;
  let ups = 0;
  const g = new Game(s, 7, { onSaveDirty: () => undefined, onEvents: () => undefined, onLevelUp: () => { ups++; } });
  g.step(PRESS);
  for (let i = 0; i < 6000 && g.state !== 'CAUGHT' && g.state !== 'RUN_SUMMARY'; i++) g.step(IDLE);
  eq([ups, s.growth.level, s.growth.gems], [1, 2, 1]);
});

test('growth: save v2 keeps it; a v1 save gets the defaults; junk is clamped; still ≤ 16 KB', () => {
  eq(SAVE_VERSION, 2);
  const old = parseSave('{"v":1,"coins":40,"bestM":12}');
  eq([old.v, old.coins, old.growth], [2, 40, newGrowth()]);
  const s = sanitize({ v: 2, growth: { level: 7, xp: 30, gems: 9, perks: { income: 3, xp: 2, cost: 1 } } });
  eq(parseSave(JSON.stringify(s)).growth, s.growth);
  const junk = sanitize({ v: 2, growth: { level: -4, xp: 1e9, gems: 'many', perks: { income: 99, cost: -1, laser: 3 } } });
  eq(junk.growth, { level: 1, xp: 40, gems: 0, perks: { income: 10, xp: 0, cost: 0 } });
  assert(JSON.stringify(s).length <= SAVE_MAX_BYTES, 'size');
  for (const loc of ['en', 'ko'] as const) for (const id of PERK_IDS) assert(!!LOCALES[loc][PERKS[id].nameKey], `${loc} ${id}`);
});
