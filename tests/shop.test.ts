import { MODELS } from '../src/game/data/models';
import { MODEL_IDS } from '../src/game/data/ids';
import { test, eq, assert } from './lib/t';
import { buyUpgrade, equipModel, equipTrail, buyTailwind, upgradePreview, PREVIEW_STAT, buyModel, canBuyModel, trailLocked } from '../src/game/meta/Shop';
import { upgradeCost } from '../src/game/meta/Economy';
import { resolveStats } from '../src/game/sim/stats';
import { UPGRADES } from '../src/game/data/upgrades';
import { UPGRADE_IDS } from '../src/game/data/ids';
import { defaultSave } from '../src/core/saveSchema';
import { Game } from '../src/game/Game';
import { loadout } from './lib/loadout';

test('shop: buying walks every level at the BALANCE §6 cost, deducts exactly, stops at max; no funds → unchanged', () => {
  const totals: Record<string, number> = { arm: 695259, twist: 506756, aerofoil: 266176, grip: 302261, snag: 86957, counterweight: 348588 };
  for (const id of UPGRADE_IDS) {
    const s = defaultSave(); s.coins = 1000000; let spent = 0;
    for (let lv = 0; lv < UPGRADES[id].maxLevel; lv++) {
      const r = buyUpgrade(s, id);
      eq([r.ok, r.cost, s.upgrades[id]], [true, upgradeCost(id, lv), lv + 1], `${id} lv${lv}`);
      spent += r.cost;
    }
    eq([spent, s.coins], [totals[id], 1000000 - (totals[id] ?? 0)]);
    eq(buyUpgrade(s, id), { ok: false, reason: 'max', cost: 0 });
  }
  const p = defaultSave(); p.coins = 35;
  eq(buyUpgrade(p, 'arm'), { ok: false, reason: 'funds', cost: 36 }); eq([p.coins, p.upgrades.arm], [35, 0]);
});

test('shop: effect previews come from the sim stat resolver (same numbers the flight uses)', () => {
  for (const id of UPGRADE_IDS) for (let lv = 0; lv <= UPGRADES[id].maxLevel; lv++) {
    const pv = upgradePreview(id, lv), stat = PREVIEW_STAT[id];
    const at = (l: number): number => (resolveStats(loadout({ levels: { [id]: l } })) as unknown as Record<string, number>)[stat] ?? NaN;
    eq(pv.now, at(lv), `${id} ${lv} now`);
    eq(pv.next, lv >= UPGRADES[id].maxLevel ? null : at(lv + 1), `${id} ${lv} next`);
  }
  eq(upgradePreview('grip', 0), { stat: 'reachPx', now: 90, next: 96 }, 'Reach 90 → 96 px (card example)');
});

test('boomerang shop: prices rise, buying pays once, equips at once and needs the coins; equipping changes the Loadout', () => {
  const prices = MODEL_IDS.map((id) => MODELS[id].price);
  eq(prices, [...prices].sort((x, y) => x - y), 'shop order = price order'); eq([prices[0], MODEL_IDS.length], [0, 15]);
  for (const id of MODEL_IDS) eq(MODELS[id].id, id);
  const s = defaultSave(); s.coins = MODELS.triWing.price + 10;
  eq([canBuyModel(s), canBuyModel(defaultSave())], [true, false]);
  eq([equipModel(s, 'triWing'), s.models.equipped], [false, 'woodie'], 'not owned: no equip');
  eq(buyModel(s, 'phantom').reason, 'funds');
  eq(buyModel(s, 'triWing'), { ok: true, reason: null, cost: MODELS.triWing.price });
  eq([s.coins, s.models.equipped, s.models.owned], [10, 'triWing', ['woodie', 'triWing']]);
  eq([buyModel(s, 'triWing').ok, s.coins], [false, 10], 'never twice');
  const g = new Game(s, 1, { onSaveDirty: () => undefined, onEvents: () => undefined });
  eq([g.loadout().model, resolveStats(g.loadout()).armMul], ['triWing', 0.95]);
  assert(equipModel(s, 'woodie') && g.loadout().model === 'woodie', 'back to an owned one');
});

test('shop: Tailwind with coins — dynamic price, 3 throws, one at a time, ×1.25 launch speed; trails only when owned', () => {
  const s = defaultSave(); s.coins = 200;
  eq(buyTailwind(s), { ok: true, reason: null, cost: 120 }); eq([s.coins, s.tailwindThrowsLeft], [80, 3]);
  eq(buyTailwind(s).reason, 'active');
  const g = new Game(s, 1, { onSaveDirty: () => undefined, onEvents: () => undefined });
  eq(resolveStats(g.loadout()).v0Mul, 1.25);
  const poor = defaultSave(); poor.coins = 119; eq(buyTailwind(poor).reason, 'funds');
  const t = defaultSave();
  eq([trailLocked(t, 'none'), trailLocked(t, 'rainbow')], [false, true]);
  eq([equipTrail(t, 'rainbow'), t.trails.equipped], [false, 'none']);
  t.trails.owned.push('rainbow'); eq([equipTrail(t, 'rainbow'), t.trails.equipped], [true, 'rainbow']);
});
